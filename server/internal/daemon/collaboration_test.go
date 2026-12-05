package daemon

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"runtime"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/daemon/collaborationrun"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

const collaborationPollerFakeArg = "__multica_collaboration_poller_fake"

func init() {
	if len(os.Args) != 2 {
		return
	}
	if os.Args[1] == collaborationrun.NamespaceHelperArg {
		os.Exit(collaborationrun.NamespaceHelperMain())
	}
	if os.Args[1] == collaborationPollerFakeArg {
		var input collaborationrun.ProviderInput
		if err := json.NewDecoder(os.Stdin).Decode(&input); err != nil || len(input.Inputs) != 1 {
			os.Exit(20)
		}
		if err := json.NewEncoder(os.Stdout).Encode(map[string]string{"outcome": protocol.CollaborationBusinessOutcomeSuccess, "body": input.Inputs[0].Body}); err != nil {
			os.Exit(21)
		}
		os.Exit(0)
	}
}

func TestCollaborationRunnerConfigRequiresExplicitLocalPaths(t *testing.T) {
	if cfg, err := parseCollaborationRunnerConfig(""); err != nil || cfg != nil {
		t.Fatal("default must stay disabled")
	}
	if _, err := parseCollaborationRunnerConfig(`{"runtime_id":"00000000-0000-4000-8000-000000000001","executable":"ambient-command","ledger_directory":"/private/ledger","sandbox_directory":"/private/sandbox"}`); err == nil {
		t.Fatal("accepted provider PATH lookup")
	}
	if _, err := parseCollaborationRunnerConfig(`{"runtime_id":"00000000-0000-4000-8000-000000000001","executable":"/private/fake","ledger_directory":"/private/ledger","sandbox_directory":"/private/sandbox","token":"ordinary-token"}`); err == nil {
		t.Fatal("config accepted an arbitrary credential")
	}
}

func TestCollaborationRestartReservesUnknownMachineCapacity(t *testing.T) {
	if runtime.GOOS != "linux" && runtime.GOOS != "darwin" && runtime.GOOS != "windows" {
		t.Skip("private ledger requires Linux, macOS or Windows")
	}
	root := t.TempDir()
	ledgerDir := filepath.Join(root, "ledger")
	ledger, err := collaborationrun.OpenLedger(ledgerDir)
	if err != nil {
		t.Fatal(err)
	}
	id := protocol.CollaborationRunIdentity{DeploymentID: "00000000-0000-4000-8000-000000000001", InstallationID: "00000000-0000-4000-8000-000000000002", IssueID: "00000000-0000-4000-8000-000000000003", SessionID: "00000000-0000-4000-8000-000000000004", TargetID: "00000000-0000-4000-8000-000000000005", ChannelID: "00000000-0000-4000-8000-000000000006", BatchID: "00000000-0000-4000-8000-000000000007", GroupID: "00000000-0000-4000-8000-000000000008", RunID: "00000000-0000-4000-8000-000000000009", LaunchNonce: "00000000-0000-4000-8000-000000000010", Fence: "1", ClaimGeneration: "1"}
	local, err := ledger.Lock(id.DeploymentID, id.InstallationID, id.RunID)
	if err != nil {
		t.Fatal(err)
	}
	if err := local.Register(id, "private-termination"); err != nil {
		t.Fatal(err)
	}
	if err := local.RequestPermit("1", "00000000-0000-4000-8000-000000000011"); err != nil {
		t.Fatal(err)
	}
	if err := local.Authorize(); err != nil {
		t.Fatal(err)
	}
	if err := local.Burn(); err != nil {
		t.Fatal(err)
	}
	if err := local.Close(); err != nil {
		t.Fatal(err)
	}
	d := &Daemon{cfg: Config{ServerBaseURL: "http://127.0.0.1:1", MaxConcurrentTasks: 1, CollaborationRunner: &CollaborationRunnerConfig{RuntimeID: id.TargetID, Executable: filepath.Join(root, "missing-provider"), LedgerDirectory: ledgerDir, SandboxDirectory: filepath.Join(root, "sandboxes")}}, client: NewClient("http://127.0.0.1:1"), logger: slog.New(slog.NewTextHandler(io.Discard, nil))}
	poller, reserved, err := d.initializeCollaborationPoller(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if poller == nil || reserved != 1 || poller.enabled {
		t.Fatalf("lost unknown slot or allowed legacy launch: reserved=%d enabled=%v", reserved, poller.enabled)
	}
	sem := newTaskSlotSemaphore(1)
	reserveCollaborationSlots(sem, reserved)
	select {
	case <-sem:
		t.Fatal("ordinary work acquired unknown collaboration capacity")
	default:
	}
}

func TestManagedCollaborationProfilesShareOneLedgerDirectory(t *testing.T) {
	if runtime.GOOS != "linux" && runtime.GOOS != "darwin" {
		t.Skip("POSIX ledger")
	}
	homeDirectory := t.TempDir()
	deploymentID := "00000000-0000-4000-8000-000000000001"
	installationID := "00000000-0000-4000-8000-000000000002"
	parent := filepath.Join(homeDirectory, ".multica", "management", deploymentID)
	if err := os.MkdirAll(parent, 0700); err != nil {
		t.Fatal(err)
	}
	cfg := &CollaborationRunnerConfig{RuntimeID: deploymentID, Executable: "/explicit/missing/fake", LedgerDirectory: filepath.Join(homeDirectory, "per-profile-ledger"), SandboxDirectory: filepath.Join(homeDirectory, "sandboxes")}
	d := &Daemon{cfg: Config{ServerBaseURL: "http://127.0.0.1:1", CollaborationRunner: cfg}, managed: &managedDaemonLifecycle{homeDirectory: homeDirectory, store: &ManagedCredentialStore{DeploymentID: deploymentID, InstallationID: installationID}}, client: NewClient("http://127.0.0.1:1"), logger: slog.New(slog.NewTextHandler(io.Discard, nil))}
	if _, _, err := d.initializeCollaborationPoller(context.Background()); err == nil {
		t.Fatal("per-profile ledger could admit the same nonce twice")
	}
	cfg.LedgerDirectory = filepath.Join(parent, "collaboration-runs", installationID)
	if _, reserved, err := d.initializeCollaborationPoller(context.Background()); err != nil || reserved != 0 {
		t.Fatalf("shared installation ledger: reserved=%d err=%v", reserved, err)
	}
}

func collaborationManagedPollerFixture(t *testing.T, serverURL, workspaceID, runtimeID string) (*Daemon, protocol.CollaborationRunClaimRequest) {
	t.Helper()
	root := t.TempDir()
	deploymentID, installationID := uuid.NewString(), uuid.NewString()
	parent := filepath.Join(root, ".multica", "management", deploymentID)
	if err := os.MkdirAll(parent, 0700); err != nil {
		t.Fatal(err)
	}
	config := &CollaborationRunnerConfig{RuntimeID: runtimeID, Executable: filepath.Join(root, "fake-provider"),
		LedgerDirectory: filepath.Join(parent, "collaboration-runs", installationID), SandboxDirectory: filepath.Join(root, "sandboxes")}
	d := New(Config{ServerBaseURL: serverURL, WorkspacesRoot: filepath.Join(root, "workspaces"),
		MaxConcurrentTasks: 1, PollInterval: time.Hour, CollaborationRunner: config}, slog.New(slog.NewTextHandler(io.Discard, nil)))
	d.managed = &managedDaemonLifecycle{homeDirectory: root, store: &ManagedCredentialStore{DeploymentID: deploymentID, InstallationID: installationID}}
	d.client.SetToken("mul_discovery_only")
	d.client.enableManagedTransport()
	credential := ManagedDaemonCredential{BindingID: uuid.NewString(), BindingEpoch: "9", CapabilityVersion: "1", DaemonToken: "mdt_poller_fixture",
		ExpiresAt: time.Now().Add(time.Hour).UTC().Format(time.RFC3339), PrincipalUserID: uuid.NewString(), AuthVersion: "1"}
	if err := d.client.installManagedCredential(workspaceID, credential); err != nil {
		t.Fatal(err)
	}
	request := protocol.CollaborationRunClaimRequest{ProtocolVersion: protocol.CollaborationRuntimeProtocolVersion,
		DeploymentID: deploymentID, InstallationID: installationID, RuntimeID: runtimeID,
		BindingID: credential.BindingID, BindingEpoch: credential.BindingEpoch, Containment: protocol.CollaborationContainmentLinuxPIDNamespace}
	return d, request
}
