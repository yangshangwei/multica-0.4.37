//go:build agentintegration && !windows

package handler

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"go/ast"
	"go/format"
	"go/parser"
	"go/token"
	"go/types"
	"log/slog"
	"maps"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/daemon/execenv"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

func TestDeliveryLabGit(t *testing.T) {
	const good = "(limit > 0 && attempts >= limit) || (limit == 0 && attempts >= 3)"
	for _, scenario := range []string{"02", "03", "05", "06", "07", "10"} {
		t.Run(scenario, func(t *testing.T) {
			repo := newDeliveryLabRepo(t, scenario)
			ws, agent, issue := uuid.NewString(), uuid.NewString(), uuid.NewString()
			next := func() *deliveryLabTree {
				return repo.Prepare(t, uuid.NewString(), "implementer", ws, agent, issue, nil)
			}
			check := func(tree *deliveryLabTree, pass, fail int) {
				t.Helper()
				p, f, err := tree.Test()
				if err != nil || p != pass || f != fail {
					t.Fatalf("pass=%d failed=%d err=%v commands=%v", p, f, err, tree.Commands)
				}
			}
			deliver := func(tree *deliveryLabTree, expr string) *protocol.DeliveryVerificationTarget {
				t.Helper()
				if err := tree.Edit(expr); err != nil {
					t.Fatal(err)
				}
				result, err := tree.Finalize()
				if err != nil || !result.Candidate.Valid() || result.Branch == "" {
					t.Fatalf("delivery: %+v %v", result, err)
				}
				return &protocol.DeliveryVerificationTarget{SourceTaskID: uuid.NewString(), ResourceID: uuid.NewString(), Candidate: *result.Candidate}
			}
			verify := func(target *protocol.DeliveryVerificationTarget, role string, pass, fail int) {
				t.Helper()
				tree := repo.Prepare(t, uuid.NewString(), role, ws, uuid.NewString(), issue, target)
				if err := tree.Edit(good); err == nil {
					t.Fatal("verified checkout accepted an edit")
				}
				if source, err := tree.Inspect(); err != nil || !strings.Contains(source, "diff --git") || !strings.Contains(source, "func Stop(") || !strings.Contains(source, target.Candidate.Commit) || !strings.Contains(source, target.Candidate.Tree) {
					t.Fatalf("inspect: %s %v", source, err)
				}
				check(tree, pass, fail)
				if out, err := tree.Finalize(); err != nil || out.Candidate != nil || out.AutoCommitted {
					t.Fatalf("verification: %+v %v", out, err)
				}
			}
			tree := next()
			switch scenario {
			case "02":
				if err := tree.Edit(good); err != nil {
					t.Fatal(err)
				}
				check(tree, 2, 1)
				verify(deliver(tree, good+"\nui=3"), "qa-engineer", 3, 0)
			case "03":
				check(tree, 0, 2)
				verify(deliver(tree, good), "qa-engineer", 2, 0)
			case "05":
				first := deliver(tree, "attempts >= limit")
				verify(first, "qa-engineer", 1, 0)
				verify(first, "code-reviewer", 1, 1)
				verify(deliver(next(), good), "code-reviewer", 2, 0)
			case "06", "10":
				verify(deliver(tree, "attempts > limit"), "qa-engineer", 0, 2)
				if scenario == "10" {
					verify(deliver(next(), "attempts == limit"), "qa-engineer", 0, 2)
				} else {
					verify(deliver(next(), good), "qa-engineer", 2, 0)
				}
			case "07":
				first := deliver(tree, good)
				second := deliver(next(), "(limit == 0 && attempts >= 3) || (limit > 0 && attempts >= limit)")
				if first.Candidate.Commit == second.Candidate.Commit || second.Candidate.BaseCommit != first.Candidate.Commit {
					t.Fatal("same branch did not advance")
				}
				verify(first, "qa-engineer", 2, 0)
				verify(second, "code-reviewer", 2, 0)
			}
		})
	}
}

func TestDeliveryLabGitRejectsUnsafeInputs(t *testing.T) {
	repo := newDeliveryLabRepo(t, "01")
	tree := repo.Prepare(t, uuid.NewString(), "implementer", uuid.NewString(), uuid.NewString(), uuid.NewString(), nil)
	before, err := tree.Inspect()
	if err != nil {
		t.Fatal(err)
	}
	for _, raw := range []string{"f()", "true", "attempts", "limit >= 1; panic(1)", "attempts >= limit // hidden", "attempts >= limit\nui=3", "attempts > 0\npackage main", "attempts > 0 || os.Exit(1)", "attempts >= other", "limit > (attempts > 1)", "limit > 9999999999999999999999", "attempts + 1 > limit"} {
		if err := tree.Edit(raw); err == nil {
			t.Errorf("accepted %q", raw)
		}
	}
	if after, err := tree.Inspect(); err != nil || after != before {
		t.Fatal("invalid edits changed the repo")
	}
	if err := os.WriteFile(filepath.Join(tree.Path, "retry_test.go"), []byte("package retry\n"), 0600); err != nil {
		t.Fatal(err)
	}
	if _, _, err := tree.Test(); err == nil {
		t.Fatal("tampered tests were executed")
	}
}

// The fixture has no remote. Only fixed commands can run, and only on bytes
// that were constructed here, including on continued and detached checkouts.
type deliveryLabRepo struct {
	Path           string
	scenario, base string
	versions       map[string]map[string]string
}

type deliveryLabTree struct {
	Path       string
	TestOutput string
	Commands   []string
	ctx        context.Context
	repo       *deliveryLabRepo
	wt         *execenv.LocalWorktree
	role       string
	files      map[string]string
}

const labGoTest = `package retry

import "testing"

func TestExplicit(t *testing.T) {
 limits := []int{1000,2147483640}
 for i:=1;i<=128;i++ { limits=append(limits,i) }
 for _,limit := range limits {
  for _,attempts := range []int{0,limit-1,limit,limit+1,limit+5} {
   if Stop(attempts,limit)!=(attempts>=limit) { t.Fatalf("attempts=%d limit=%d",attempts,limit) }
  }
 }
}
func TestDefault(t *testing.T) {
 for attempts:=0;attempts<=6;attempts++ {
  if Stop(attempts,0)!=(attempts>=3) { t.Fatalf("attempts=%d limit=0",attempts) }
 }
}
`

const labJSTest = `import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultRetries } from './retry.mjs';

test('default retry count', () => assert.equal(defaultRetries, 3));
`

func labGoSource(expr string) string {
	return "package retry\n\nfunc Stop(attempts, limit int) bool {\n\treturn " + expr + "\n}\n"
}

func newDeliveryLabRepo(t *testing.T, scenario string) *deliveryLabRepo {
	t.Helper()
	// Do not let a parent Git hook redirect the fixture's commit or index.
	for _, name := range []string{"GIT_DIR", "GIT_COMMON_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_OBJECT_DIRECTORY", "GIT_ALTERNATE_OBJECT_DIRECTORIES", "GIT_CONFIG_PARAMETERS", "GIT_EXEC_PATH"} {
		if os.Getenv(name) != "" {
			t.Fatalf("delivery lab requires an unset %s", name)
		}
	}
	t.Setenv("GIT_CONFIG_GLOBAL", os.DevNull)
	t.Setenv("GIT_CONFIG_NOSYSTEM", "1")
	t.Setenv("GIT_CONFIG_COUNT", "0")
	dir, err := filepath.EvalSymlinks(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	files := map[string]string{"retry.go": labGoSource("false"), "retry_test.go": labGoTest}
	if scenario == "03" {
		files["retry.go"] = labGoSource("attempts > limit")
	}
	if scenario == "02" {
		files["retry.mjs"] = "export const defaultRetries = 1;\n"
		files["retry.test.mjs"] = labJSTest
	}
	for name, content := range files {
		if err := os.WriteFile(filepath.Join(dir, name), []byte(content), 0600); err != nil {
			t.Fatal(err)
		}
	}
	git := func(args ...string) string {
		t.Helper()
		cmd := exec.CommandContext(t.Context(), "git", args...)
		cmd.Dir = dir
		out, err := cmd.CombinedOutput()
		if err != nil {
			t.Fatalf("git %v: %s: %v", args, out, err)
		}
		return strings.TrimSpace(string(out))
	}
	git("init", "--template=", "-b", "main")
	git("config", "user.name", "Delivery Lab")
	git("config", "user.email", "delivery@example.invalid")
	git("add", "--", ".")
	git("commit", "-m", "Provide a synthetic retry baseline")
	base := git("rev-parse", "HEAD")
	return &deliveryLabRepo{Path: dir, scenario: scenario, base: base, versions: map[string]map[string]string{base: files}}
}

func (repo *deliveryLabRepo) Prepare(t *testing.T, taskID, role, wsID, agentID, issueID string, target *protocol.DeliveryVerificationTarget) *deliveryLabTree {
	t.Helper()
	params := execenv.LocalWorktreeParams{LocalPath: repo.Path, EnvRoot: t.TempDir(), TaskID: taskID, AgentName: role,
		WorkspaceID: wsID, AgentID: agentID, ConversationID: issueID, ConversationKey: "retry-" + repo.scenario}
	switch role {
	case "implementer":
		if target != nil {
			t.Fatal("implementation cannot use a verification checkout")
		}
	case "qa-engineer", "code-reviewer":
		if !target.Valid() {
			t.Fatal("verification requires a pinned target")
		}
		params.Verification = &target.Candidate
	default:
		t.Fatalf("unexpected delivery role %q", role)
	}
	wt, err := execenv.PrepareLocalWorktree(params, slog.Default())
	if err != nil {
		t.Fatal(err)
	}
	// A fresh producer always gets its own baseline commit, even on a clean
	// repo. Its contents must still match the trusted bootstrap tree.
	base := wt.BaseCommit
	if target == nil && !wt.Continued {
		base = repo.base
	}
	files, ok := repo.versions[base]
	if !ok {
		t.Fatal("unexpected revision outside synthetic history")
	}
	tree := &deliveryLabTree{Path: wt.Path, ctx: t.Context(), role: role, repo: repo, wt: wt, files: maps.Clone(files)}
	if err := tree.validate(); err != nil {
		t.Fatal(err)
	}
	return tree
}

func (tree *deliveryLabTree) validate() error {
	entries, err := os.ReadDir(tree.Path)
	if err != nil {
		return err
	}
	if len(entries) != len(tree.files)+1 {
		return errors.New("unexpected worktree entries")
	}
	for _, entry := range entries {
		name := entry.Name()
		if name == ".git" {
			continue
		}
		expected, ok := tree.files[name]
		if !ok || !entry.Type().IsRegular() {
			return errors.New("unexpected worktree file")
		}
		data, err := os.ReadFile(filepath.Join(tree.Path, name))
		if err != nil || string(data) != expected {
			return fmt.Errorf("unexpected contents of %s", name)
		}
	}
	return nil
}

// Return only a small typed grammar. Comments, calls, selectors, declarations,
// constant overflow and multi-statement input never reach a source file.
func labExpressionType(expr ast.Expr) types.BasicKind {
	switch e := expr.(type) {
	case *ast.ParenExpr:
		return labExpressionType(e.X)
	case *ast.Ident:
		if e.Name == "attempts" || e.Name == "limit" {
			return types.Int
		}
	case *ast.BasicLit:
		if n, err := strconv.ParseUint(e.Value, 10, 31); e.Kind == token.INT && err == nil && strconv.FormatUint(n, 10) == e.Value {
			return types.Int
		}
	case *ast.UnaryExpr:
		if e.Op == token.NOT && labExpressionType(e.X) == types.Bool {
			return types.Bool
		}
	case *ast.BinaryExpr:
		x, y := labExpressionType(e.X), labExpressionType(e.Y)
		switch e.Op {
		case token.LAND, token.LOR:
			if x == types.Bool && y == types.Bool {
				return types.Bool
			}
		case token.LSS, token.GTR, token.LEQ, token.GEQ, token.EQL, token.NEQ:
			if x == types.Int && y == types.Int {
				return types.Bool
			}
		}
	}
	return types.Invalid
}

func (tree *deliveryLabTree) Edit(expression string) error {
	if tree.role != "implementer" || tree.wt.Verification != nil {
		return errors.New("verification checkout is read-only")
	}
	source, ui, hasUI := strings.Cut(strings.TrimSpace(expression), "\n")
	if len(source) > 512 || strings.ContainsAny(source, "/\r") || (hasUI && (tree.repo.scenario != "02" || ui != "ui=3")) {
		return errors.New("invalid expression or UI override")
	}
	set := token.NewFileSet()
	expr, err := parser.ParseExprFrom(set, "", source, 0)
	if err != nil || labExpressionType(expr) != types.Bool {
		return errors.New("expected a boolean expression using attempts and limit")
	}
	var safe bytes.Buffer
	if err = format.Node(&safe, set, expr); err != nil {
		return err
	}
	if err = tree.validate(); err != nil {
		return err
	}
	tree.files["retry.go"] = labGoSource(safe.String())
	if hasUI {
		tree.files["retry.mjs"] = "export const defaultRetries = 3;\n"
	}
	for _, name := range []string{"retry.go", "retry.mjs"} {
		if name == "retry.mjs" && !hasUI {
			continue
		}
		if err := os.WriteFile(filepath.Join(tree.Path, name), []byte(tree.files[name]), 0600); err != nil {
			return err
		}
	}
	return nil
}

func (tree *deliveryLabTree) run(name string, args ...string) (string, int, error) {
	ctx, cancel := context.WithTimeout(tree.ctx, 60*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, name, args...)
	cmd.Dir = tree.Path
	cmd.Env = []string{"PATH=" + os.Getenv("PATH"), "HOME=" + os.Getenv("HOME"), "TMPDIR=" + os.TempDir(), "GOENV=off", "GOWORK=off", "GOTOOLCHAIN=local", "GOPROXY=off", "GIT_CONFIG_GLOBAL=" + os.DevNull, "GIT_CONFIG_NOSYSTEM=1"}
	data, err := cmd.CombinedOutput()
	if cmd.ProcessState == nil {
		return "", -1, fmt.Errorf("could not launch %s: %w", name, err)
	}
	code := cmd.ProcessState.ExitCode()
	for i, arg := range args {
		if i > 0 && args[i-1] == "-run" {
			args[i] = "'" + arg + "'"
		}
	}
	tree.Commands = append(tree.Commands, fmt.Sprintf("%s %s exit=%d", name, strings.Join(args, " "), code))
	if err != nil && (code != 1 || ctx.Err() != nil) {
		return "", code, fmt.Errorf("%s: %w", name, err)
	}
	return string(data), code, nil
}

func (tree *deliveryLabTree) Inspect() (string, error) {
	if err := tree.validate(); err != nil {
		return "", err
	}
	ids, code, err := tree.run("git", "rev-parse", "HEAD", "HEAD^{tree}")
	if err != nil || code != 0 {
		return "", fmt.Errorf("git rev-parse exit=%d: %v", code, err)
	}
	head, hash, ok := strings.Cut(strings.TrimSpace(ids), "\n")
	if !ok || head != tree.wt.BaseCommit || (tree.wt.Verification != nil && hash != tree.wt.Verification.Tree) {
		return "", errors.New("unexpected worktree identity")
	}
	args := []string{"diff", "--no-ext-diff", "--no-textconv", tree.repo.base, "--", "retry.go"}
	source := "retry.go\n" + tree.files["retry.go"] + "\nretry_test.go\n" + tree.files["retry_test.go"]
	if tree.repo.scenario == "02" {
		args = append(args, "retry.mjs")
		source += "retry.mjs\n" + tree.files["retry.mjs"] + "\nretry.test.mjs\n" + tree.files["retry.test.mjs"]
	}
	diff, code, err := tree.run("git", args...)
	if err != nil || code != 0 {
		return "", fmt.Errorf("git diff exit=%d: %v", code, err)
	}
	return "HEAD=" + head + "\nHEAD tree=" + hash + "\n" + source + "\n" + diff, nil
}

func (tree *deliveryLabTree) Test() (passed, failed int, err error) {
	if err = tree.validate(); err != nil {
		return
	}
	total := 2
	args := []string{"test", "-count=1", "-v"}
	if tree.repo.scenario == "05" && tree.role != "code-reviewer" {
		args = append(args, "-run", "^TestExplicit$")
		total = 1
	}
	out, code, err := tree.run("go", append(args, "retry.go", "retry_test.go")...)
	tree.TestOutput = out
	if err != nil {
		return 0, 0, err
	}
	passed, failed = strings.Count(out, "--- PASS: Test"), strings.Count(out, "--- FAIL: Test")
	if passed+failed != total || (code == 0) != (failed == 0) {
		return 0, 0, fmt.Errorf("Go test infrastructure: %s", out)
	}
	if tree.repo.scenario == "02" {
		out, code, err = tree.run("node", "--test", "--test-reporter=tap", "retry.test.mjs")
		tree.TestOutput += out
		if err != nil {
			return 0, 0, err
		}
		switch {
		case code == 0 && strings.Contains(out, "\nok 1 - default retry count"):
			passed++
		case code == 1 && strings.Contains(out, "not ok 1 - default retry count") && strings.Contains(out, "ERR_ASSERTION"):
			failed++
		default:
			return 0, 0, fmt.Errorf("Node test infrastructure: %s", out)
		}
	}
	return passed, failed, nil
}

func (tree *deliveryLabTree) Finalize() (execenv.LocalWorktreeOutcome, error) {
	if err := tree.validate(); err != nil {
		tree.wt.AbortWithReason(err)
	}
	out, err := tree.wt.Finalize(slog.Default())
	if err == nil && out.Candidate != nil {
		tree.repo.versions[out.Candidate.Commit] = maps.Clone(tree.files)
	}
	return out, err
}
