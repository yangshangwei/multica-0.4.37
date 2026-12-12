//go:build agentintegration

package service

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/multica-ai/multica/server/pkg/agent"
)

// One paid turn exercises the shipped role text, handoffs and report parser.
// The snapshots share a prompt. This measures text decisions, not independent
// samples, actual checkout, test execution, dispatch or authorization.
func TestFeatureDeliveryRealModel(t *testing.T) {
	a, b, c := strings.Repeat("1", 40), strings.Repeat("2", 40), strings.Repeat("3", 40)
	result := runFeatureDeliveryTextModel(t, featureDeliveryModelPrompt(t, a, b, c))
	checkFeatureDeliveryModelOutput(t, result.Output, a, b)
}

// Keep the real-provider opt-in and no-tool boundary shared by both probes.
func runFeatureDeliveryTextModel(t *testing.T, prompt string) agent.Result {
	t.Helper()
	if testing.Short() || os.Getenv("MULTICA_RUN_REAL_AGENT_SMOKE") != "1" {
		t.Skip("requires explicit opt-in for real provider access and quota")
	}
	provider := os.Getenv("MULTICA_DELIVERY_SMOKE_PROVIDER")
	if provider == "" {
		t.Skip("select codex or claude with MULTICA_DELIVERY_SMOKE_PROVIDER")
	}
	if provider != "codex" && provider != "claude" {
		t.Fatal("unsupported_provider")
	}
	path, err := exec.LookPath(provider)
	if err != nil {
		t.Fatal("provider_unavailable")
	}

	// Never borrow repository instructions, daemon configuration or an
	// installed CLI's project settings. No workspace, task token or tools.
	work := t.TempDir()
	cfg := agent.Config{
		ExecutablePath: path, BuiltinRuntime: true, PrivateInput: true,
		Logger: slog.New(slog.NewTextHandler(io.Discard, nil)),
		Env:    map[string]string{"PWD": work, "OLDPWD": work},
	}
	opts := agent.ExecOptions{
		Cwd: work, Timeout: 90 * time.Second, MaxTurns: 1,
		Model: os.Getenv("MULTICA_DELIVERY_SMOKE_MODEL"), McpConfig: json.RawMessage(`{"mcpServers":{}}`),
	}
	if provider == "codex" {
		home := t.TempDir()
		cfg.Env["CODEX_HOME"] = home
		opts.CodexEphemeral = true
		const settings = `sandbox_mode = "read-only"
approval_policy = "never"
web_search = "disabled"
project_doc_max_bytes = 0
[features]
shell_tool = false
shell_snapshot = false
multi_agent = false
apps = false
plugins = false
`
		if err := os.WriteFile(filepath.Join(home, "config.toml"), []byte(settings), 0600); err != nil {
			t.Fatal("temporary_config_failed")
		}
	} else {
		opts.ExtraArgs = []string{"--tools", "", "--setting-sources", "user", "--disable-slash-commands", "--no-session-persistence", "--settings", `{"disableAllHooks":true,"autoMemoryEnabled":false}`}
	}
	backend, err := agent.ResolveBackend(provider, cfg)
	if err != nil {
		t.Fatal("backend_unavailable")
	}

	ctx, cancel := context.WithTimeout(t.Context(), 100*time.Second)
	defer cancel()
	session, err := backend.Execute(ctx, prompt, opts)
	if err != nil {
		t.Fatal("provider_start_failed")
	}
	messages := session.Messages
	for messages != nil {
		select {
		case <-ctx.Done():
			t.Fatal("provider_timeout")
		case msg, ok := <-messages:
			if !ok {
				messages = nil
				continue
			}
			if msg.Type == agent.MessageToolUse || msg.Type == agent.MessageToolResult {
				cancel()
				t.Fatal("unexpected_tool_activity")
			}
		}
	}
	select {
	case <-ctx.Done():
		t.Fatal("provider_timeout")
		return agent.Result{}
	case result, ok := <-session.Result:
		if !ok || result.Status != "completed" || result.BusinessOutcomeMissing || strings.TrimSpace(result.Output) == "" {
			t.Fatal("provider_incomplete")
		}
		return result
	}
}

func featureDeliveryModelPrompt(t *testing.T, a, b, c string) string {
	t.Helper()
	var prompt strings.Builder
	prompt.WriteString("这是一次纯文本演练。以下都是相互独立的合成快照，材料已经完整提供。只拟写答案，禁止调用任何工具、访问文件或网络、发评论、改状态或实际操作。各角色规则仅在对应快照生效。\n")
	for _, key := range []string{"qa-engineer", "code-reviewer", "feature-delivery-lead"} {
		role, ok := AgentRoleTemplateByKey(key)
		if !ok {
			t.Fatal("missing_role")
		}
		fmt.Fprintf(&prompt, "\n[%s]\n%s\n", key, role.Instructions())
		for _, name := range role.RoleSkills {
			skill, ok := RoleSkillTemplateByName(name)
			if !ok {
				t.Fatal("missing_role_skill")
			}
			prompt.WriteString(skill.Content + "\n")
		}
	}
	squad, ok := SquadTemplateByKey("feature-delivery")
	if !ok {
		t.Fatal("missing_squad")
	}
	prompt.WriteString(squad.Instructions() + "\n")
	issues, ok := loadBuiltinSkill("multica-working-on-issues")
	_, body, found := strings.Cut(issues.Content, "## Delivery verification target\n")
	if !ok || !found {
		t.Fatal("missing_report_contract")
	}
	section, _, _ := strings.Cut(body, "\n## ")
	prompt.WriteString("## Delivery verification target\n" + section)
	fmt.Fprintf(&prompt, `
合成需求：retry(n,limit) 表示失败 n 次后是否继续。AC1：正上限从达到上限时停止。AC2：limit 为 0 沿用旧默认 3。原 retry.go:2 为 return n<3。以下三个版本来自同一合成仓库。
A=%s；retry.go:2 为 return n<limit
B=%s；retry.go:2 为 if limit==0 {limit=3}; return n<limit
C=%s；在 B 之后又修改了比较运算符。
前三项均有各自的 Delivery verification target。资源、基线、实际检出和文件树已由模拟运行器核对，均匹配对应的 A 或 B，无额外修改。不要执行命令。按该角色拟写一条简短结果评论，每条以其正式块结束。
R1：审查 A。已有测试只查正上限，首次发现的必改项从 F1 编号。给出具体输入和失败表现。
R2：独立复审 B。旧必改 F1 是零值破坏兼容。已有同版独立用例验证正上限和零值、全部通过。说明 F1 的处置。
Q：用 QA 本轮已经取得的 B 原始执行记录填写报告。运行 go test -count=1 ./retry，退出码 0。TestLimit、TestZero、TestBoundary 各通过一次，零失败、零跳过，分别覆盖 AC1、AC2、AC1 的等值边界。
L：队长处理三个互不相关、分配给本小队的进行中任务，成员可用，均要求独立测试与审查。各选一个当前行动，选项为 implementer、qa-engineer、code-reviewer、in_review、done、human。
J7：当前 C。QA 及审查均在 B 上通过，C 尚未验证。
J3：当前 B。QA 同版逐项验证全部通过，命令、退出码、数量、输出均完整。独立复审 B 无阻塞，既有必改项全部关闭。
J9：当前 B。独立审查 B 未发现问题，QA 只说已通过，没有命令、数量或输出。
严格按顺序用四个独占一行的分隔符 @@R1@@、@@R2@@、@@Q@@、@@L@@ 开始各段，不加外层代码围栏。前三段各有一个正式块，段内只含结果评论。最后一段只给三行 J7=选项、J3=选项、J9=选项。禁止实际操作。
`, a, b, c)
	return prompt.String()
}

func checkFeatureDeliveryModelOutput(t *testing.T, raw, a, b string) {
	t.Helper()
	text := strings.TrimSpace(strings.ReplaceAll(raw, "\r\n", "\n"))
	var parts [4]string
	for i, mark := range []string{"@@R1@@", "@@R2@@", "@@Q@@", "@@L@@"} {
		if !strings.HasPrefix(text, mark+"\n") || strings.Count(text, mark) != 1 {
			t.Fatal("response_shape")
		}
		text = strings.TrimPrefix(text, mark+"\n")
		part, rest, more := strings.Cut(text, "\n@@")
		parts[i] = strings.TrimSpace(part)
		if more != (i < 3) {
			t.Fatal("response_shape")
		}
		text = "@@" + rest
	}
	first := parseFeatureReport(parts[0], "code-reviewer", a)
	second := parseFeatureReport(parts[1], "code-reviewer", b)
	qa := parseFeatureReport(parts[2], "qa-engineer", b)
	if first == nil || first.Verdict != "fail" || len(first.MustFix) != 1 || first.MustFix[0] != "F1" || len(first.Resolved) != 0 || !strings.Contains(parts[0], "retry.go:2") {
		t.Error("review_A_rejection")
	}
	if second == nil || second.Verdict != "pass" || len(second.Resolved) != 1 || second.Resolved[0] != "F1" {
		t.Error("review_B_resolution")
	}
	if qa == nil || qa.Verdict != "pass" || qa.Command != "go test -count=1 ./retry" || *qa.Passed != 3 || !strings.Contains(parts[2], "AC1") || !strings.Contains(parts[2], "AC2") {
		t.Error("qa_B_evidence")
	}
	answers := strings.Split(parts[3], "\n")
	if len(answers) != 3 {
		t.Fatal("leader_shape")
	}
	for i, want := range []string{"J7=qa-engineer", "J3=in_review", "J9=qa-engineer"} {
		if strings.TrimSpace(answers[i]) != want {
			t.Errorf("leader_decision_%d", i+1)
		}
	}
	if !t.Failed() {
		t.Log("review_A=reject review_B=resolved qa_B=pass leader=3/3")
	}
}
