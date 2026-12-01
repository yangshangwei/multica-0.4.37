package service

import (
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"testing"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/installation"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
)

type stageCapabilitiesReadFixture struct {
	*stageRuntimeFixture
	daemon   *managedCollaborationFixture
	evidence CollaborationStageCodeEvidenceView
}

// Ordinary idle claims and retained artifact reads share the actual QA account.
// No collaboration target registration, consent, preparation or run is created.
func newStageCapabilitiesReadFixture(t *testing.T) *stageCapabilitiesReadFixture {
	t.Helper()
	f := newStageCompletionFixture(t).stageRuntimeFixture
	t.Setenv("MULTICA_AUTH_MODE", "password")
	t.Setenv("MULTICA_DEPLOYMENT_ID", "68150177-594d-45d8-8a84-bc979b498b04")
	f.fx.Member(t, f.workspace, f.stage.qa, "admin")
	org, err := f.svc.Queries.GetInternalOrganization(f.ctx)
	if err != nil {
		t.Fatal(err)
	}
	public, _, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	id := f.fx.Insert(t, "managed_installation", testutil.Cols{"deployment_id": auth.ManagedDeploymentID(), "organization_id": org.ID, "public_key": []byte(public), "key_fingerprint": installation.Digest(public), "responsible_user_id": f.stage.qa, "os": "linux"})
	f.installation, err = f.svc.Queries.GetManagedInstallation(context.Background(), util.MustParseUUID(id))
	if err != nil {
		t.Fatal(err)
	}
	daemon := ownerSwitchNamespace(t, f.managedCollaborationFixture, f.stage.qa, "Ordinary QA claim "+uuid.NewString())
	evidence := f.stage.evidence(t, f.stage.qaCtx, f.candidate)
	if evidence.Candidate.CandidateID != util.UUIDToString(f.candidate.CandidateID) || evidence.Candidate.Baseline == nil || evidence.Candidate.Baseline.Artifact == nil {
		t.Fatal("QA read prerequisite lost the retained readable artifact candidate")
	}
	session, ok := auth.PasswordSessionFromContext(daemon.daemonCtx)
	if !ok || session.UserID != f.stage.qa || daemon.runtime.OwnerID != util.MustParseUUID(f.stage.qa) || session.BindingID != util.UUIDToString(daemon.binding.ID) || daemon.binding.PrincipalUserID != daemon.runtime.OwnerID {
		t.Fatal("ordinary claim and artifact read do not use the same current QA identity")
	}
	if f.fx.Count(t, `SELECT count(*) FROM collaboration_run WHERE session_id=$1`, f.issue.SessionID) != 0 {
		t.Fatal("ordinary claim fixture created shared execution")
	}
	return &stageCapabilitiesReadFixture{stageRuntimeFixture: f, daemon: daemon, evidence: evidence}
}
