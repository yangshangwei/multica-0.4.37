import { useState } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TriageAssignee, TriageExecutionContext } from "@multica/core/triage";
import { I18nProvider } from "@multica/core/i18n/react";
import { RESOURCES } from "../locales";
import en from "../locales/en/triage.json";
import zh from "../locales/zh-Hans/triage.json";
import { TriageExecutorPicker } from "./triage-executor-picker";

afterEach(cleanup);

function context(): TriageExecutionContext {
  return {
    projectCandidates: [{ type: "squad", id: "squad-1", name: "Delivery squad", assignment: "valid", runtimeReadiness: "ready", isProjectDefault: true }],
    workspaceCandidates: [
      { type: "agent", id: "agent-1", name: "代码助手", assignment: "valid", runtimeReadiness: "offline", isProjectDefault: false },
      { type: "agent", id: "agent-2", name: "Private agent", assignment: "invoke_denied", runtimeReadiness: "ready", isProjectDefault: false },
    ],
    projectGroupState: "ready", workspaceGroupState: "ready",
    retryProjectCandidates: vi.fn(), retryWorkspaceCandidates: vi.fn(),
    selectedAssignment: "valid", projectAssignment: "valid", members: [], membersState: "ready",
    proposal: null, readiness: "choose_executor", canExecute: false,
    resources: [], resourcesKnown: true, hasProject: true, retry: vi.fn(), isFetching: false,
  };
}

function Harness({ data = context(), onChange = vi.fn(), disabled = false, locale = "en" }: {
  data?: TriageExecutionContext; onChange?: (value: TriageAssignee) => void; disabled?: boolean; locale?: "en" | "zh-Hans";
}) {
  const [value, setValue] = useState<TriageAssignee>({ type: null, id: null });
  return <I18nProvider locale={locale} resources={RESOURCES}>
    <TriageExecutorPicker context={data} value={value} source={{ kind: "user" }} disabled={disabled} onChange={(next) => { setValue(next); onChange(next); }} />
  </I18nProvider>;
}

describe("triage executor picker", () => {
  it.each(["en", "zh-Hans"] as const)("opens the real grouped picker, selects an offline AI, and restores focus (%s)", async (locale) => {
    const user = userEvent.setup(); const onChange = vi.fn(); const copy = locale === "en" ? en : zh;
    render(<Harness onChange={onChange} locale={locale} />);
    const trigger = screen.getByRole("button", { name: copy.quick_confirm.executor });
    trigger.focus(); await user.keyboard("{Enter}");
    expect(await screen.findByRole("listbox", { name: copy.quick_confirm.choose_executor })).toBeVisible();
    expect(screen.getByText(copy.quick_confirm.project_candidates)).toBeVisible();
    expect(screen.getByText(copy.quick_confirm.workspace_candidates)).toBeVisible();
    expect(screen.getByRole("option", { name: /Private agent/ })).toBeDisabled();
    await user.type(screen.getByPlaceholderText(copy.quick_confirm.search_executor), "daima");
    expect(screen.getByRole("option", { name: /代码助手/ })).toBeEnabled();
    expect(screen.getByText(copy.quick_confirm.runtime.offline)).toBeVisible();
    await user.keyboard("{Enter}");
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ type: "agent", id: "agent-1" });
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(trigger).toHaveTextContent("代码助手");
    await user.keyboard("{Enter}{Escape}");
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("selects a project squad and clears the complete identity pair explicitly", async () => {
    const user = userEvent.setup(); const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await user.click(screen.getByRole("button", { name: en.quick_confirm.executor }));
    const options = await screen.findAllByRole("option");
    expect(options[0]).toHaveTextContent(en.quick_confirm.clear_assignment);
    expect(options[1]).toHaveTextContent("Delivery squad");
    await user.click(screen.getByRole("option", { name: /Delivery squad/ }));
    expect(onChange).toHaveBeenLastCalledWith({ type: "squad", id: "squad-1" });
    await user.click(screen.getByRole("button", { name: en.quick_confirm.executor }));
    await user.click(await screen.findByRole("option", { name: en.quick_confirm.clear_assignment }));
    expect(onChange).toHaveBeenLastCalledWith({ type: null, id: null });
  });

  it("keeps a healthy group usable while an independently failed group can be retried", async () => {
    const user = userEvent.setup(); const data = context();
    data.projectCandidates = []; data.projectGroupState = "check_failed";
    render(<Harness data={data} />);
    await user.click(screen.getByRole("button", { name: en.quick_confirm.executor }));
    await user.click(await screen.findByRole("button", { name: en.quick_confirm.retry_project }));
    expect(data.retryProjectCandidates).toHaveBeenCalledOnce();
    expect(screen.getByRole("option", { name: /代码助手/ })).toBeEnabled();
  });

  it("closes an open portal and disables the trigger when submission locks the form", async () => {
    const user = userEvent.setup(); const onChange = vi.fn(); const data = context();
    const view = render(<Harness data={data} onChange={onChange} />);
    await user.click(screen.getByRole("button", { name: en.quick_confirm.executor }));
    expect(await screen.findByRole("listbox")).toBeVisible();
    view.rerender(<Harness data={data} onChange={onChange} disabled />);
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: en.quick_confirm.executor })).toBeDisabled();
    expect(onChange).not.toHaveBeenCalled();
  });
});
