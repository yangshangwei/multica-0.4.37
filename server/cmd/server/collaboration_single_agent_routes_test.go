package main

import (
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/daemon/collaborationrun"
	"github.com/multica-ai/multica/server/internal/installation"
	"github.com/multica-ai/multica/server/internal/service"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

const collaborationRouteFakeArg = "__multica_collaboration_route_fake"

// Fixture children exit before the integration TestMain can open a database or
// start a second server. The executable itself is a fresh test-owned copy.
func init() {
	if len(os.Args) == 2 && os.Args[1] == collaborationrun.NamespaceHelperArg {
		os.Exit(collaborationrun.NamespaceHelperMain())
	}
	if len(os.Args) == 4 && os.Args[1] == collaborationRouteFakeArg {
		os.Exit(collaborationRouteFake(os.Args[2], os.Args[3]))
	}
}

func collaborationRouteFake(mode, address string) int {
	var input collaborationrun.ProviderInput
	if err := json.NewDecoder(os.Stdin).Decode(&input); err != nil || len(input.Inputs) == 0 {
		return 20
	}
	connection, err := net.DialTimeout("tcp", address, 5*time.Second)
	if err != nil {
		return 21
	}
	defer connection.Close()
	if err = json.NewEncoder(connection).Encode(input); err != nil {
		return 22
	}
	if mode == "block" {
		var b [1]byte
		_, _ = connection.Read(b[:])
		return 0
	}
	if mode != "succeed" {
		return 23
	}
	if err := json.NewEncoder(os.Stdout).Encode(map[string]string{"outcome": protocol.CollaborationBusinessOutcomeSuccess, "body": fmt.Sprintf("Processed %d immutable inputs", len(input.Inputs))}); err != nil {
		return 24
	}
	return 0
}

type collaborationRouteFixture struct {
	managed                       *platformAdminRouterFixture
	server                        *httptest.Server
	owner, contributor            string
	ownerToken, contributorToken  string
	issue, session, target, agent string
	runtime, deployment           string
	binding                       service.InstallationBindingResult
	installationID                string
}

func newCollaborationRouteFixture(t *testing.T) *collaborationRouteFixture {
	t.Helper()
	f := newManagedRouterFixture(t)
	// Clone the actual migrated tables into the existing router fixture schema.
	// Current-authority joins and historical proof joins must see the same
	// fixture users/issues, never fall through to another package's rows.
	rows, err := testPool.Query(t.Context(), `SELECT tablename FROM pg_tables WHERE schemaname='public'
		AND (tablename LIKE 'collaboration\_%' ESCAPE '\' OR tablename IN ('issue','issue_collaboration','issue_participant','issue_handoff','comment','issue_status','agent_invocation_target','squad','squad_member')) ORDER BY tablename`)
	if err != nil {
		t.Fatal(err)
	}
	var tables []string
	for rows.Next() {
		var table string
		if err = rows.Scan(&table); err != nil {
			rows.Close()
			t.Fatal(err)
		}
		tables = append(tables, table)
	}
	if err = rows.Err(); err != nil {
		rows.Close()
		t.Fatal(err)
	}
	rows.Close()
	for _, table := range tables {
		f.fx.Exec(t, "CREATE TABLE "+pgx.Identifier{table}.Sanitize()+" (LIKE "+pgx.Identifier{"public", table}.Sanitize()+" INCLUDING ALL)")
	}
	// LIKE does not copy triggers. Use the production allocator in this
	// schema so native executions have the same serialized turn identities.
	f.fx.Exec(t, `CREATE TRIGGER collaboration_run_leader_turn BEFORE INSERT OR UPDATE ON collaboration_run
		FOR EACH ROW EXECUTE FUNCTION public.collaboration_assign_leader_turn()`)
	f.fx.InsertNoID(t, "collaboration_execution_gate", testutil.Cols{"id": 1, "enabled": false, "creation_enabled": false}, "id=$1", 1)
	owner, contributor := f.user(t, ""), f.user(t, "")
	f.fx.UserID = owner
	ws := f.fx.Workspace(t, "Collaboration vertical", "collaboration-vertical-"+uuid.NewString())
	f.fx.WorkspaceID = ws
	f.fx.Member(t, ws, owner, "owner")
	var organization string
	f.fx.QueryRow(t, "SELECT id::text FROM organization").Scan(&organization)
	f.fx.InsertNoID(t, "organization_workspace", testutil.Cols{"workspace_id": ws, "organization_id": organization}, "workspace_id=$1", ws)
	ownerToken := platformRouterJWT(t, owner, nil)
	pat, err := auth.GeneratePATToken()
	if err != nil {
		t.Fatal(err)
	}
	f.fx.Insert(t, "personal_access_token", testutil.Cols{"user_id": owner, "name": "Fixture daemon binding", "token_hash": auth.HashToken(pat), "token_prefix": "mul_", "auth_version": 1, "expires_at": time.Now().Add(time.Hour)})
	public, private, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	key := base64.RawURLEncoding.EncodeToString(public)
	challenge := func(body any) installation.Proof {
		t.Helper()
		var out installation.Challenge
		f.request(t, ownerToken, false, http.MethodPost, "/api/installations/challenges", body, nil).Want(http.StatusOK).JSON(&out)
		payload, err := base64.RawURLEncoding.DecodeString(out.SignaturePayload)
		if err != nil {
			t.Fatal(err)
		}
		return installation.Proof{ChallengeID: out.ChallengeID, SignaturePayload: out.SignaturePayload, BodyPayload: out.BodyPayload,
			Signature: base64.RawURLEncoding.EncodeToString(ed25519.Sign(private, payload))}
	}
	var enrolled service.InstallationEnrollment
	f.request(t, ownerToken, false, http.MethodPost, "/api/installations/enroll", challenge(map[string]any{
		"purpose": "enroll", "public_key": key, "desktop_version": "0.4.40", "os": "linux",
	}), nil).Want(http.StatusOK).JSON(&enrolled)
	daemonID := uuid.NewString()
	var binding service.InstallationBindingResult
	f.request(t, pat, false, http.MethodPost, "/api/daemon/installation-bindings", challenge(map[string]any{
		"purpose": "bind", "public_key": key, "installation_id": enrolled.InstallationID, "workspace_id": ws,
		"daemon_id": daemonID, "expected_binding_epoch": nil,
	}), nil).Want(http.StatusOK).JSON(&binding)
	runtimeID := f.fx.Runtime(t, "Test-owned Linux provider", testutil.Cols{"owner_id": owner, "daemon_id": daemonID,
		"runtime_mode": "local", "provider": "codex", "status": "online", "last_seen_at": time.Now()})
	agent := f.fx.Agent(t, "Test-owned direct agent", runtimeID, testutil.Cols{"owner_id": owner, "kind": "user", "max_concurrent_tasks": 1})
	issue := f.fx.Issue(t, "Comment to sealed proof", testutil.Cols{"assignee_type": "member", "assignee_id": owner})
	f.fx.InsertNoID(t, "issue_collaboration", testutil.Cols{"initiator_user_id": owner, "issue_id": issue}, "issue_id=$1", issue)
	session := f.fx.Insert(t, "collaboration_session", testutil.Cols{"issue_id": issue})
	for _, user := range []string{owner, contributor} {
		f.fx.InsertNoID(t, "issue_participant", testutil.Cols{"issue_id": issue, "user_id": user}, "issue_id=$1 AND user_id=$2", issue, user)
		f.fx.InsertNoID(t, "collaboration_account_fence", testutil.Cols{"user_id": user}, "user_id=$1", user)
	}
	// Retained fixture identity; no registration or consent producers.
	roster, _ := json.Marshal([]collaboration.TargetResource{{Role: "agent", AgentID: agent, RuntimeID: runtimeID, OwnerUserID: owner, ExecutionWorkspaceID: ws}})
	target := f.fx.Insert(t, "collaboration_target", testutil.Cols{"session_id": session, "kind": "agent", "resource_id": agent, "roster": roster})
	server := httptest.NewServer(f.router)
	t.Cleanup(server.Close)
	return &collaborationRouteFixture{managed: f, server: server, owner: owner, contributor: contributor,
		ownerToken: ownerToken, contributorToken: platformRouterJWT(t, contributor, nil), issue: issue, session: session, target: target,
		agent: agent, runtime: runtimeID, deployment: auth.ManagedDeploymentID(), binding: binding, installationID: enrolled.InstallationID}
}

func (f *collaborationRouteFixture) comment(t *testing.T, contributor bool, text string) service.CollaborationCommentReceipt {
	t.Helper()
	token := f.ownerToken
	if contributor {
		token = f.contributorToken
	}
	var result service.CollaborationCommentReceipt
	f.managed.request(t, token, false, http.MethodPost, "/api/collaboration/issues/"+f.issue+"/comments", map[string]any{
		"content":                  "[@Direct](mention://agent/" + f.agent + ") " + text,
		"expected_lifecycle_epoch": "1", "expected_participant_epoch": "1", "expected_account_epoch": "1",
		"target_versions": []map[string]string{{"target_id": f.target, "expected_target_epoch": "1", "expected_config_version": "1"}},
	}, nil).Want(http.StatusCreated).JSON(&result)
	if len(result.Targets) != 1 || result.Targets[0].State != "waiting" || !result.Targets[0].CommandID.Valid || !result.Targets[0].BatchID.Valid {
		t.Fatalf("comment did not append its immutable waiting input: code=%s", result.Code)
	}
	return result
}

func (f *collaborationRouteFixture) controlBody(t *testing.T, action, scope string) map[string]any {
	t.Helper()
	q := db.New(f.managed.pool)
	session, err := q.GetCollaborationSession(t.Context(), util.MustParseUUID(f.issue))
	if err != nil {
		t.Fatal(err)
	}
	targets, err := q.ListCollaborationTargets(t.Context(), session.ID)
	if err != nil {
		t.Fatal(err)
	}
	observed := make([]service.CollaborationTargetControl, 0, len(targets))
	for _, target := range targets {
		value := service.CollaborationTargetControl{TargetID: target.ID, ExpectedTargetEpoch: target.TargetEpoch,
			ExpectedConfigVersion: target.ConfigVersion, ExpectedControlVersion: target.ControlVersion,
			ObservedGroupID: target.ActiveGroupID, ObservedGroupGeneration: target.GroupGeneration}
		if action == "resume" {
			value.ExpectedHoldVersion = target.HoldVersion
		}
		observed = append(observed, value)
	}
	body := map[string]any{"action": action, "scope": scope, "expected_lifecycle_epoch": "1",
		"expected_participant_epoch": "1", "expected_account_epoch": "1", "targets": observed}
	if scope == "issue" {
		body["expected_control_version"] = strconv.FormatInt(session.ControlVersion, 10)
		body["expected_target_set_version"] = strconv.FormatInt(session.TargetSetVersion, 10)
	}
	if action == "resume" {
		gate, err := q.GetCollaborationGate(t.Context())
		if err != nil {
			t.Fatal(err)
		}
		body["expected_execution_epoch"] = strconv.FormatInt(gate.Epoch, 10)
	}
	return body
}

func (f *collaborationRouteFixture) control(t *testing.T, key string, body map[string]any, status int) service.CollaborationQueueReceipt {
	t.Helper()
	var result service.CollaborationQueueReceipt
	f.managed.request(t, f.ownerToken, false, http.MethodPost, "/api/collaboration/issues/"+f.issue+"/control", body,
		map[string]string{"Idempotency-Key": key}).Want(status).JSON(&result)
	return result
}

type collaborationProofBarrier struct {
	entered chan struct{}
	release chan struct{}
	seen    sync.Once
	opened  sync.Once
}

func (b *collaborationProofBarrier) RoundTrip(r *http.Request) (*http.Response, error) {
	if strings.HasSuffix(r.URL.Path, "/proof") {
		b.seen.Do(func() { close(b.entered) })
		select {
		case <-b.release:
		case <-r.Context().Done():
			return nil, r.Context().Err()
		}
	}
	return http.DefaultTransport.RoundTrip(r)
}

func (b *collaborationProofBarrier) open() { b.opened.Do(func() { close(b.release) }) }

func collaborationRouteController(t *testing.T, mode, address string) *collaborationrun.NamespaceController {
	t.Helper()
	executable, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	raw, err := os.ReadFile(executable)
	if err != nil {
		t.Fatal(err)
	}
	fake := filepath.Join(t.TempDir(), "fixture-provider")
	if err = os.WriteFile(fake, raw, 0700); err != nil {
		t.Fatal(err)
	}
	controller := &collaborationrun.NamespaceController{Executable: fake, HelperExecutable: executable,
		Directory: filepath.Join(t.TempDir(), "namespaces"), Arguments: []string{collaborationRouteFakeArg, mode, address}}
	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()
	if err = controller.Probe(ctx); err != nil {
		t.Fatalf("opt-in Linux route test requires kernel namespace support and a static test binary: %v", err)
	}
	return controller
}

func collaborationRouteObservation(t *testing.T, listener net.Listener) (net.Conn, collaborationrun.ProviderInput) {
	t.Helper()
	if err := listener.(*net.TCPListener).SetDeadline(time.Now().Add(10 * time.Second)); err != nil {
		t.Fatal(err)
	}
	conn, err := listener.Accept()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = conn.Close() })
	if err = conn.SetReadDeadline(time.Now().Add(10 * time.Second)); err != nil {
		t.Fatal(err)
	}
	var observed collaborationrun.ProviderInput
	if err = json.NewDecoder(conn).Decode(&observed); err != nil {
		t.Fatal(err)
	}
	return conn, observed
}
