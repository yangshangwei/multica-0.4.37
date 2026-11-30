package collaborationrun

import (
	"fmt"
	"os"
	"sync"

	"github.com/multica-ai/multica/server/pkg/protocol"
)

// This test-owned executable models an older CLI's unknown-option refusal. It
// runs before TestMain and never resolves a provider or accesses an account.
func init() {
	if path := os.Getenv("COLLAB_KNOWLEDGE_OLD_CLI_CAPTURE"); path != "" {
		for _, arg := range os.Args[1:] {
			if arg == "--no-session-persistence" {
				_ = os.WriteFile(path, []byte("refused unsupported persistence option"), 0600)
				_, _ = fmt.Fprintln(os.Stderr, "unknown option --no-session-persistence")
				os.Exit(2)
			}
		}
	}
}

type hostKnowledgeFixture struct {
	*launchHandoffFixture
	mu                         sync.Mutex
	preparations               []protocol.CollaborationRunKnowledgePrepare
	authorizations             []protocol.CollaborationRunKnowledgeAuthorization
	contribution               protocol.CollaborationKnowledgeContribution
	validity                   *protocol.TaskKnowledgeValidity
	refuse                     bool
	empty                      bool
	losePrepare, loseAuthorize bool
}
