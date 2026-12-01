package main

import (
	"crypto/ed25519"
	"crypto/rand"
	"encoding/base64"
	"net/http"
	"reflect"
	"strconv"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/installation"
	"github.com/multica-ai/multica/server/internal/service"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

// Reuse the real router, source issue and human participants while enrolling an
// independent installation/daemon namespace. Each lane must own its capacity;
// reusing the first runtime would only test shared-resource waiting.
func secondCollaborationRouteTarget(t *testing.T, first *collaborationRouteFixture) *collaborationRouteFixture {
	t.Helper()
	f := *first
	public, private, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	key := base64.RawURLEncoding.EncodeToString(public)
	challenge := func(body any) installation.Proof {
		t.Helper()
		var value installation.Challenge
		f.managed.request(t, f.ownerToken, false, http.MethodPost, "/api/installations/challenges", body, nil).Want(http.StatusOK).JSON(&value)
		canonical, err := base64.RawURLEncoding.DecodeString(value.SignaturePayload)
		if err != nil {
			t.Fatal(err)
		}
		return installation.Proof{ChallengeID: value.ChallengeID, SignaturePayload: value.SignaturePayload, BodyPayload: value.BodyPayload,
			Signature: base64.RawURLEncoding.EncodeToString(ed25519.Sign(private, canonical))}
	}
	var enrolled service.InstallationEnrollment
	f.managed.request(t, f.ownerToken, false, http.MethodPost, "/api/installations/enroll", challenge(map[string]any{
		"purpose": "enroll", "public_key": key, "desktop_version": "0.4.40", "os": "linux",
	}), nil).Want(http.StatusOK).JSON(&enrolled)
	pat, err := auth.GeneratePATToken()
	if err != nil {
		t.Fatal(err)
	}
	f.managed.fx.Insert(t, "personal_access_token", testutil.Cols{"user_id": f.owner, "name": "Second fixture installation", "token_hash": auth.HashToken(pat), "token_prefix": "mul_", "auth_version": 1, "expires_at": time.Now().Add(time.Hour)})
	daemonID, workspace := uuid.NewString(), f.managed.fx.WorkspaceID
	f.managed.request(t, pat, false, http.MethodPost, "/api/daemon/installation-bindings", challenge(map[string]any{
		"purpose": "bind", "public_key": key, "installation_id": enrolled.InstallationID, "workspace_id": workspace,
		"daemon_id": daemonID, "expected_binding_epoch": nil,
	}), nil).Want(http.StatusOK).JSON(&f.binding)
	f.installationID = enrolled.InstallationID
	f.runtime = f.managed.fx.Runtime(t, "Independent test-owned Linux provider", testutil.Cols{"owner_id": f.owner, "daemon_id": daemonID,
		"runtime_mode": "local", "provider": "codex", "status": "online", "last_seen_at": time.Now()})
	f.agent = f.managed.fx.Agent(t, "Second direct execution lane", f.runtime, testutil.Cols{"owner_id": f.owner, "kind": "user", "max_concurrent_tasks": 1})
	session, err := db.New(f.managed.pool).GetCollaborationSession(t.Context(), util.MustParseUUID(f.issue))
	if err != nil {
		t.Fatal(err)
	}
	var registered service.CollaborationQueueReceipt
	f.managed.request(t, f.ownerToken, false, http.MethodPost, "/api/collaboration/issues/"+f.issue+"/targets", map[string]any{
		"expected_lifecycle_epoch": "1", "expected_participant_epoch": "1", "expected_account_epoch": "1",
		"expected_target_set_version": strconv.FormatInt(session.TargetSetVersion, 10), "kind": "agent", "resource_id": f.agent,
		"roster": []collaboration.TargetResource{{Role: "agent", AgentID: f.agent, RuntimeID: f.runtime, ExecutionWorkspaceID: workspace, OwnerUserID: f.owner}},
	}, nil).Want(http.StatusCreated).JSON(&registered)
	f.target = util.UUIDToString(registered.TargetID)
	consentCollaborationRouteTarget(t, &f)
	if f.target == first.target || f.binding.BindingID == first.binding.BindingID || f.installationID == first.installationID {
		t.Fatal("second lane reused the first resource identity")
	}
	return &f
}

func consentCollaborationRouteTarget(t *testing.T, f *collaborationRouteFixture) {
	t.Helper()
	f.managed.request(t, f.ownerToken, false, http.MethodPost, "/api/collaboration/issues/"+f.issue+"/targets/"+f.target+"/consents", map[string]any{
		"expected_lifecycle_epoch": "1", "expected_participant_epoch": "1", "expected_account_epoch": "1",
		"agent_id": f.agent, "expected_target_epoch": "1", "expected_config_version": "1",
		"identity": map[string]any{"kind": "managed", "installation_id": f.installationID, "binding_id": f.binding.BindingID, "binding_epoch": f.binding.BindingEpoch},
	}, nil).Want(http.StatusCreated)
}

func holdCollaborationRouteTarget(t *testing.T, f *collaborationRouteFixture) {
	t.Helper()
	var grant string
	var epoch int64
	f.managed.fx.QueryRow(t, `SELECT id::text,epoch FROM collaboration_grant WHERE target_id=$1 AND revoked_at IS NULL`, f.target).Scan(&grant, &epoch)
	f.managed.request(t, f.ownerToken, false, http.MethodPost, "/api/collaboration/issues/"+f.issue+"/grants/"+grant+"/revoke", map[string]any{
		"expected_lifecycle_epoch": "1", "expected_participant_epoch": "1", "expected_account_epoch": "1", "expected_grant_epoch": strconv.FormatInt(epoch, 10),
	}, nil).Want(http.StatusOK)
	consentCollaborationRouteTarget(t, f)
	if f.managed.fx.Count(t, `SELECT count(*) FROM collaboration_target WHERE id=$1 AND hold_reason='grant_required' AND queue_state='paused'`, f.target) != 1 {
		t.Fatal("new owner consent released a target hold or resumed its stopped lane")
	}
}

func collaborationRouteTargetResumeBody(t *testing.T, f *collaborationRouteFixture) map[string]any {
	t.Helper()
	body := f.controlBody(t, "resume", "target")
	for _, target := range body["targets"].([]service.CollaborationTargetControl) {
		if util.UUIDToString(target.TargetID) == f.target {
			body["targets"] = []service.CollaborationTargetControl{target}
			return body
		}
	}
	t.Fatal("selected target missing from the source control snapshot")
	return nil
}

func collaborationRouteControlState(t *testing.T, f *collaborationRouteFixture) string {
	t.Helper()
	var snapshot string
	f.managed.fx.QueryRow(t, `SELECT jsonb_build_object(
		'session', (SELECT to_jsonb(s) FROM collaboration_session s WHERE s.id=$1),
		'channels', (SELECT jsonb_agg(to_jsonb(c) ORDER BY c.id) FROM collaboration_channel c WHERE c.session_id=$1),
		'targets', (SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id) FROM collaboration_target t WHERE t.session_id=$1),
		'commands', (SELECT jsonb_agg(to_jsonb(c) ORDER BY c.id) FROM collaboration_command c WHERE c.session_id=$1),
		'groups', (SELECT jsonb_agg(to_jsonb(g) ORDER BY g.id) FROM collaboration_execution_group g WHERE g.session_id=$1),
		'runs', (SELECT jsonb_agg(to_jsonb(r) ORDER BY r.id) FROM collaboration_run r WHERE r.session_id=$1),
		'reservations', (SELECT jsonb_agg(to_jsonb(v) ORDER BY v.run_id) FROM collaboration_runtime_reservation v JOIN collaboration_run r ON r.id=v.run_id WHERE r.session_id=$1),
		'events', (SELECT jsonb_agg(to_jsonb(e) ORDER BY e.id) FROM collaboration_event e WHERE e.issue_id=$2)
	)::text`, f.session, f.issue).Scan(&snapshot)
	return snapshot
}

func recoverCollaborationRouteControl(t *testing.T, f *collaborationRouteFixture, key string, want service.CollaborationQueueReceipt) {
	t.Helper()
	var receipt service.CollaborationQueueReceipt
	f.managed.request(t, f.ownerToken, false, http.MethodGet, "/api/collaboration/issues/"+f.issue+"/control/operations/"+key, nil, nil).Want(http.StatusOK).JSON(&receipt)
	if !reflect.DeepEqual(receipt, want) {
		t.Fatal("operation recovery replaced the original control identity or decision")
	}
}
