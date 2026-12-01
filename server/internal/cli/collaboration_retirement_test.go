package cli

import (
	"strings"
	"testing"
)

func TestRetiredCollaborationIdentityNeverFallsBackToHumanCredentials(t *testing.T) {
	collaborationEnvironmentFixture(t)
	run, err := ReadCollaborationContext()
	if run != nil || err == nil || !strings.Contains(err.Error(), "collaboration_ai_removed") {
		t.Fatalf("retired identity: %+v %v", run, err)
	}
}
