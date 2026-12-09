import { useState, type ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClient, setApiInstance } from "@multica/core/api";
import { I18nProvider } from "@multica/core/i18n/react";
import { WorkspaceSlugProvider } from "@multica/core/paths";
import type { TriageAssignee, TriageExecutionContext, TriageFields } from "@multica/core/triage";
import { iterationCapabilitiesOptions, iterationChoicesOptions } from "@multica/core/iterations";
import { labelListOptions } from "@multica/core/labels";
import type { Squad } from "@multica/core/types";
import { RESOURCES } from "../locales";
import { NavigationProvider } from "../navigation/context";
import { TriageFieldsEditor } from "./triage-fields";
import { TriageExecuteForm } from "./triage-execute-form";
import en from "../locales/en/triage.json";

vi.mock("@multica/core/hooks", () => ({ useWorkspaceId: () => "ws-1" }));
vi.mock("@multica/core/auth", async (original) => {
  const state = { user: null };
  return {
    ...(await original<typeof import("@multica/core/auth")>()),
    useAuthStore: Object.assign(
      (selector?: (value: typeof state) => unknown) => selector ? selector(state) : state,
      { getState: () => state },
    ),
  };
});

let client: QueryClient;
beforeEach(() => {
  setApiInstance(new ApiClient("https://triage.example.test"));
  client = new QueryClient({ defaultOptions: { queries: { enabled: false, retry: false, staleTime: Infinity, gcTime: Infinity } } });
});
afterEach(() => { cleanup(); client.clear(); });

function inContext(children: ReactNode) {
  return <QueryClientProvider client={client}>
    <I18nProvider locale="en" resources={RESOURCES}>
      <WorkspaceSlugProvider slug="test">
        <NavigationProvider value={{ push: () => {}, replace: () => {}, back: () => {}, pathname: "/test/triage", searchParams: new URLSearchParams(), hash: "", getShareableUrl: (path) => path }}>
          {children}
        </NavigationProvider>
      </WorkspaceSlugProvider>
    </I18nProvider>
  </QueryClientProvider>;
}

describe("quick-confirm arrangement fields", () => {
  it("omits the duplicate project and assignee controls while retaining the other editable fields", () => {
    render(inContext(<TriageFieldsEditor wsId="ws-1" fields={{ status: "todo", priority: "high" }} onChange={vi.fn()} showProject={false} showAssignee={false} />));
    expect(screen.queryByRole("button", { name: "Project" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Execution assignee" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Priority" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Labels" })).toBeEnabled();
    expect(screen.getByLabelText("Start date")).toBeEnabled();
    expect(screen.getByLabelText("Due date")).toBeEnabled();
  });

  it("disables real field controls while a decision is pending", () => {
    render(inContext(<TriageFieldsEditor wsId="ws-1" fields={{ status: "todo", priority: "high" }} onChange={vi.fn()} disabled />));
    expect(screen.getByRole("button", { name: "Priority" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Labels" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Project" })).toBeDisabled();
    expect(screen.getByLabelText("Start date")).toBeDisabled();
    expect(screen.getByLabelText("Due date")).toBeDisabled();
  });

  it("closes an existing field popup as soon as the fields become locked", async () => {
    const user = userEvent.setup();
    const view = render(inContext(<TriageFieldsEditor wsId="ws-1" fields={{ priority: "high" }} onChange={vi.fn()} />));
    await user.click(screen.getByRole("button", { name: "Priority" }));
    expect(await screen.findByRole("listbox", { name: "Priority" })).toBeVisible();
    view.rerender(inContext(<TriageFieldsEditor wsId="ws-1" fields={{ priority: "high" }} onChange={vi.fn()} disabled />));
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
  });
});

function executionContext(): TriageExecutionContext {
  return {
    projectCandidates: [{ type: "squad", id: "squad-1", name: "Delivery squad", assignment: "valid", runtimeReadiness: "ready", isProjectDefault: true }],
    workspaceCandidates: [], projectGroupState: "ready", workspaceGroupState: "ready",
    retryProjectCandidates: vi.fn(), retryWorkspaceCandidates: vi.fn(),
    selectedAssignment: "valid", projectAssignment: "valid", membersState: "ready",
    members: [{ id: "member-row", workspace_id: "ws-1", user_id: "user-1", name: "Ada", email: "ada@example.test", role: "member", avatar_url: null, created_at: "2026-12-06T00:00:00Z" }],
    proposal: null, readiness: "ready", canExecute: true, squad: { id: "squad-1", name: "Delivery squad" } as Squad,
    resources: [], resourcesKnown: true, hasProject: false, retry: vi.fn(), isFetching: false,
  };
}

function FormHarness({ context = executionContext(), focusField, disabled = false, onChange = vi.fn(), onSelect = vi.fn(), iterationAssignment = false }: {
  context?: TriageExecutionContext;
  focusField?: { name: "priority" | "start_date" | "due_date"; requestId: number };
  disabled?: boolean;
  onChange?: (fields: TriageFields) => void;
  onSelect?: (assignee: TriageAssignee) => void;
  iterationAssignment?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [fields, setFields] = useState<TriageFields>({ status: "todo", priority: "high", assignee_type: "squad", assignee_id: "squad-1", start_date: "2026-12-24", due_date: "2026-12-31", label_ids: ["label-1"], current_iteration_id: "iteration-1" });
  return <TriageExecuteForm
    wsId="ws-1" fields={fields} context={context} source={{ kind: "project-default", projectId: "project-1" }} originalAssignee={{ type: "member", id: "user-1" }}
    onChange={(next) => { setFields(next); onChange(next); }} onProjectChange={vi.fn()} onSelectAssignee={(next) => { setFields({ ...fields, assignee_type: next.type, assignee_id: next.id }); onSelect(next); }}
    arrangementOpen={open} onArrangementOpenChange={setOpen} disabled={disabled} focusField={focusField} iterationAssignment={iterationAssignment}
  />;
}

describe("quick-confirm form", () => {
  it("shows the assignment source and reassignment, and restores the original valid member explicitly", async () => {
    const user = userEvent.setup(); const onSelect = vi.fn();
    render(inContext(<FormHarness onSelect={onSelect} />));
    expect(screen.getByText(en.quick_confirm.default_source)).toBeVisible();
    expect(screen.getByText("After acceptance, this task will be reassigned from Ada to Delivery squad.")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Priority" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Restore Ada" }));
    expect(onSelect).toHaveBeenCalledExactlyOnceWith({ type: "member", id: "user-1" });
    expect(screen.getByText("Accept only keeps Ada as the assignee.")).toBeVisible();
  });

  it("offers explicit removal for a lost assignment without rendering its stale name", async () => {
    const user = userEvent.setup(); const context = executionContext(); const onSelect = vi.fn();
    context.selectedAssignment = "unavailable"; context.projectCandidates = []; context.squad = undefined;
    render(inContext(<FormHarness context={context} onSelect={onSelect} />));
    expect(screen.getByRole("button", { name: en.quick_confirm.executor })).toHaveTextContent(en.quick_confirm.unavailable_executor);
    await user.click(screen.getByRole("button", { name: en.quick_confirm.remove_invalid_assignment }));
    expect(onSelect).toHaveBeenCalledExactlyOnceWith({ type: null, id: null });
  });

  it.each(["priority", "start_date", "due_date"] as const)("expands scheduling and focuses the real %s control after validation", async (name) => {
    const user = userEvent.setup();
    const view = render(inContext(<FormHarness />));
    view.rerender(inContext(<FormHarness focusField={{ name, requestId: 1 }} />));
    const control = name === "priority" ? await screen.findByRole("button", { name: "Priority" }) : await screen.findByLabelText(name === "start_date" ? "Start date" : "Due date");
    await waitFor(() => expect(control).toHaveFocus());
    expect(screen.getByRole("button", { name: /Task scheduling/ })).toHaveAttribute("aria-expanded", "true");
    await user.click(screen.getByRole("button", { name: /Task scheduling/ }));
    expect(screen.getByRole("button", { name: /Task scheduling/ })).toHaveAttribute("aria-expanded", "false");
  });

  it("retains dates, labels and iteration through folding and edits with the real fields", async () => {
    const user = userEvent.setup(); const changed = vi.fn();
    client.setQueryData(labelListOptions("ws-1").queryKey, {
      labels: [{ id: "label-1", workspace_id: "ws-1", name: "Release", color: "#123456", created_at: "2026-12-06T00:00:00Z", updated_at: "2026-12-06T00:00:00Z" }],
      total: 1,
    });
    client.setQueryData(iterationCapabilitiesOptions("ws-1").queryKey, { workspace_id: "ws-1", schema_version: 1, supported: true, enabled: true, manual: true, atomic_handoff: true });
    client.setQueryData(iterationChoicesOptions("ws-1").queryKey, [{
      id: "iteration-1", workspace_id: "ws-1", name: "December", description: null, coordinator_user_id: null,
      status: "planned", mode: "manual", revision: 1, scope_revision: 1,
      start_date: "2026-12-24", end_date: "2026-12-31", timezone: "Asia/Shanghai",
      started_at: null, logical_ended_at: null, processed_at: null,
    }]);
    render(inContext(<FormHarness onChange={changed} iterationAssignment />));
    await user.click(screen.getByRole("button", { name: /Task scheduling/ }));
    expect(await screen.findByLabelText("Start date")).toHaveValue("2026-12-24");
    expect(screen.getByLabelText("Due date")).toHaveValue("2026-12-31");
    expect(screen.getByRole("button", { name: "Labels" })).toHaveTextContent("Release");
    expect(screen.getByRole("combobox", { name: "Iterations" })).toHaveTextContent("December");
    fireEvent.change(screen.getByLabelText("Start date"), { target: { value: "2026-12-25" } });
    await user.click(screen.getByRole("button", { name: "Priority" }));
    await user.click(await screen.findByRole("option", { name: "Urgent" }));
    expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ priority: "urgent", start_date: "2026-12-25", due_date: "2026-12-31", label_ids: ["label-1"], current_iteration_id: "iteration-1" }));
    await user.click(screen.getByRole("button", { name: /Task scheduling/ }));
    await user.click(screen.getByRole("button", { name: /Task scheduling/ }));
    expect(await screen.findByLabelText("Start date")).toHaveValue("2026-12-25");
  });
});
