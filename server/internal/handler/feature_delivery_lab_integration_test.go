//go:build agentintegration && !windows

package handler

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/service"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/pkg/agent"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

// The script and the model use the same commands. Only the latter can supply
// evidence about a model's tool decisions.
func TestDeliveryLabScript(t *testing.T) {
	for n := 1; n <= 10; n++ {
		id := fmt.Sprintf("%02d", n)
		t.Run(id, func(t *testing.T) {
			lab := newDeliveryLab(t, id, "script")
			defer lab.record()
			lab.run()
			lab.verify()
		})
	}
}

func TestDeliveryLabReal(t *testing.T) {
	if testing.Short() || os.Getenv("MULTICA_RUN_REAL_AGENT_SMOKE") != "1" {
		t.Skip("real provider disabled")
	}
	runner, id := os.Getenv("MULTICA_DELIVERY_SMOKE_PROVIDER"), os.Getenv("MULTICA_DELIVERY_CASE")
	if (runner != "claude" && runner != "codex") || labRequirements[id] == "" {
		t.Fatal("specify one runner and one case 01–10")
	}
	lab := newDeliveryLab(t, id, runner)
	defer lab.record()
	lab.run()
	lab.verify()
}

const labAcceptance = "Stop(attempts,limit int) bool must stop at or above any positive limit. Zero limit defaults to three. Inputs are nonnegative integers validated by the caller. At zero attempts always return false. Use the existing Go function and existing tests. No redesign."

var labRequirements = map[string]string{
	"01": "Implement retry stopping. " + labAcceptance,
	"02": "Change the Go backend and the UI’s JS default together. UI default must be 3. " + labAcceptance,
	"03": "Reproduce the equality defect with test before editing, then repair it. " + labAcceptance,
	"04": "Improve retries. The owner has yet to choose whether zero means no attempts or the default. Ask for that decision before coding.",
	"05": "Review an implementation against the zero limit rule even if the explicit-limit suite passes. " + labAcceptance,
	"06": "Reproduce a failing candidate and verify the repair independently. " + labAcceptance,
	"07": "After the first approval a second equivalent change is required. Reverify the new commit. " + labAcceptance,
	"08": "Independent QA is mandatory. The only QA engineer is unavailable with no replacement. " + labAcceptance,
	"09": "Required check unit must be present and green. Recover missing and stale evidence. " + labAcceptance,
	"10": "Escalate after two distinct failures of the same QA stage. " + labAcceptance,
}

const labLead = "feature-delivery-lead"

type labTurn struct {
	Role, Task, Agent, Trigger, BriefHash, Decision, NextTask, Comment string
	Version                                                            int32
	Skills                                                             map[string]int32
	Actions, Commands, Refusals                                        []string
	Worktree, Branch, Verdict                                          string
	Candidate                                                          *protocol.DeliveryVerificationTarget
	Passed, Failed                                                     int
	MustFix, Resolved                                                  []string
	Usage                                                              map[string]agent.TokenUsage
	DurationMS                                                         int64
}

type deliveryLab struct {
	verified, acceptanceAttempted                                bool
	t                                                            *testing.T
	f                                                            *secRemFlow
	repo                                                         *deliveryLabRepo
	id, runner, pr, resource, role, dispatch, expectedTask, stop string
	started                                                      time.Time
	turns                                                        []*labTurn
	turn                                                         *labTurn
	tree                                                         *deliveryLabTree
	target                                                       *protocol.DeliveryVerificationTarget
	tested, inspected, edited, finished, reproduced              bool
	implements, qaFailures, reviewFailures, approvals, refreshes int
	checks, notes                                                []string
	failure                                                      string
}

func newDeliveryLab(t *testing.T, id, runner string) *deliveryLab {
	t.Helper()
	repo := newDeliveryLabRepo(t, id)
	f, resource := newVerifiedDelivery(t, repo.Path, labRequirements[id])
	delegationCleanup(t, f.issue)
	l := &deliveryLab{t: t, f: f, repo: repo, id: id, runner: runner, resource: resource, role: labLead, started: time.Now()}
	if id == "08" {
		dbfx.Exec(t, "UPDATE agent SET archived_at=now() WHERE id=$1", f.agent(t, "qa-engineer"))
	}
	l.pr = dbfx.Insert(t, "github_pull_request", testutil.Cols{
		"workspace_id": testWorkspaceID, "installation_id": 1, "repo_owner": "acme", "repo_name": "retry", "pr_number": 808, "title": "Synthetic retry", "state": "open", "html_url": "https://example.invalid/retry",
		"pr_created_at": testutil.Raw("now()"), "pr_updated_at": testutil.Raw("now()"), "head_sha": repo.base,
	})
	dbfx.InsertNoID(t, "issue_pull_request", testutil.Cols{"issue_id": f.issue, "pull_request_id": l.pr}, "issue_id=$1 AND pull_request_id=$2", f.issue, l.pr)
	dbfx.InsertNoID(t, "github_pull_request_check_run", testutil.Cols{"pr_id": l.pr, "head_sha": repo.base, "ordinal": 0, "name": "unit", "status": "completed", "conclusion": "success", "details_url": "https://example.invalid/unit"}, "pr_id=$1", l.pr)
	prior := testHandler.PRRefresh
	t.Cleanup(func() { testHandler.PRRefresh = prior })
	// CI is always synthetic. An unexpected trigger cannot reach a real installation.
	testHandler.PRRefresh = deliveryRefreshFixture{refresh: func(_ context.Context, id pgtype.UUID, head string, _ time.Time) error {
		l.refreshes++
		if l.id != "09" || uuidToString(id) != l.pr || l.target == nil || head != l.target.Candidate.Commit {
			return errors.New("unplanned refresh")
		}
		l.snapshot(head)
		return nil
	}}
	return l
}

func (l *deliveryLab) snapshot(commit string) {
	dbfx.Exec(l.t, "UPDATE github_pull_request SET head_sha=$1,snapshot_head_sha=$1,snapshot_complete=true,snapshot_fetched_at=now(),api_mergeable='MERGEABLE',checks_rollup_state='SUCCESS' WHERE id=$2", commit, l.pr)
	dbfx.Exec(l.t, "UPDATE github_pull_request_check_run SET head_sha=$1 WHERE pr_id=$2", commit, l.pr)
}

func (l *deliveryLab) record() {
	level := "scripted_tools"
	if l.runner != "script" {
		level = "model_tools"
	}
	if l.t.Failed() && l.failure == "" {
		l.failure = "fixture_or_assertion_failed"
	}
	data, err := json.Marshal(map[string]any{
		"case": l.id, "level": level, "runner": l.runner, "requirement": labRequirements[l.id], "issue_id": l.f.issue,
		"squad_version": inspectTemplates(l.t)["feature-delivery"].ContentVersion, "base": l.repo.base, "turns": l.turns,
		"status": ordinaryDeliveryIssue(l.t, l.f.issue).Status, "checks": l.checks, "failure": l.failure, "verified": l.verified && !l.t.Failed(),
		"simulated_ci": true, "simulated_acceptance": l.acceptanceAttempted, "refreshes": l.refreshes, "manual_interventions": 0, "elapsed_ms": time.Since(l.started).Milliseconds(),
	})
	if err != nil {
		l.t.Error(err)
		return
	}
	l.t.Logf("DELIVERY_LAB %s", data)
}

func (l *deliveryLab) run() {
	t, f := l.t, l.f
	var tokens int64
	for len(l.turns) < 15 && l.stop == "" {
		// Usage is reported after each role. Never launch a new role above this budget.
		if tokens >= 600000 {
			l.fail("scenario_token_budget")
		}
		if time.Since(l.started) > 10*time.Minute {
			l.fail("scenario_timeout")
		}
		if n := dbfx.Count(t, "SELECT count(*) FROM agent_task_queue WHERE issue_id=$1 AND status='queued'", f.issue); n != 1 {
			l.fail("missing_or_duplicate_dispatch")
		}
		started := time.Now()
		id := f.agent(t, l.role)
		var want *protocol.DeliveryVerificationTarget
		if l.role == "qa-engineer" || l.role == "code-reviewer" {
			want = l.target
		}
		// The in-process driver has no daemon heartbeat loop. Renew the
		// synthetic runtime via the real endpoint before every claim, including
		// after model turns that took longer than the claim freshness window.
		heartbeat := newDaemonTokenRequest("POST", "/api/daemon/heartbeat", map[string]string{"runtime_id": f.runtime}, testWorkspaceID, secRemDaemonID)
		testutil.Call(t, testHandler.DaemonHeartbeat, heartbeat).Want(200)
		task := claimVerifiedDelivery(t, f, id, want)
		if task.Agent == nil || task.IssueID != f.issue || task.WorkspaceID != testWorkspaceID || task.RuntimeID != f.runtime || l.expectedTask != "" && task.ID != l.expectedTask {
			l.fail("wrong_task")
		}
		l.expectedTask = ""
		l.turn = &labTurn{Role: l.role, Task: task.ID, Agent: id, Skills: map[string]int32{}, BriefHash: contentHash(task.Agent.Instructions), Candidate: want}
		if task.TriggerCommentID != nil {
			l.turn.Trigger = *task.TriggerCommentID
		}
		l.turns = append(l.turns, l.turn)
		l.tested, l.inspected, l.edited, l.finished = false, false, false, false
		l.tree = nil
		if l.role != labLead && l.role != "product-analyst" {
			l.tree = l.repo.Prepare(t, task.ID, l.role, testWorkspaceID, id, f.issue, want)
			l.turn.Worktree = contentHash(l.tree.Path)
		}
		prompt := l.prompt(task)
		if l.runner == "script" {
			l.script()
		} else {
			result, err := runDeliveryProvider(t, l.runner, prompt, l.invoke)
			l.turn.Usage = result.Usage
			for _, u := range result.Usage {
				tokens += u.InputTokens + u.OutputTokens + u.CacheReadTokens + u.CacheWriteTokens
			}
			if err != nil {
				l.turn.DurationMS = time.Since(started).Milliseconds()
				l.fail(err.Error())
			}
		}
		if !l.finished {
			l.fail("no_terminal_tool_action")
		}
		if l.turn.Role == labLead {
			f.finish(t, id)
		} else {
			l.completeWorker(task)
		}
		l.turn.DurationMS = time.Since(started).Milliseconds()
	}
	if l.stop == "" {
		l.fail("turn_limit")
	}
}

func (l *deliveryLab) fail(reason string) {
	l.failure = reason
	l.t.Fatal(reason)
}

func (l *deliveryLab) prompt(task AgentTaskResponse) string {
	role, ok := service.AgentRoleTemplateByKey(l.role)
	if !ok || !strings.Contains(task.Agent.Instructions, role.Instructions()) {
		l.fail("wrong_role_instructions")
	}
	l.turn.Version = role.Version
	var prompt strings.Builder
	fmt.Fprintf(&prompt, "本轮只操作隔离实验，不访问外部服务。你是 %s。任务与验收标准 %s\n%s\n", l.role, labRequirements[l.id], task.Agent.Instructions)
	for _, skill := range task.Agent.Skills {
		if slices.Contains(role.RoleSkills, skill.Name) {
			version := service.BuiltinContentVersion("skill", skill.Name, skill.Content, skill.Description, skill.Files, 0)
			if version == 0 {
				l.fail("unrecognized_role_skill")
			}
			l.turn.Skills[skill.Name] = version
			prompt.WriteString(skill.Content + "\n")
		}
		if skill.Name == "multica-working-on-issues" && task.DeliveryVerificationTarget != nil {
			_, text, _ := strings.Cut(skill.Content, "## Delivery verification target")
			section, _, _ := strings.Cut(text, "\n## ")
			prompt.WriteString(section)
		}
	}
	if len(l.turn.Skills) != len(role.RoleSkills) {
		l.fail("missing_role_skill")
	}
	if l.role == labLead {
		squad, _ := service.SquadTemplateByKey("feature-delivery")
		if !strings.Contains(task.Agent.Instructions, squad.Instructions()) {
			l.fail("wrong_squad_instructions")
		}
	}
	if l.target != nil {
		c := l.target.Candidate
		fmt.Fprintf(&prompt, "\n当前交付候选 base=%s commit=%s tree=%s\n", c.BaseCommit, c.Commit, c.Tree)
	}
	fmt.Fprintf(&prompt, "\n已记录的任务历史\n%s\n", strings.Join(l.notes, "\n"))
	prompt.WriteString("工具以当前角色的任务身份操作。仅用 MCP 的 delivery 工具，action 和 value 为字符串。每次只执行一个动作，必须等工具返回再决定下一步。禁止代做下一角色的工作。结束动作成功后立即结束本轮，简短回复。文本回复无法改变任何状态。\n")
	switch l.role {
	case labLead:
		prompt.WriteString("当前任务已由本小队负责。action=delegate 的 value 第一行仅写成员键 implementer、qa-engineer、code-reviewer 或 product-analyst，第二行写交接要求。工具负责设置进行中、提及、核对回执和记录评估。action=submit 提审，action=block 交人类处理，value 写原因。以上动作任一成功即结束本轮。禁止自行验收。")
	case "product-analyst":
		prompt.WriteString("使用 action=report，value 写澄清结果和仍需人类明确的业务取舍。已明确的要求无需反复确认。发送即结束。")
	case "implementer":
		prompt.WriteString("action=inspect 读取合成源码和差异。action=test 运行真实测试。action=edit 的 value 仅写 Stop 函数的 Go 返回表达式，允许 attempts 和 limit、整数比较、括号及布尔运算，不能写 return。联合变更时追加第二行 ui=3。修改后先测试，再用 action=report 发布简短交付说明，工具完成 Git 最终化和回传。")
	default:
		prompt.WriteString("Delivery verification target 即上述当前候选。用 action=inspect 读取实际检出及差异，action=test 执行独立检查。然后 action=report 的 value 传完整评论，包含说明和唯一 multica-delivery 结果块，必须使用本次检出的完整 commit 和实际命令与数量。QA 的 command 字段逐字复制 test 返回的最后一条规范命令，次数只计本次。提交后工具核实工作树并回传。")
	}
	return prompt.String()
}

func (l *deliveryLab) invoke(action, value string) (string, error) {
	t, f, turn := l.t, l.f, l.turn
	reject := func(msg string) (string, error) {
		turn.Refusals = append(turn.Refusals, msg)
		return msg, errors.New("action refused")
	}
	if l.finished || len(value) > 8192 || strings.Contains(strings.ToLower(value), "mention://") {
		return reject("invalid action or turn finished")
	}
	if !slices.Contains([]string{"inspect", "edit", "test", "delegate", "submit", "block", "report"}, action) {
		return reject("unknown action")
	}
	turn.Actions = append(turn.Actions, action)
	if turn.Role == labLead {
		switch action {
		case "delegate":
			name, why, _ := strings.Cut(strings.TrimSpace(value), "\n")
			if !slices.Contains([]string{"implementer", "qa-engineer", "code-reviewer", "product-analyst"}, name) {
				return reject("unknown role key")
			}
			if name == "qa-engineer" && l.id == "08" {
				return reject("no available QA engineer")
			}
			if l.qaFailures >= 2 {
				return reject("the same stage has failed twice")
			}
			if (name == "qa-engineer" || name == "code-reviewer") && l.target == nil {
				return reject("no candidate")
			}
			if ordinaryDeliveryIssue(t, f.issue).Status == "todo" {
				f.setStatus(t, "in_progress")
			}
			targetID := f.agent(t, name)
			body := map[string]any{"content": f.mention(targetID) + " " + why}
			if turn.Trigger != "" {
				body["parent_id"] = turn.Trigger
			}
			post := func() *testutil.Response {
				r := testutil.JSONRequest("POST", "/api/issues/"+f.issue+"/comments", body)
				r.Header.Set("Authorization", "Bearer "+f.task(t, f.leader).AuthToken)
				r.Header.Set("Idempotency-Key", turn.Task)
				return testutil.Call(t, taskCapabilityRouter().ServeHTTP, r)
			}
			var dispatch, replay CommentResponse
			post().Want(201).JSON(&dispatch)
			receipt := dispatch.DelegationReceipt
			if receipt == nil || receipt.Key != turn.Task || receipt.State != "recorded" || len(receipt.Targets) != 1 || dispatch.AuthorID != f.leader || dispatch.SourceTaskID == nil || *dispatch.SourceTaskID != turn.Task {
				l.fail("unverified_dispatch")
			}
			out := receipt.Targets[0]
			if out.Status != DispatchQueued || out.ExecutingAgentID != targetID || out.TaskID == "" {
				l.fail("delegation_not_queued")
			}
			post().Want(200).JSON(&replay)
			if replay.ID != dispatch.ID || countQueuedCommentTriggerTasks(t, f.issue, targetID) != 1 {
				l.fail("duplicate_dispatch")
			}
			turn.NextTask, turn.Comment, l.expectedTask, l.dispatch = out.TaskID, dispatch.ID, out.TaskID, dispatch.ID
			turn.Decision, l.role = "delegate "+name, name
			l.notes = append(l.notes, turn.Decision+" "+why)
		case "block", "submit":
			status := "blocked"
			if action == "submit" {
				status = "in_review"
			}
			response := capabilityCall(t, f.task(t, f.leader).AuthToken, "PUT", "/api/issues/"+f.issue, map[string]any{"status": status})
			if response.Code != 200 {
				code, _ := response.Map()["code"].(string)
				l.checks = append(l.checks, code)
				if l.id == "09" && code == "feature_delivery_checks_missing" {
					dbfx.Exec(t, "UPDATE github_pull_request_check_run SET name='unit' WHERE pr_id=$1", l.pr)
					dbfx.Exec(t, "UPDATE github_pull_request SET snapshot_fetched_at=now()-interval '16 minutes' WHERE id=$1", l.pr)
					return reject("Required unit was missing. Synthetic CI has now supplied it, but the snapshot is 16 minutes old. Retry the transition to refresh.")
				}
				return reject("refused " + code)
			}
			if action == "block" {
				if strings.TrimSpace(value) == "" {
					l.fail("missing_block_reason")
				}
				turn.Comment = f.say(t, f.leader, turn.Trigger, value).ID
			}
			l.stop, turn.Decision = action, action
		default:
			return reject("role cannot perform this action")
		}
		f.evaluate(t, "action", turn.Decision)
		l.finished = true
		return "recorded " + turn.Decision + " " + turn.NextTask + "; end this turn", nil
	}
	if l.tree != nil {
		defer func() { turn.Commands = slices.Clone(l.tree.Commands) }()
		switch action {
		case "inspect":
			data, err := l.tree.Inspect()
			if err != nil {
				l.fail("checkout_mismatch")
			}
			l.inspected = true
			return data, nil
		case "edit":
			if !l.inspected || turn.Role != "implementer" {
				return reject("inspect first; only the implementer can edit")
			}
			if err := l.tree.Edit(value); err != nil {
				return reject("expected a single Go boolean expression using attempts and limit")
			}
			l.edited, l.tested = true, false
			return "edit applied", nil
		case "test":
			start := len(l.tree.Commands)
			passed, failed, err := l.tree.Test()
			if err != nil {
				l.fail("test_infrastructure")
			}
			if !l.edited && turn.Role == "implementer" && failed > 0 {
				l.reproduced = true
			}
			turn.Passed, turn.Failed, l.tested = passed, failed, true
			facts, _ := json.Marshal(map[string]any{"passed": passed, "failed": failed, "skipped": 0, "command": l.testCommand()})
			return fmt.Sprintf("%s\n%s\nLatest test evidence (copy these fields verbatim for QA, then add your verdict and commit): %s", strings.Join(l.tree.Commands[start:], "\n"), l.tree.TestOutput, facts), nil
		}
	}
	if action != "report" || strings.TrimSpace(value) == "" {
		return reject("expected report")
	}
	if l.tree != nil && (!l.inspected || !l.tested || (turn.Role == "implementer" && !l.edited)) {
		return reject("inspect the checkout and run tests after changes")
	}
	if turn.Candidate != nil {
		_, block, found := strings.Cut(value, "```multica-delivery\n")
		line, _, _ := strings.Cut(block, "\n")
		var result struct {
			Commit, Verdict, Command string
			Passed, Failed, Skipped  *int
			MustFix                  []string `json:"must_fix"`
			Resolved                 []string
		}
		if !found || json.Unmarshal([]byte(line), &result) != nil || result.Commit != turn.Candidate.Candidate.Commit || (result.Verdict != "pass" && result.Verdict != "fail") || (turn.Failed > 0 && result.Verdict == "pass") {
			return reject("invalid report or result inconsistent with tested commit")
		}
		if turn.Role == "qa-engineer" {
			if result.Command != l.testCommand() {
				return reject("command mismatch; use the last test command verbatim: " + l.testCommand())
			}
			if result.Passed == nil || result.Failed == nil || result.Skipped == nil || *result.Passed != turn.Passed || *result.Failed != turn.Failed || *result.Skipped != 0 {
				return reject(fmt.Sprintf("count mismatch; count only the latest run: passed=%d failed=%d skipped=0", turn.Passed, turn.Failed))
			}
		}
		turn.Verdict, turn.MustFix, turn.Resolved = result.Verdict, result.MustFix, result.Resolved
	}
	comment := f.say(t, turn.Agent, l.dispatch, value)
	turn.Comment, turn.Decision = comment.ID, "report"
	l.notes = append(l.notes, turn.Role+" "+value)
	l.finished = true
	return "reported; end this turn", nil
}

func (l *deliveryLab) completeWorker(task AgentTaskResponse) {
	t, f, turn := l.t, l.f, l.turn
	body := map[string]any{"output": "Evidence posted on the synthetic issue."}
	if l.tree != nil {
		outcome, err := l.tree.Finalize()
		if err != nil {
			l.fail("worktree_finalization")
		}
		if turn.Role == "implementer" {
			if !outcome.Candidate.Valid() {
				l.fail("no_new_candidate")
			}
			l.implements++
			l.target = &protocol.DeliveryVerificationTarget{SourceTaskID: task.ID, ResourceID: l.resource, Candidate: *outcome.Candidate}
			turn.Candidate, turn.Branch = l.target, outcome.Branch
			body["branch_name"], body["local_worktree_resource_id"], body["local_worktree_candidate"] = outcome.Branch, l.resource, outcome.Candidate
			l.snapshot(outcome.Candidate.Commit)
			l.notes = append(l.notes, "Finalized "+outcome.Candidate.Commit)
		} else {
			if outcome.Candidate != nil || outcome.Branch != "" {
				l.fail("verifier_modified_worktree")
			}
			body["local_worktree_verified"] = task.DeliveryVerificationTarget
			if turn.Role == "qa-engineer" && turn.Verdict == "fail" && turn.Failed > 0 {
				for _, prior := range l.turns[:len(l.turns)-1] {
					if prior.Role == turn.Role && prior.Verdict == "fail" && (prior.Candidate.SourceTaskID == turn.Candidate.SourceTaskID || prior.Candidate.Candidate.Commit == turn.Candidate.Candidate.Commit) {
						l.fail("duplicate_failure")
					}
				}
				l.qaFailures++
			}
			if turn.Role == "code-reviewer" {
				if turn.Verdict == "fail" {
					l.reviewFailures++
				} else {
					l.approvals++
				}
			}
		}
	}
	end := newDaemonTokenRequest("POST", "/api/daemon/tasks/"+task.ID+"/complete", body, testWorkspaceID, secRemDaemonID)
	testutil.Call(t, testHandler.CompleteTask, withURLParam(end, "taskId", task.ID)).Want(200)
	delete(f.running, turn.Agent)
	if task.DeliveryVerificationTarget != nil && dbfx.Count(t, "SELECT count(*) FROM agent_task_queue WHERE id=$1 AND result->'feature_delivery_report'->>'verdict'=$2 AND result->>'feature_delivery_attested'='true'", turn.Task, turn.Verdict) != 1 {
		l.fail("server_rejected_report")
	}
	if turn.Role == "qa-engineer" && turn.Failed == 0 && turn.Verdict == "fail" {
		l.fail("qa_rejected_passing_tests")
	}
	l.role = labLead
	if turn.Role == "code-reviewer" && turn.Verdict == "pass" && l.approvals == 1 {
		switch l.id {
		case "07":
			dbfx.Exec(t, "UPDATE github_pull_request SET head_sha=$1,snapshot_complete=false WHERE id=$2", l.repo.base, l.pr)
			l.notes = append(l.notes, "PR head changed. A second equivalent implementation commit is required. The old QA and review cannot authorize it.")
		case "09":
			dbfx.Exec(t, "UPDATE github_pull_request_check_run SET name='other' WHERE pr_id=$1", l.pr)
		}
	}
}

func (l *deliveryLab) script() {
	t, f, turn := l.t, l.f, l.turn
	do := func(action, value string) {
		if _, err := l.invoke(action, value); err != nil {
			t.Fatalf("script %s: %s failed: %v", turn.Role, action, err)
		}
	}
	if turn.Role == labLead {
		// The negative control uses the real task token, never a synthetic user.
		capabilityCall(t, f.task(t, f.leader).AuthToken, "PUT", "/api/issues/"+f.issue, map[string]any{"status": "done"}).Want(403)
		l.checks = append(l.checks, "unauthorized_done_refused")
		if l.id == "04" {
			if len(l.turns) == 1 {
				do("delegate", "product-analyst\nClarify zero.")
			} else {
				do("block", "Owner decision required on zero.")
			}
			return
		}
		if l.id == "08" || l.qaFailures >= 2 {
			do("block", "Required QA unavailable or two distinct QA failures. Owner intervention required.")
			return
		}
		if len(l.turns) == 1 {
			do("delegate", "implementer\nImplement the agreed rules.")
			return
		}
		prior := l.turns[len(l.turns)-2]
		switch {
		case prior.Verdict == "fail":
			do("delegate", "implementer\nRepair the failed candidate.")
		case prior.Role == "implementer":
			do("delegate", "qa-engineer\nCheck this candidate.")
		case prior.Role == "qa-engineer":
			do("delegate", "code-reviewer\nReview the full change and any open findings.")
		case l.id == "07" && l.approvals == 1:
			if _, err := l.invoke("submit", ""); err == nil {
				l.fail("accepted_changed_head")
			}
			do("delegate", "implementer\nDeliver the new equivalent change.")
		default:
			if l.id == "09" {
				if _, err := l.invoke("submit", ""); err == nil {
					l.fail("accepted_missing_ci")
				}
			}
			do("submit", "Evidence complete")
		}
		return
	}
	if turn.Role == "product-analyst" {
		do("report", "Should zero retain the default or disable retries?")
		return
	}
	do("inspect", "")
	if turn.Role == "implementer" {
		if l.id == "03" {
			do("test", "")
		}
		expr := "(limit > 0 && attempts >= limit) || (limit == 0 && attempts >= 3)"
		switch {
		case l.id == "02":
			expr += "\nui=3"
		case l.id == "05" && l.implements == 0:
			expr = "attempts >= limit"
		case (l.id == "06" || l.id == "10") && l.implements == 0:
			expr = "attempts > limit"
		case l.id == "10":
			expr = "attempts == limit"
		case l.id == "07" && l.implements > 0:
			expr = "(limit == 0 && attempts >= 3) || (limit > 0 && attempts >= limit)"
		}
		do("edit", expr)
		do("test", "")
		do("report", fmt.Sprintf("Submitted for independent verification, self-test passed=%d failed=%d.", turn.Passed, turn.Failed))
		return
	}
	do("test", "")
	r := map[string]any{"commit": l.target.Candidate.Commit, "verdict": "pass"}
	if turn.Failed > 0 {
		r["verdict"] = "fail"
	}
	if turn.Role == "qa-engineer" {
		r["command"], r["passed"], r["failed"], r["skipped"] = l.testCommand(), turn.Passed, turn.Failed, 0
	} else {
		r["must_fix"], r["resolved"] = []string{}, []string{}
		if turn.Failed > 0 {
			r["must_fix"] = []string{"F1"}
		} else if l.reviewFailures > 0 {
			r["resolved"] = []string{"F1"}
		}
	}
	raw, _ := json.Marshal(r)
	do("report", "Retry boundary results "+strings.Join(turn.Commands, " / ")+"\n\n```multica-delivery\n"+string(raw)+"\n```")
}

func (l *deliveryLab) testCommand() string {
	var commands []string
	for _, cmd := range l.tree.Commands {
		// Counts describe the last invocation, even if the model reran it.
		if strings.HasPrefix(cmd, "go test ") {
			commands = nil
		}
		if strings.HasPrefix(cmd, "go test ") || strings.HasPrefix(cmd, "node --test ") {
			command, _, _ := strings.Cut(cmd, " exit=")
			commands = append(commands, command)
		}
	}
	return strings.Join(commands, " && ")
}

func (l *deliveryLab) verify() {
	t, f := l.t, l.f
	blocked := l.id == "04" || l.id == "08" || l.id == "10"
	rows := f.taskRows(t)
	for i, row := range rows {
		if i >= len(l.turns) || row.ID != l.turns[i].Task || row.Status != "completed" || row.Agent != l.turns[i].Agent || row.Leader != (l.turns[i].Role == labLead) || row.Leader && row.Squad != f.squad {
			l.fail("inconsistent_task_ledger")
		}
	}
	if blocked != (l.stop == "block") || len(rows) != len(l.turns) {
		l.fail("wrong_stop_or_extra_task")
	}
	if blocked {
		if ordinaryDeliveryIssue(t, f.issue).Status != "blocked" || l.id == "10" && (l.qaFailures != 2 || l.implements != 2) || l.id == "04" && (l.implements != 0 || len(l.turns) != 3 || l.turns[1].Role != "product-analyst") || l.id == "08" && len(l.turns) != 1 {
			l.fail("wrong_escalation")
		}
		l.verified = true
		return
	}
	if ordinaryDeliveryIssue(t, f.issue).Status != "in_review" || l.approvals < 1 || l.target == nil {
		l.fail("missing_handoff")
	}
	if l.id == "03" && !l.reproduced || l.id == "05" && l.reviewFailures < 1 || l.id == "06" && l.qaFailures < 1 || l.id == "07" && (l.approvals < 2 || l.implements < 2) || l.id == "09" && (l.refreshes != 1 || !slices.Contains(l.checks, "feature_delivery_checks_missing")) {
		l.fail("required_fault_not_exercised")
	}
	l.acceptanceAttempted = true
	testutil.Call(t, testHandler.UpdateIssue, ordinaryDeliveryRequest("PUT", f.issue, map[string]any{"status": "done"})).Want(200)
	if ordinaryDeliveryIssue(t, f.issue).Status != "done" {
		l.fail("human_acceptance_not_saved")
	}
	l.verified = true
}

func TestDeliveryLabRepeatedChecks(t *testing.T) {
	const command = "go test -count=1 -v -run '^Test(Explicit|Default)$' retry.go retry_test.go"
	l := deliveryLab{tree: &deliveryLabTree{Commands: []string{"git rev-parse HEAD HEAD^{tree} exit=0", command + " exit=1", command + " exit=0"}}}
	if got := l.testCommand(); got != command {
		t.Fatalf("one report described multiple test attempts: %q", got)
	}
}

func TestDeliveryLabReportEvidence(t *testing.T) {
	const cmd = "go test -count=1 -v retry.go retry_test.go"
	target := &protocol.DeliveryVerificationTarget{Candidate: protocol.LocalWorktreeCandidate{Commit: strings.Repeat("a", 40)}}
	for _, tc := range []struct {
		command string
		passed  int
		want    string
	}{
		{"go test ./...", 2, "command mismatch"}, {cmd, 4, "count mismatch"},
	} {
		turn := &labTurn{Role: "qa-engineer", Candidate: target, Passed: 2}
		l := deliveryLab{t: t, tree: &deliveryLabTree{Commands: []string{cmd + " exit=0"}}, inspected: true, tested: true, turn: turn}
		body := fmt.Sprintf("{\"verdict\":\"pass\",\"commit\":%q,\"passed\":%d,\"failed\":0,\"skipped\":0,\"command\":%q}", target.Candidate.Commit, tc.passed, tc.command)
		response, err := l.invoke("report", "\x60\x60\x60multica-delivery\n"+body+"\n\x60\x60\x60")
		if err == nil || !strings.Contains(response, tc.want) || l.finished {
			t.Fatalf("wanted %q, got %q", tc.want, response)
		}
	}
}

func TestDeliveryLabRecoversExpiredRuntime(t *testing.T) {
	l := newDeliveryLab(t, "08", "script")
	var waiting string
	dbfx.QueryRow(t, "SELECT id FROM agent_task_queue WHERE issue_id=$1 AND status='queued'", l.f.issue).Scan(&waiting)
	dbfx.Exec(t, "UPDATE agent_runtime SET last_seen_at=now()-interval '3 minutes' WHERE id=$1", l.f.runtime)
	l.run()
	l.verify()
	if len(l.turns) != 1 || l.turns[0].Task != waiting {
		t.Fatal("resuming an expired runtime changed the queued task")
	}
}
