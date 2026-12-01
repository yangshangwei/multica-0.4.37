package service

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"os"
	"path/filepath"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgtype"
)

func tc06ContentCommitOrder(t *testing.T, f *stageRuntimeFixture, order string, run pgtype.UUID, token string, edit CollaborationEditCommentParams, reply CollaborationRuntimeCommentParams) (CollaborationCommentReceipt, CollaborationRuntimeCommentReceipt, int) {
	t.Helper()
	ctx, cancel := context.WithTimeout(f.ctx, 15*time.Second)
	release := make(chan struct{})
	var once sync.Once
	unblock := func() { once.Do(func() { close(release) }) }
	var writers sync.WaitGroup
	defer func() { unblock(); cancel(); writers.Wait() }()
	barrier := runtimeSourceCommitStarter{recipientCommitStarter{TxStarter: f.pool, reached: make(chan int, 1), release: release}}
	service := *f.svc
	service.TxStarter = barrier
	var human CollaborationCommentReceipt
	var runtime CollaborationRuntimeCommentReceipt
	editCall := func(s *CollaborationService) error {
		var err error
		human, err = s.EditComment(ctx, edit)
		return err
	}
	replyCall := func(s *CollaborationService) error {
		var err error
		runtime, err = s.CreateRuntimeComment(ctx, run, token, reply)
		return err
	}
	leading, following := editCall, replyCall
	if order == "runtime_reply_first" {
		leading, following = replyCall, editCall
	}
	firstDone := make(chan error, 1)
	writers.Add(1)
	go func() { defer writers.Done(); firstDone <- leading(&service) }()
	var blocker int
	select {
	case blocker = <-barrier.reached:
	case err := <-firstDone:
		t.Fatalf("leading content writer failed before source commit: %v", err)
	case <-ctx.Done():
		t.Fatal("leading content writer did not reach its source commit barrier")
	}
	secondDone := make(chan error, 1)
	writers.Add(1)
	go func() { defer writers.Done(); secondDone <- following(f.svc) }()
	waitFIFOBlocked(t, f.collaborationQueueFixture, blocker, secondDone)
	unblock()
	firstErr, secondErr := <-firstDone, <-secondDone
	writers.Wait()
	if firstErr != nil || secondErr != nil {
		t.Fatalf("both distinct content writers must succeed: first=%v second=%v", firstErr, secondErr)
	}
	return human, runtime, blocker
}

// Use complete rows for equality in memory, including credential metadata. The
// evidence writer below fingerprints sensitive columns rather than exporting them.
func tc06ContentFacts(t *testing.T, f *stageRuntimeFixture) map[string]string {
	t.Helper()
	out := tc13QAFacts(t, f)
	sessions := "SELECT id FROM collaboration_session WHERE issue_id=$1"
	runs := "SELECT id FROM collaboration_run WHERE session_id IN (" + sessions + ")"
	groups := "SELECT id FROM collaboration_execution_group WHERE session_id IN (" + sessions + ")"
	for table, predicate := range map[string]string{
		"issue_participant": "issue_id=$1", "collaboration_grant": "issue_id=$1",
		"collaboration_target": "session_id IN (" + sessions + ")", "collaboration_channel": "session_id IN (" + sessions + ")",
		"collaboration_batch": "session_id IN (" + sessions + ")", "collaboration_group_input": "group_id IN (" + groups + ")",
		"collaboration_group_dependency": "group_id IN (" + groups + ")", "collaboration_delegation": "group_id IN (" + groups + ")",
		"collaboration_attempt": "run_id IN (" + runs + ")", "collaboration_termination": "run_id IN (" + runs + ")",
		"collaboration_business_capability": "run_id IN (" + runs + ")", "collaboration_runtime_reservation": "run_id IN (" + runs + ")",
		"collaboration_attachment": "issue_id=$1", "collaboration_attachment_reference": "attachment_id IN (SELECT id FROM collaboration_attachment WHERE issue_id=$1)",
	} {
		var rows string
		f.fx.QueryRow(t, `SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY to_jsonb(x)::text),'[]'::jsonb)::text FROM `+table+` x WHERE `+predicate, f.issue.Issue.ID).Scan(&rows)
		out[table] = rows
	}
	return out
}

func tc06Rows(t *testing.T, raw string) []map[string]json.RawMessage {
	t.Helper()
	var out []map[string]json.RawMessage
	tc06Decode(t, []byte(raw), &out)
	return out
}

func tc06Decode(t *testing.T, raw []byte, out any) {
	t.Helper()
	if err := json.Unmarshal(raw, out); err != nil {
		t.Fatal(err)
	}
}

func tc06SameJSON(t *testing.T, a, b any) bool {
	t.Helper()
	left, err := json.Marshal(a)
	if err != nil {
		t.Fatal(err)
	}
	right, err := json.Marshal(b)
	if err != nil {
		t.Fatal(err)
	}
	return bytes.Equal(left, right)
}

func tc06AddedRows(t *testing.T, before, after string) []json.RawMessage {
	t.Helper()
	remaining := make(map[string]int)
	for _, row := range tc06Rows(t, before) {
		raw, err := json.Marshal(row)
		if err != nil {
			t.Fatal(err)
		}
		remaining[string(raw)]++
	}
	var added []json.RawMessage
	for _, row := range tc06Rows(t, after) {
		raw, err := json.Marshal(row)
		if err != nil {
			t.Fatal(err)
		}
		if remaining[string(raw)] > 0 {
			remaining[string(raw)]--
		} else {
			added = append(added, raw)
		}
	}
	for _, count := range remaining {
		if count != 0 {
			t.Fatal("append-only comparison lost or rewrote an original complete row")
		}
	}
	return added
}

func tc06Save(t *testing.T, order, label string, value any) {
	t.Helper()
	root := os.Getenv("PAY241_TC06_EVIDENCE_DIR")
	if root == "" {
		return
	}
	if !filepath.IsAbs(root) {
		t.Fatal("TC06 evidence directory must be an explicit absolute path")
	}
	if facts, ok := value.(map[string]string); ok {
		safe := make(map[string]any, len(facts))
		for table, raw := range facts {
			rows := tc06Rows(t, raw)
			for _, row := range rows {
				for _, field := range []string{"token_hash", "token_ciphertext", "encrypted_key", "encryption_key", "object_key"} {
					if secret, found := row[field]; found {
						digest := sha256.Sum256(secret)
						row[field+"_sha256"], _ = json.Marshal(hex.EncodeToString(digest[:]))
						delete(row, field)
					}
				}
			}
			digest := sha256.Sum256([]byte(raw))
			safe[table] = map[string]any{"full_rows_sha256": hex.EncodeToString(digest[:]), "rows": rows}
		}
		value = safe
	}
	dir := filepath.Join(root, order)
	if err := os.MkdirAll(dir, 0o700); err != nil {
		t.Fatal(err)
	}
	raw, err := json.MarshalIndent(value, "", "  ")
	if err != nil {
		t.Fatal(err)
	}
	file, err := os.OpenFile(filepath.Join(dir, label+".json"), os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o600)
	if err != nil {
		t.Fatal(err)
	}
	_, writeErr := file.Write(append(raw, '\n'))
	closeErr := file.Close()
	if writeErr != nil || closeErr != nil {
		t.Fatalf("retain TC06 evidence: write=%v close=%v", writeErr, closeErr)
	}
}
