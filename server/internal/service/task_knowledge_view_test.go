package service

import (
	"encoding/json"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

func projectionTask(t *testing.T, record taskKnowledgeDelivery) db.AgentTaskQueue {
	t.Helper()
	raw, err := encodeTaskKnowledge(&record)
	if err != nil {
		t.Fatal(err)
	}
	return db.AgentTaskQueue{ID: util.MustParseUUID(record.Claims[0].Descriptor.TaskID), IssueID: util.MustParseUUID(record.ScopeID), KnowledgeContextVersion: pgtype.Int4{Int32: int32(record.Version), Valid: true}, KnowledgeDelivery: raw}
}
func TestTaskKnowledgeViewDistinguishesAbsentInvalidClaimedAndEmpty(t *testing.T) {
	now := time.Now().UTC()
	reader := func(protocol.TaskKnowledgeManifestEntry) (*TaskKnowledgeEntry, *time.Time, error) {
		t.Fatal("unexpected material lookup")
		return nil, nil, nil
	}
	absent := db.AgentTaskQueue{ID: util.MustParseUUID(uuid.NewString()), IssueID: util.MustParseUUID(uuid.NewString())}
	out, err := taskKnowledgeProjection(absent, now, reader)
	if err != nil || out.RecordState != "not_recorded" {
		t.Fatalf("absent: %+v %v", out, err)
	}
	for _, raw := range []string{`{}`, `{"version":99}`, `null`, `{"private":"DO_NOT_LEAK"}`} {
		invalid := absent
		invalid.KnowledgeContextVersion = pgtype.Int4{Int32: 1, Valid: true}
		invalid.KnowledgeDelivery = []byte(raw)
		out, err = taskKnowledgeProjection(invalid, now, reader)
		if err != nil || out.RecordState != "unavailable" || len(out.Preparations) != 0 {
			t.Fatalf("invalid: %+v %v", out, err)
		}
	}
	d := knowledgeStorageVersionFixture(t, 1)
	d.Claims[0].Phase = "claimed"
	d.Claims[0].Prepared = nil
	d.Claims[0].Attempts = []taskKnowledgeAttempt{}
	out, err = taskKnowledgeProjection(projectionTask(t, d), now, reader)
	if err != nil || out.Preparations[0].State != "claimed" || out.Preparations[0].PreparedAt != nil {
		t.Fatalf("claimed: %+v %v", out, err)
	}
	d = knowledgeStorageVersionFixture(t, 1)
	d.Claims[0].Prepared.Manifest.Entries = []protocol.TaskKnowledgeManifestEntry{}
	hash, _ := protocol.TaskKnowledgeRequestHash(d.Claims[0].Prepared.Manifest)
	d.Claims[0].Prepared.ManifestSHA256 = hash
	d.Claims[0].Attempts[0].Authorization.ManifestSHA256 = hash
	out, err = taskKnowledgeProjection(projectionTask(t, d), now, reader)
	if err != nil || out.Preparations[0].State != "prepared" || out.Preparations[0].EntriesAccess != "available" || len(out.Preparations[0].Entries) != 0 {
		t.Fatalf("empty: %+v %v", out, err)
	}
	task := projectionTask(t, d)
	task.IssueID = absent.IssueID
	out, err = taskKnowledgeProjection(task, now, reader)
	if err != nil || out.RecordState != "unavailable" {
		t.Fatal("scope mismatch disclosed history")
	}
}
func TestTaskKnowledgeViewRestrictedGroupHidesEntriesAndExpiry(t *testing.T) {
	d := knowledgeStorageVersionFixture(t, 2)
	first := d.Claims[0].Prepared.Manifest.Entries[0]
	second := first
	first.CandidateID = "00000000-0000-4000-8000-000000000001"
	second.CandidateID = "00000000-0000-4000-8000-000000000002"
	d.Claims[0].Prepared.Manifest.Entries[0] = first
	d.Claims[0].Prepared.Manifest.Entries = append(d.Claims[0].Prepared.Manifest.Entries, second)
	hash, _ := protocol.TaskKnowledgeRequestHash(d.Claims[0].Prepared.Manifest)
	d.Claims[0].Prepared.ManifestSHA256 = hash
	d.Claims[0].Attempts[0].Authorization.ManifestSHA256 = hash
	now := time.Now().UTC()
	expiry := now.Add(time.Second)
	out, err := taskKnowledgeProjection(projectionTask(t, d), now, func(e protocol.TaskKnowledgeManifestEntry) (*TaskKnowledgeEntry, *time.Time, error) {
		if e.CandidateID == second.CandidateID {
			return nil, nil, nil
		}
		return &TaskKnowledgeEntry{CandidateID: e.CandidateID, Summary: "PRIVATE_TITLE", Version: e.Version}, &expiry, nil
	})
	if err != nil || out.Preparations[0].EntriesAccess != "restricted" || len(out.Preparations[0].Entries) != 0 || out.NextExpiryAt != nil || !out.ValidUntil.Equal(now.Add(30*time.Second)) {
		t.Fatalf("restricted: %+v %v", out, err)
	}
	raw, _ := json.Marshal(out)
	for _, secret := range []string{first.CandidateID, second.CandidateID, "PRIVATE_TITLE", "manifest", "nonce", "prompt", "session_id"} {
		if strings.Contains(string(raw), secret) {
			t.Fatalf("leaked %s", secret)
		}
	}
}
func TestTaskKnowledgeViewPreservesAllClaimsAndAttemptFacts(t *testing.T) {
	d := knowledgeStorageVersionFixture(t, 1)
	base := d.Claims[0]
	d.Claims = nil
	for i := 0; i < 1; i++ {
		c := base
		c.Descriptor.ClaimGeneration = strconv.Itoa(i + 1)
		c.Attempts = nil
		for j := 0; j < 32; j++ {
			a := base.Attempts[0]
			a.RequestID = uuid.NewString()
			a.Authorization.AttemptNonce = uuid.NewString()
			a.Authorization.AttemptSequence = int64(j + 1)
			c.Attempts = append(c.Attempts, a)
		}
		d.Claims = append(d.Claims, c)
	}
	out, err := taskKnowledgeProjection(projectionTask(t, d), time.Now().UTC(), func(e protocol.TaskKnowledgeManifestEntry) (*TaskKnowledgeEntry, *time.Time, error) {
		return &TaskKnowledgeEntry{CandidateID: e.CandidateID, Version: e.Version}, nil, nil
	})
	if err != nil || len(out.Preparations) != 1 {
		t.Fatalf("claims: %v %v", len(out.Preparations), err)
	}
	for _, p := range out.Preparations {
		if len(p.Attempts) != 32 {
			t.Fatal("truncated attempts")
		}
		for _, a := range p.Attempts {
			if !a.Authorized || a.ProcessStarted || a.SessionObserved || a.Outcome != "open" {
				t.Fatalf("invented facts: %+v", a)
			}
		}
	}
}

func TestTaskKnowledgeViewAll32ClaimsWithinStorageBudget(t *testing.T) {
	d := knowledgeStorageVersionFixture(t, 1)
	base := d.Claims[0]
	base.Phase = "claimed"
	base.Prepared = nil
	base.Attempts = []taskKnowledgeAttempt{}
	d.Claims = nil
	for i := 0; i < 32; i++ {
		c := base
		c.Descriptor.ClaimGeneration = strconv.Itoa(i + 1)
		d.Claims = append(d.Claims, c)
	}
	out, err := taskKnowledgeProjection(projectionTask(t, d), time.Now().UTC(), nil)
	if err != nil || len(out.Preparations) != 32 {
		t.Fatalf("claims truncated: %d %v", len(out.Preparations), err)
	}
	task := projectionTask(t, d)
	task.KnowledgeDelivery = append(task.KnowledgeDelivery, []byte(strings.Repeat(" ", protocol.CollaborationKnowledgeMaxDeliveryBytes))...)
	out, err = taskKnowledgeProjection(task, time.Now().UTC(), nil)
	if err != nil || out.RecordState != "unavailable" {
		t.Fatal("oversized record accepted or truncated")
	}
}

func TestTaskKnowledgeViewCurrentHumanScopeAndExactHistory(t *testing.T) {
	f := newCollaborationMemoryFixture(t)
	target := f.fx.Workspace(t, "ordinary target", "projection-"+uuid.NewString())
	f.fx.Member(t, target, f.creator, "owner")
	targetFX := testutil.New(f.pool, target, f.creator)
	p := knowledgeServiceProposal(t, f)
	p.Target = protocol.CollaborationKnowledgeTarget{Kind: "workspace", WorkspaceID: target}
	if _, err := f.svc.ProposeKnowledge(f.ctx, f.issue.Issue.ID, p); err != nil {
		t.Fatal(err)
	}
	if _, err := f.svc.ApproveKnowledge(f.ctx, util.MustParseUUID(p.CandidateID), knowledgeApproveRequest(p)); err != nil {
		t.Fatal(err)
	}
	issue := targetFX.Issue(t, "ordinary projection")
	runtime := targetFX.Runtime(t, "projection runtime")
	agent := targetFX.Agent(t, "projection", runtime)
	task := targetFX.Task(t, agent, testutil.Cols{"issue_id": issue, "status": "completed", "runtime_id": runtime})
	d := knowledgeStorageVersionFixture(t, 1)
	d.ScopeID = issue
	d.Claims[0].Descriptor.TaskID = task
	d.Claims[0].Descriptor.Session.ScopeID = issue
	d.Claims[0].Attempts[0].Authorization.Session = d.Claims[0].Descriptor.Session
	row, err := f.svc.Queries.GetKnowledgeCandidate(f.ctx, util.MustParseUUID(p.CandidateID))
	if err != nil {
		t.Fatal(err)
	}
	item, err := knowledgeContribution(row)
	if err != nil {
		t.Fatal(err)
	}
	d.Claims[0].Prepared.Manifest.Entries = []protocol.TaskKnowledgeManifestEntry{{CandidateID: p.CandidateID, Version: "1", ContentSHA256: item.ContentSHA256, SourceIssueID: util.UUIDToString(f.issue.Issue.ID), Target: p.Target}}
	hash, _ := protocol.TaskKnowledgeRequestHash(d.Claims[0].Prepared.Manifest)
	d.Claims[0].Prepared.ManifestSHA256 = hash
	d.Claims[0].Attempts[0].Authorization.ManifestSHA256 = hash
	raw, err := encodeTaskKnowledge(&d)
	if err != nil {
		t.Fatal(err)
	}
	f.fx.Exec(t, `UPDATE agent_task_queue SET knowledge_context_version=1,knowledge_delivery=$2 WHERE id=$1`, task, raw)
	read := func() (TaskKnowledgePreparationView, error) {
		return f.svc.TaskKnowledgePreparation(f.ctx, util.MustParseUUID(target), util.MustParseUUID(issue), util.MustParseUUID(task))
	}
	out, err := read()
	if err != nil || len(out.Preparations) != 1 || out.Preparations[0].Entries[0].Summary != p.Summary {
		t.Fatalf("exact: %+v %v", out, err)
	}
	if _, err = f.svc.TaskKnowledgePreparation(collaborationContext(f.outsider), util.MustParseUUID(target), util.MustParseUUID(issue), util.MustParseUUID(task)); err == nil {
		t.Fatal("nonmember read history")
	}
	f.fx.Member(t, target, f.outsider, "member")
	hidden, denied := f.svc.TaskKnowledgePreparation(collaborationContext(f.outsider), util.MustParseUUID(target), util.MustParseUUID(issue), util.MustParseUUID(task))
	if denied != nil || hidden.Preparations[0].EntriesAccess != "restricted" || len(hidden.Preparations[0].Entries) != 0 {
		t.Fatalf("ordinary access leaked source: %+v %v", hidden, denied)
	}
	if _, err = f.svc.TaskKnowledgePreparation(f.ctx, util.MustParseUUID(target), f.issue.Issue.ID, util.MustParseUUID(task)); err == nil {
		t.Fatal("shared issue accepted")
	}

	if _, err = f.svc.WithdrawKnowledge(f.ctx, util.MustParseUUID(p.CandidateID), protocol.CollaborationKnowledgeDecisionRequest{ProtocolVersion: 1, RequestID: uuid.NewString(), ExpectedStateRevision: "2", Reason: "no longer current"}); err != nil {
		t.Fatal(err)
	}
	out, err = read()
	if err != nil || out.Preparations[0].Entries[0].Version != "1" || out.Preparations[0].Entries[0].CurrentStatus != "withdrawn" {
		t.Fatalf("lawful withdrawn history lost: %+v %v", out, err)
	}
	f.fx.Exec(t, `UPDATE collaboration_memory_version SET content='',purged_at=now(),purged_by_user_id=$2,purge_reason='remove source' WHERE issue_id=$1`, f.issue.Issue.ID, f.creator)
	out, err = read()
	if err != nil || out.Preparations[0].EntriesAccess != "restricted" || len(out.Preparations[0].Entries) != 0 {
		t.Fatalf("purge: %+v %v", out, err)
	}
}

func TestTaskKnowledgeViewStartedAndSessionAreIndependentFacts(t *testing.T) {
	d := knowledgeStorageVersionFixture(t, 1)
	c := &d.Claims[0]
	a := &c.Attempts[0]
	observation := func(kind string) protocol.TaskKnowledgeObservation {
		return protocol.TaskKnowledgeObservation{ProtocolVersion: 1, RequestID: uuid.NewString(), PrepareID: c.Prepared.ID, ClaimGeneration: c.Descriptor.ClaimGeneration, DispatchedAt: c.Descriptor.DispatchedAt, AttemptSequence: 1, AttemptNonce: a.Authorization.AttemptNonce, Kind: kind}
	}
	started := observation("started")
	started.ProcessID = 17
	started.ProcessInstanceID = "PRIVATE_PROCESS"
	a.Observations = append(a.Observations, started)
	a.Started = true
	read := func(protocol.TaskKnowledgeManifestEntry) (*TaskKnowledgeEntry, *time.Time, error) {
		return nil, nil, nil
	}
	out, err := taskKnowledgeProjection(projectionTask(t, d), time.Now().UTC(), read)
	if err != nil || !out.Preparations[0].Attempts[0].ProcessStarted || out.Preparations[0].Attempts[0].SessionObserved {
		t.Fatalf("started: %+v %v", out, err)
	}
	native := observation("native_session")
	native.NativeSessionID = "PRIVATE_SESSION"
	native.Source = "system"
	a.Observations = append(a.Observations, native)
	a.BoundSessionID = native.NativeSessionID
	out, err = taskKnowledgeProjection(projectionTask(t, d), time.Now().UTC(), read)
	if err != nil || !out.Preparations[0].Attempts[0].SessionObserved {
		t.Fatalf("session: %+v %v", out, err)
	}
	ended := observation("terminated")
	ended.TerminationKind = "managed_launch_ended"
	ended.WaitObserved = true
	a.Observations = append(a.Observations, ended)
	a.Terminated = true
	out, err = taskKnowledgeProjection(projectionTask(t, d), time.Now().UTC(), read)
	if err != nil || out.Preparations[0].Attempts[0].Outcome != "ended" {
		t.Fatalf("ending: %+v %v", out, err)
	}
	raw, _ := json.Marshal(out)
	for _, secret := range []string{"PRIVATE_", "model_received", "adopted", "prompt_sha256", "nonce"} {
		if strings.Contains(string(raw), secret) {
			t.Fatalf("unsafe inference or identity: %s", secret)
		}
	}
}

func TestTaskKnowledgeViewTerminationFacts(t *testing.T) {
	for _, kind := range []string{"not_started", "unknown"} {
		t.Run(kind, func(t *testing.T) {
			d := knowledgeStorageVersionFixture(t, 1)
			c := &d.Claims[0]
			a := &c.Attempts[0]
			a.Observations = []protocol.TaskKnowledgeObservation{{ProtocolVersion: 1, RequestID: uuid.NewString(), PrepareID: c.Prepared.ID, ClaimGeneration: c.Descriptor.ClaimGeneration, DispatchedAt: c.Descriptor.DispatchedAt, AttemptSequence: 1, AttemptNonce: a.Authorization.AttemptNonce, Kind: "terminated", TerminationKind: kind}}
			a.Terminated = kind == "not_started"
			a.Refused = kind == "unknown"
			out, err := taskKnowledgeProjection(projectionTask(t, d), time.Now().UTC(), func(protocol.TaskKnowledgeManifestEntry) (*TaskKnowledgeEntry, *time.Time, error) {
				return nil, nil, nil
			})
			if err != nil || out.Preparations[0].Attempts[0].Outcome != kind || out.Preparations[0].Attempts[0].ProcessStarted {
				t.Fatalf("incorrect ending: %+v %v", out, err)
			}
		})
	}
}
