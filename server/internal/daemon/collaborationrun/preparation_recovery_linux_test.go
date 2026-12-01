//go:build linux

package collaborationrun

import (
	"context"
	"os"
	"time"

	"github.com/multica-ai/multica/server/pkg/protocol"
)

type preparedSupervisorFixture struct {
	Bundle          *ProviderBundleConfig                 `json:"bundle"`
	Directory       string                                `json:"directory"`
	LedgerDirectory string                                `json:"ledger_directory"`
	ServerURL       string                                `json:"server_url"`
	Request         protocol.CollaborationRunClaimRequest `json:"request"`
	RunID           string                                `json:"run_id"`
}

func runPreparedSupervisorFixture() int {
	raw, err := os.ReadFile(os.Getenv("S4_PREPARED_SUPERVISOR_FIXTURE"))
	if err != nil {
		return 110
	}
	var fixture preparedSupervisorFixture
	if decodeStrict(raw, &fixture) != nil {
		return 111
	}
	ledger, err := OpenLedger(fixture.LedgerDirectory)
	if err != nil {
		return 112
	}
	client, err := NewClient(fixture.ServerURL, "mdt_fixture", nil)
	if err != nil {
		return 113
	}
	self, err := os.Executable()
	if err != nil {
		return 114
	}
	runner := &Runner{Ledger: ledger, Client: client, Controller: &NamespaceController{Bundle: fixture.Bundle, Directory: fixture.Directory, HelperExecutable: self}, RuntimeConfigEpoch: "5", StopPollInterval: 20 * time.Millisecond}
	finished, crash := make(chan struct{}), make(chan struct{})
	go func() { _ = runner.Run(context.Background(), fixture.RunID, fixture.Request); close(finished) }()
	go func() { var value [1]byte; _, _ = os.Stdin.Read(value[:]); close(crash) }()
	select {
	case <-finished:
		return 115
	case <-crash:
		return 23
	}
}
