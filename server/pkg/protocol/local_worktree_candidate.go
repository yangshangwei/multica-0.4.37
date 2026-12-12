package protocol

import (
	"strings"

	"github.com/google/uuid"
)

// LocalWorktreeCandidate pins the code delivered by one successful local
// worktree turn. BaseCommit includes the user's replayed changes, if any.
// These local Git identities do not imply publication, verification or approval.
type LocalWorktreeCandidate struct {
	BaseCommit string `json:"base_commit"`
	Commit     string `json:"commit"`
	Tree       string `json:"tree"`
}

// Valid checks only the daemon's wire representation. All three identifiers
// must use the same Git object format, with a distinct delivered commit.
func (c *LocalWorktreeCandidate) Valid() bool {
	if c == nil {
		return false
	}
	size := len(c.Commit)
	if (size != 40 && size != 64) || c.BaseCommit == c.Commit {
		return false
	}
	for _, id := range []string{c.BaseCommit, c.Commit, c.Tree} {
		if len(id) != size || strings.Trim(id, "0") == "" || strings.Trim(id, "0123456789abcdef") != "" {
			return false
		}
	}
	return true
}

// DaemonCapabilityDeliveryVerificationV1 advertises isolated checkout and
// post-run validation of the exact target named by a delivery claim.
const DaemonCapabilityDeliveryVerificationV1 = "delivery-verification-v1"

// DeliveryVerificationTarget identifies the implementation execution and local
// project resource whose committed contents this run must inspect.
type DeliveryVerificationTarget struct {
	SourceTaskID string                 `json:"source_task_id"`
	Candidate    LocalWorktreeCandidate `json:"candidate"`
	ResourceID   string                 `json:"resource_id"`
}

// Valid checks the wire format. Access and association with the current issue
// still need to be checked by the server and the daemon.
func (t *DeliveryVerificationTarget) Valid() bool {
	if t == nil || !t.Candidate.Valid() {
		return false
	}
	for _, value := range []string{t.SourceTaskID, t.ResourceID} {
		id, err := uuid.Parse(value)
		if err != nil || id == uuid.Nil || id.String() != value {
			return false
		}
	}
	return true
}
