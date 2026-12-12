package execenv

import (
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strings"

	"github.com/multica-ai/multica/server/pkg/protocol"
)

// The caller holds the repository lock. Verification uses a detached checkout
// of the exact object and never snapshots or adopts anyone's working state.
func prepareVerificationWorktree(root, path, rel string, candidate protocol.LocalWorktreeCandidate) (*LocalWorktree, error) {
	if !candidate.Valid() {
		return nil, errors.New("invalid delivery verification candidate")
	}
	if _, err := os.Lstat(path); !errors.Is(err, os.ErrNotExist) {
		return nil, fmt.Errorf("verification worktree path unavailable: %s", path)
	}
	if _, err := runGit(root, "merge-base", "--is-ancestor", candidate.BaseCommit, candidate.Commit); err != nil {
		return nil, fmt.Errorf("candidate %s or its baseline unavailable in this repository: %w", candidate.Commit, err)
	}
	tree, err := runGitTrimmed(root, "rev-parse", "--verify", candidate.Commit+"^{tree}")
	if err != nil || tree != candidate.Tree {
		return nil, fmt.Errorf("delivery verification tree mismatch for %s", candidate.Commit)
	}
	if out, err := runGit(root, "worktree", "add", "--detach", path, candidate.Commit); err != nil {
		return nil, fmt.Errorf("prepare delivery verification checkout: %s: %w", strings.TrimSpace(out), err)
	}
	wt := &LocalWorktree{GitRoot: root, Path: path, WorkDir: filepath.Join(path, rel), BaseCommit: candidate.Commit, Verification: &candidate}
	if err := wt.checkVerification(); err != nil {
		// No provider has run. Never force-remove unexpected checkout edits.
		if out, removeErr := runGit(root, "worktree", "remove", path); removeErr != nil {
			return nil, fmt.Errorf("%w; checkout preserved at %s: %s", err, path, strings.TrimSpace(out))
		}
		return nil, err
	}
	return wt, nil
}

func (w *LocalWorktree) checkVerification() error {
	// A selected subdirectory can be missing or replaced by a symlink in a
	// different revision. Never create it or follow it into another checkout.
	root, err := filepath.EvalSymlinks(w.Path)
	if err != nil {
		return err
	}
	rel, err := filepath.Rel(w.Path, w.WorkDir)
	if err != nil {
		return err
	}
	resolved, err := filepath.EvalSymlinks(w.WorkDir)
	if err != nil || filepath.Join(root, rel) != resolved {
		return errors.New("selected project directory is unavailable in the verification checkout")
	}
	ids, err := runGitTrimmed(w.Path, "rev-parse", "HEAD", "HEAD^{tree}")
	if err != nil {
		return fmt.Errorf("read verification checkout: %w", err)
	}
	values := strings.Fields(ids)
	if len(values) != 2 || values[0] != w.Verification.Commit || values[1] != w.Verification.Tree {
		return errors.New("verification checkout changed commit or file tree")
	}
	status, err := runGitTrimmed(w.Path, "status", "--porcelain", "--untracked-files=normal", "--ignore-submodules=none")
	if err != nil {
		return fmt.Errorf("check verification contents: %w", err)
	}
	if status != "" {
		return errors.New("verification checkout has additional changes")
	}
	return nil
}

// Unlike a producer, a verifier must never turn unexpected edits into an
// implementation branch. Preserve changed worktrees for inspection.
func (w *LocalWorktree) finalizeVerification(logger *slog.Logger) (LocalWorktreeOutcome, error) {
	failure := func(err error) (LocalWorktreeOutcome, error) {
		return LocalWorktreeOutcome{PreservedPath: w.Path}, fmt.Errorf("delivery verification failed: %w; checkout preserved at %s", err, w.Path)
	}
	if w.aborted != nil {
		return failure(w.aborted)
	}
	unlock, err := lockGitRoot(w.GitRoot, logger)
	if err != nil {
		return failure(err)
	}
	defer unlock()
	if err := w.checkVerification(); err != nil {
		return failure(err)
	}
	if out, err := runGit(w.GitRoot, "worktree", "remove", w.Path); err != nil {
		return failure(fmt.Errorf("remove clean verification checkout: %s: %w", strings.TrimSpace(out), err))
	}
	return LocalWorktreeOutcome{}, nil
}
