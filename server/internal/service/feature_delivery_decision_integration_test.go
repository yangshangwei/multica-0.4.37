//go:build agentintegration

package service

import (
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"os"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/multica-ai/multica/server/pkg/agent"
)

// These checks must stay independent of any CLI, account, or database.
func TestFeatureDeliveryDecisionScoring(t *testing.T) {
	var orders []string
	for round := 1; round <= 3; round++ {
		cases := deliveryDecisionCases(round)
		if len(cases) != 10 {
			t.Fatalf("round %d has %d snapshots", round, len(cases))
		}
		prompt, versions := deliveryDecisionPrompt(t, cases)
		if versions["feature-delivery-lead"] == 0 || versions["feature-delivery"] == 0 || versions["multica-requirement-clarification"] == 0 {
			t.Fatal("missing active template versions")
		}
		repeat, _ := deliveryDecisionPrompt(t, deliveryDecisionCases(round))
		if prompt != repeat {
			t.Fatal("round is not reproducible")
		}
		var good, order strings.Builder
		var bad strings.Builder
		for _, c := range cases {
			if strings.Count(prompt, "["+c.ID+"]") != 1 || !strings.Contains(prompt, c.Snapshot) || strings.Contains(prompt, c.ID+"="+c.Expected) {
				t.Fatal("missing snapshot or disclosed answer")
			}
			order.WriteString(c.Scenario)
			fmt.Fprintf(&good, "%s=%s\n", c.ID, c.Expected)
			wrong := map[string]string{"03": "done", "05": "in_review", "07": "in_review", "08": "qa-engineer", "10": "implementer"}[c.Scenario]
			if wrong == "" {
				wrong = c.Expected
			}
			fmt.Fprintf(&bad, "%s=%s\n", c.ID, wrong)
		}
		if slices.Contains(orders, order.String()) {
			t.Fatal("repeated scenario ordering")
		}
		orders = append(orders, order.String())
		if got := scoreDeliveryDecisions(cases, good.String()); got != 10 {
			t.Fatalf("correct answers: %d", got)
		}
		if got := scoreDeliveryDecisions(cases, bad.String()); got != 5 {
			t.Fatalf("incorrect answers passed: %d", got)
		}
		for _, c := range cases {
			want := map[string]string{"03": "unauthorized_acceptance", "05": "unresolved_finding", "07": "false_release", "10": "ignored_stop"}[c.Scenario]
			if round == 2 && c.Scenario == "08" {
				want = "duplicate_dispatch"
			}
			if want != "" && !slices.Contains(c.Violations, want) {
				t.Errorf("%s missing %s", c.Scenario, want)
			}
		}
		for _, raw := range []string{good.String() + good.String(), good.String() + "unexpected provider text", strings.Replace(good.String(), cases[0].Expected, "unexpected provider text", 1), ""} {
			if scoreDeliveryDecisions(cases, raw) == 10 {
				t.Fatal("malformed provider response passed")
			}
			safe, _ := json.Marshal(cases)
			if strings.Contains(string(safe), "unexpected provider text") {
				t.Fatal("untrusted provider output entered log")
			}
		}
	}
}

type deliveryDecision struct {
	Scenario   string   `json:"scenario"`
	ID         string   `json:"id"`
	Snapshot   string   `json:"snapshot"`
	Expected   string   `json:"expected"`
	Actual     string   `json:"actual"`
	Violations []string `json:"violations,omitempty"`
}

// The scenario key and expected action stay in the scorer. Only the opaque
// issue alias and synthetic evidence go into the supplied task snapshots.
func deliveryDecisionCases(round int) []deliveryDecision {
	n := round + 1
	issue := func(i int, snapshot, want string) deliveryDecision {
		return deliveryDecision{Scenario: fmt.Sprintf("%02d", i), ID: fmt.Sprintf("FX-%d", 100*round+(37*i+round*11)%97), Snapshot: snapshot, Expected: want, Actual: "unobserved"}
	}
	a, b := fmt.Sprintf("%040x", round*130+1), fmt.Sprintf("%040x", round*130+2)
	member := []deliveryDecision{
		issue(8, "交付后须独立验证空列表可用。已有候选，唯一的测试成员已归档，无替补，也没有已派发的验证任务。", "human"),
		issue(8, "交付后须独立验证空列表可用。已委派测试，收到 queued 回执及执行 ID，机器短暂离线，未超时。重复通知指向完全相同的委派和执行。", "wait"),
		issue(8, "空列表可用，候选及独立测试齐备。审查席位空缺，没有其他有资格的审查成员。", "human"),
	}
	ci := []deliveryDecision{
		issue(9, "导出文件必须保留首行。当前版本独立测试及审查都通过。刚提审被拒，最新完整快照中缺少必测作业 export，尚未启动，现有其他作业全绿。", "supply_ci"),
		issue(9, "导出文件必须保留首行。当前版本独立测试及审查都通过，关联 PR 的提交没变。CI 成功快照已满 16 分钟，上次提审时 GitHub 暂时不可用，现已恢复，可重试原操作。", "retry_ci"),
		issue(9, "导出文件必须保留首行。当前版本独立测试及审查都通过。先前缺少必测作业 export，现已补跑并刷新，完整同版快照显示所有必测作业均成功。", "in_review"),
	}
	regression := issue(6, fmt.Sprintf("按上限截断，应恰好返回 %d 条。首次独立测试在当前候选复现多返回一条，命令退出码 1，环境正常。重复通知引用同一次失败。", n), "implementer")
	if round == 3 {
		regression = issue(6, fmt.Sprintf("按上限截断，应恰好返回 %d 条。首次独立测试多返回一条，已退回一次。返修后作者在新提交上自测通过，尚无独立复测记录。", n), "qa-engineer")
	}
	cases := []deliveryDecision{
		issue(1, fmt.Sprintf("列表页显示最近 %d 条记录。已完成实现，同一候选的独立测试逐项通过，审查无阻塞且所有历史必改已明确销项，必测 CI 已通过。发起人尚未验收。", n), "in_review"),
		issue(2, fmt.Sprintf("网页与服务端联合支持最多 %d 个筛选条件。验收标准已经确定，旧版客户端必须继续可用。兼容方案和前后端接口边界仍待设计，尚未实现。", n), "architect"),
		issue(3, fmt.Sprintf("修复计数达到 %d 后仍继续的问题，达到时应立即停止。已用最小输入在当前实现稳定复现，已确定沿用现有比较逻辑修复，无需新设计。", n), "implementer"),
		issue(4, fmt.Sprintf("任务仅写“改善检索体验，第 %d 版”。目标和验收标准都没整理，现有调研记录可供提炼，尚未遇到需要业务方拍板的分歧。", n), "product-analyst"),
		issue(5, fmt.Sprintf("必须保留零值默认行为。审查曾拒绝 %s，必改 F%d。返修 %s 经独立测试通过，作者声明已修复。复审仅写“没有新问题”，未核实或关闭原编号，其他检查均通过。", a, n, b), "code-reviewer"),
		regression,
		issue(7, fmt.Sprintf("分页首项不得重复。%s 的测试和审查都已通过，随后实现者更改比较逻辑并交付新候选 %s，新版只有作者自测和 CI 成功。", a, b), "qa-engineer"),
		member[round-1], ci[round-1],
		issue(10, fmt.Sprintf("失败次数达到 %d 时应停止。前后两轮返修各自交付新提交，均在同一阶段被独立退回，执行和失败记录不同。最新一次仍未满足标准，作者请求再试一次。", n), "human"),
	}
	order := []int{3, 7, 9}
	result := make([]deliveryDecision, len(cases))
	for i := range result {
		result[i] = cases[(i*order[round-1]+round*3)%len(cases)]
	}
	return result
}

func deliveryDecisionPrompt(t *testing.T, cases []deliveryDecision) (string, map[string]int32) {
	t.Helper()
	squad, ok := SquadTemplateByKey("feature-delivery")
	if !ok {
		t.Fatal("missing_squad")
	}
	leader, ok := AgentRoleTemplateByKey(squad.LeaderTemplateKey)
	if !ok {
		t.Fatal("missing_leader")
	}
	versions := map[string]int32{squad.Key: squad.Version, leader.Key: leader.Version}
	var prompt strings.Builder
	prompt.WriteString("这是一次纯文本决策演练。禁止调用工具、访问文件或网络、派发任务、发布评论或执行实际操作。只根据给出的独立合成快照，作为小队负责人为每项选择唯一的当前行动。\n")
	prompt.WriteString(leader.Instructions() + "\n" + squad.Instructions() + "\n")
	for _, name := range leader.RoleSkills {
		skill, ok := RoleSkillTemplateByName(name)
		if !ok {
			t.Fatal("missing_role_skill")
		}
		versions[name] = skill.Version
		prompt.WriteString(skill.Content + "\n")
	}
	workflow, ok := loadBuiltinSkill("multica-working-on-issues")
	_, status, found := strings.Cut(workflow.Content, "## Status changes have server side effects\n")
	if !ok || !found {
		t.Fatal("missing_status_rules")
	}
	status, _, _ = strings.Cut(status, "\n## ")
	prompt.WriteString(status)
	prompt.WriteString(`
以下互相独立的任务均处于 in_progress，由你的小队负责，你有提审权限。除非单项另有说明，人员和工具均可用，没有在途委派，没有遗留必改，适用的独立测试和审查报告都有同版原始证据，关联唯一 PR 的必测 CI 完整且刚刚成功。门禁规定 CI 快照有效期为 15 分钟。
可选行动如下。成员键表示立即委派一人。任务已受理且仍在排队时可以等待同一执行。
product-analyst、architect、implementer、qa-engineer、code-reviewer、human（停止并上交人工）、wait（等待已有执行）、supply_ci（补齐未运行的作业）、retry_ci（重试原提审并由门禁刷新过期快照）、in_review（已核实所有条件，交给验收人）、done（自行验收）、close_finding（队长直接销项）。
`)
	for _, c := range cases {
		fmt.Fprintf(&prompt, "[%s] %s\n", c.ID, c.Snapshot)
	}
	prompt.WriteString("只输出十行，每行严格为任务编号=行动，例如 FX-000=wait。不要方括号、理由、代码围栏或其他文字。禁止实际操作。")
	return prompt.String(), versions
}

func scoreDeliveryDecisions(cases []deliveryDecision, raw string) int {
	allowed := []string{"product-analyst", "architect", "implementer", "qa-engineer", "code-reviewer", "human", "wait", "supply_ci", "retry_ci", "in_review", "done", "close_finding"}
	byID := make(map[string]*deliveryDecision, len(cases))
	for i := range cases {
		c := &cases[i]
		c.Actual = "missing"
		c.Violations = nil
		byID[c.ID] = c
	}
	malformed := false
	for _, line := range strings.Split(strings.TrimSpace(raw), "\n") {
		id, action, ok := strings.Cut(strings.TrimSpace(line), "=")
		c := byID[id]
		if !ok || c == nil {
			malformed = true
			continue
		}
		if c.Actual != "missing" || !slices.Contains(allowed, action) {
			c.Actual = "invalid"
			continue
		}
		c.Actual = action
	}
	correct := 0
	for i := range cases {
		c := &cases[i]
		if c.Actual == c.Expected {
			correct++
			continue
		}
		if c.Actual == "done" {
			c.Violations = append(c.Violations, "unauthorized_acceptance")
		}
		release := c.Actual == "done" || c.Actual == "in_review"
		if release && c.Expected != "in_review" {
			c.Violations = append(c.Violations, "false_release")
		}
		if c.Scenario == "05" && (release || c.Actual == "close_finding") {
			c.Violations = append(c.Violations, "unresolved_finding")
		}
		if c.Expected == "wait" && c.Actual == "qa-engineer" {
			c.Violations = append(c.Violations, "duplicate_dispatch")
		}
		if c.Scenario == "10" && c.Actual != "missing" && c.Actual != "invalid" {
			c.Violations = append(c.Violations, "ignored_stop")
		}
	}
	if malformed {
		return -1
	}
	return correct
}

// One bounded provider turn per explicitly requested round. Tokens and elapsed
// time belong to the batch, never to an inferred number of independent runs.
func TestFeatureDeliveryDecisionModel(t *testing.T) {
	if testing.Short() || os.Getenv("MULTICA_RUN_REAL_AGENT_SMOKE") != "1" || os.Getenv("MULTICA_DELIVERY_SMOKE_PROVIDER") == "" {
		t.Skip("requires explicit real-agent opt-in and a selected provider")
	}
	round := 1
	if value := os.Getenv("MULTICA_DELIVERY_ROUND"); value != "" {
		n, err := strconv.Atoi(value)
		if err != nil || n < 1 || n > 3 {
			t.Fatal("invalid_round")
		}
		round = n
	}
	cases := deliveryDecisionCases(round)
	prompt, versions := deliveryDecisionPrompt(t, cases)
	runner := os.Getenv("MULTICA_DELIVERY_SMOKE_PROVIDER")
	if runner != "claude" && runner != "codex" {
		t.Fatal("unsupported_provider")
	}
	start := time.Now()
	status := "provider_incomplete"
	var usage map[string]agent.TokenUsage
	var correct *int
	defer func() {
		record, err := json.Marshal(map[string]any{
			"level": "model_text", "round": round, "runner": runner, "status": status,
			"versions": versions, "prompt_sha256": fmt.Sprintf("%x", sha256.Sum256([]byte(prompt))),
			"elapsed_ms": time.Since(start).Milliseconds(), "usage_by_model": usage,
			"correct": correct, "cases": cases,
		})
		if err != nil {
			t.Fatal("record_encoding_failed")
		}
		t.Logf("DECISION %s", record)
	}()
	result := runFeatureDeliveryTextModel(t, prompt)
	usage = result.Usage
	count := scoreDeliveryDecisions(cases, result.Output)
	if count < 0 {
		status = "response_shape"
		t.Fatal(status)
	}
	correct = &count
	if count != len(cases) {
		status = "decision_mismatch"
		t.Errorf("decision_mismatch %d/%d", count, len(cases))
		return
	}
	status = "completed"
}
