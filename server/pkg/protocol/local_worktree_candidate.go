package protocol

import "strings"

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
