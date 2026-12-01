package service

import (
	"testing"
)

func enableHostCutover(t *testing.T, f *managedCollaborationFixture) {
	t.Helper()
	gate, err := f.svc.Queries.GetCollaborationGate(f.ctx)
	if err != nil {
		t.Fatal(err)
	}
	f.fx.Cleanup(t, `UPDATE collaboration_execution_gate SET host_execution_enabled=$1 WHERE id=1`, gate.HostExecutionEnabled)
	f.fx.Exec(t, `UPDATE collaboration_execution_gate SET host_execution_enabled=true,epoch=epoch+1 WHERE id=1`)
	f.gateEpoch = gate.Epoch + 1
}
