package service

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"testing"

	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
)

// This frozen v1 representation is the identity already stored in mappings.
// Keep the literal bytes and digest when introducing a separate inputs protocol.
func TestPersonalWorkLegacyCanonicalDigest(t *testing.T) {
	p := CollaborationWorkIssueParams{
		CollaborationWorkflowRequest: CollaborationWorkflowRequest{
			CollaborationQueueRequest: CollaborationQueueRequest{
				IssueID:                  util.MustParseUUID("11111111-1111-4111-8111-111111111111"),
				RequestID:                "44444444-4444-4444-8444-444444444444",
				ExpectedLifecycleEpoch:   9007199254740993,
				ExpectedParticipantEpoch: 2,
				ExpectedAccountEpoch:     3,
			},
			ExpectedCollaborationRevision: 9007199254740995,
		},
		TargetWorkspaceID: util.MustParseUUID("22222222-2222-4222-8222-222222222222"),
		AgentID:           util.MustParseUUID("33333333-3333-4333-8333-333333333333"),
		Title:             "交接 <Alpha>",
		Description:       "first\nnext & \"quoted\"",
		Status:            "todo",
		Priority:          "none",
		AllowDuplicate:    false,
	}
	const canonical = `{"IssueID":"11111111-1111-4111-8111-111111111111","RequestID":"44444444-4444-4444-8444-444444444444","ExpectedLifecycleEpoch":9007199254740993,"ExpectedParticipantEpoch":2,"ExpectedAccountEpoch":3,"ExpectedCollaborationRevision":9007199254740995,"TargetWorkspaceID":"22222222-2222-4222-8222-222222222222","AgentID":"33333333-3333-4333-8333-333333333333","Title":"交接 \u003cAlpha\u003e","Description":"first\nnext \u0026 \"quoted\"","Status":"todo","Priority":"none","AllowDuplicate":false}`
	raw, err := json.Marshal(p)
	if err != nil {
		t.Fatal(err)
	}
	if string(raw) != canonical {
		t.Fatalf("legacy canonical bytes changed:\ngot  %s\nwant %s", raw, canonical)
	}
	sum := sha256.Sum256(raw)
	const digest = "1579c99b5a2c82353113e82c27fee6ef9a0f6219d12eb8d4e90f178c63e9b2ff"
	if got := hex.EncodeToString(sum[:]); got != digest {
		t.Fatalf("legacy mapping digest = %s, want %s", got, digest)
	}
	if got, err := personalWorkDigest(p, nil); err != nil || got != digest {
		t.Fatalf("production legacy digest = %s, %v; want %s", got, err, digest)
	}
}

func TestPersonalWorkOperationIsNotGenericWorkflowReceipt(t *testing.T) {
	f, p, _ := personalWorkFixture(t)
	f.fx.Insert(t, "collaboration_operation", testutil.Cols{
		"scope_kind": "issue", "scope_id": p.IssueID, "actor_user_id": f.handler,
		"request_id": p.RequestID, "kind": "personal_work_inputs_create", "payload_hash": "private-input-hash",
		"result_code": "private-work-result", "completed_at": testutil.Raw("now()"),
		"result": `{"status":200,"code":"private-work-result","collaboration_revision":"1","queue_state":"idle","control_version":"1","run_id":null,"run_settled":false}`,
	})
	if _, err := f.svc.GetWorkflowOperation(collaborationContext(f.handler), p.IssueID, p.RequestID); !collaborationErrorCode(err, "not_found") {
		t.Fatalf("generic recovery exposed private personal-work operation: %v", err)
	}
}
