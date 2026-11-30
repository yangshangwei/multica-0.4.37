package service

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

type runtimeKnowledgeFixture struct {
	*managedCollaborationFixture
	caps     protocol.CollaborationRuntimeCapabilities
	proposal protocol.CollaborationKnowledgeProposal
	run      pgtype.UUID
	claim    protocol.CollaborationRunClaimResponse
	prepare  protocol.CollaborationRunKnowledgePrepare
	permit   protocol.CollaborationRunPermitRequest
	business string
	hash     string
}

func newRuntimeKnowledgeFixture(t *testing.T, approved, negotiated bool, ttl ...time.Duration) *runtimeKnowledgeFixture {
	t.Helper()
	return newProviderRuntimeKnowledgeFixture(t, "claude", approved, negotiated, ttl...)
}

func newProviderRuntimeKnowledgeFixture(t *testing.T, provider string, approved, negotiated bool, ttl ...time.Duration) *runtimeKnowledgeFixture {
	t.Helper()
	f, caps := newHostCollaborationFixture(t)
	f.fx.Exec(t, `UPDATE agent_runtime SET provider=$2 WHERE id=$1`, f.runtime.ID, provider)
	var err error
	f.runtime, err = f.svc.Queries.GetAgentRuntime(f.ctx, f.runtime.ID)
	if err != nil {
		t.Fatal(err)
	}
	registration := hostCapabilityRegistration(f)
	if _, err = f.svc.RegisterRuntimeCapabilities(f.daemonCtx, registration); err != nil {
		t.Fatal(err)
	}
	f.runtime, err = f.svc.Queries.GetAgentRuntime(f.ctx, f.runtime.ID)
	if err != nil {
		t.Fatal(err)
	}
	renewHostConsent(t, f)
	caps = registration.Capabilities
	f.svc.KnowledgeContextEnabled = true
	f.fx.Cleanup(t, `DELETE FROM collaboration_memory_version WHERE issue_id=$1`, f.issue.Issue.ID)
	f.fx.Cleanup(t, `DELETE FROM collaboration_knowledge_candidate WHERE source_issue_id=$1`, f.issue.Issue.ID)
	f.fx.Cleanup(t, `DELETE FROM collaboration_knowledge_target WHERE workspace_id=$1`, f.workspace)
	f.fx.Cleanup(t, `DELETE FROM collaboration_knowledge_invalidation WHERE target_workspace_id=$1`, f.workspace)
	p := knowledgeServiceProposal(t, f.collaborationQueueFixture)
	publish := func() {
		if len(ttl) > 0 {
			expiry := knowledgeDBNow(t, f.collaborationQueueFixture).Add(ttl[0]).UTC()
			p.ExpiresAt = &expiry
		}
		if _, err = f.svc.ProposeKnowledge(f.ctx, f.issue.Issue.ID, p); err != nil {
			t.Fatal(err)
		}
		if approved {
			if _, err = f.svc.ApproveKnowledge(f.ctx, util.MustParseUUID(p.CandidateID), protocol.CollaborationKnowledgeApproveRequest{ProtocolVersion: 1, RequestID: uuid.NewString(), ExpectedStateRevision: "1", ExpectedVersion: "1", ExpectedContentSHA256: protocol.CollaborationKnowledgeHash(p.Content)}); err != nil {
				t.Fatal(err)
			}
		}
	}
	if len(ttl) == 0 {
		publish()
	}
	submitHostCommand(t, f, f.creator, "first accepted author input")
	submitHostCommand(t, f, f.handler, "second accepted author input")
	resume := f.issueControl(t)
	resume.ExecutionViewVersion = 6
	if _, err = f.svc.ResumeQueue(f.ctx, CollaborationResumeQueueParams{CollaborationStopQueueParams: resume, ExpectedExecutionEpoch: f.gateEpoch}); err != nil {
		t.Fatal(err)
	}
	listed, err := f.svc.ListRuntimeRuns(f.daemonCtx, f.runtime.ID)
	if err != nil || len(listed.RunIDs) != 1 {
		t.Fatalf("run list: %v %v", listed, err)
	}
	run := util.MustParseUUID(listed.RunIDs[0])
	request := hostClaimRequest(t, f, caps)
	if negotiated {
		request.KnowledgeVersion = 1
	}
	claim, err := f.svc.ClaimRuntimeRun(f.daemonCtx, run, request)
	if err != nil {
		t.Fatal(err)
	}
	hash := auth.HashToken("mdt_" + uuid.NewString())
	f.fx.Insert(t, "daemon_token", testutil.Cols{"token_hash": hash, "workspace_id": f.workspace, "daemon_id": f.runtime.DaemonID.String, "user_id": f.creator, "auth_version": 1, "expires_at": time.Now().Add(time.Hour)})
	permit := hostPermitRequest(claim, 1, "provider")
	authorized, err := f.svc.PermitRuntimeRun(f.daemonCtx, run, permit)
	if err != nil {
		t.Fatal(err)
	}
	handoff, err := f.svc.RuntimeHandoffSnapshot(context.Background(), run, authorized.BusinessToken, protocol.CollaborationHandoffSnapshotRequest{RequestID: uuid.NewString(), MemoryVersion: "1"})
	if err != nil {
		t.Fatal(err)
	}
	// Start the short expiry window after runtime setup, before first disclosure.
	if len(ttl) > 0 {
		publish()
	}
	return &runtimeKnowledgeFixture{managedCollaborationFixture: f, caps: caps, proposal: p, run: run, claim: claim, permit: permit, business: authorized.BusinessToken, hash: hash, prepare: protocol.CollaborationRunKnowledgePrepare{ProtocolVersion: 1, Identity: claim.Identity, RequestID: uuid.NewString(), HandoffID: handoff.SnapshotID, InvocationFingerprint: strings.Repeat("a", 64)}}
}

func (f *runtimeKnowledgeFixture) authorize(t *testing.T, bundle protocol.CollaborationRunKnowledgeBundle) (protocol.CollaborationRunKnowledgeAuthorization, error) {
	t.Helper()
	p := protocol.CollaborationRunKnowledgeAuthorization{CollaborationRunKnowledgePrepare: f.prepare, ManifestSHA256: bundle.ManifestSHA256, PromptSHA256: strings.Repeat("b", 64), AttemptSeq: f.permit.AttemptSeq, AttemptNonce: f.permit.AttemptNonce}
	_, err := f.svc.BindRuntimeHandoff(context.Background(), f.run, f.business, protocol.CollaborationHandoffBinding{SnapshotID: p.HandoffID, PromptSHA256: p.PromptSHA256, AttemptSeq: p.AttemptSeq, AttemptNonce: p.AttemptNonce})
	if err != nil {
		return p, err
	}
	return f.svc.AuthorizeRuntimeKnowledge(f.daemonCtx, f.run, f.hash, p)
}
