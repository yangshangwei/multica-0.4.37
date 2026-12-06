import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api } from "@multica/core/api";
import { I18nProvider } from "@multica/core/i18n/react";
import type { Agent, AgentRuntime, MemberWithUser, Project, Squad, TriageItem, TriageSettings } from "@multica/core/types";
import { RESOURCES } from "../locales";
import en from "../locales/en/triage.json";
import { TriageActionDialog } from "./triage-action-dialog";

// Pure transition/readiness matrices live in core. These tests keep the real
// Query observers, dialog effects, executor picker and project picker together.
const state = vi.hoisted(() => ({ wsId: "ws", mutate: vi.fn(), close: vi.fn(), success: vi.fn() }));
vi.mock("@multica/core/api", async original => ({
  ...await original<typeof import("@multica/core/api")>(),
  api: { listMembers: vi.fn(), listAgents: vi.fn(), listSquads: vi.fn(), listRuntimes: vi.fn(),
    listProjects: vi.fn(), getProject: vi.fn(), listProjectResources: vi.fn(), getTriageItem: vi.fn() },
}));
vi.mock("@multica/core/auth", () => {
  const auth = { user: { id: "user" } };
  return { useAuthStore: Object.assign((selector: (value: typeof auth) => unknown) => selector(auth), { getState: () => auth }) };
});
vi.mock("@multica/core/hooks", () => ({ useWorkspaceId: () => state.wsId }));
vi.mock("@multica/core/paths", () => ({ useCurrentWorkspace: () => ({ slug: "acme" }), useWorkspacePaths: () => ({ issueDetail: (id: string) => `/acme/issues/${id}` }) }));
vi.mock("../issues/utils/status-label", () => ({ useStatusLabel: () => (value: string) => value }));
vi.mock("@multica/core/triage", async original => ({
  ...await original<typeof import("@multica/core/triage")>(),
  useTriageAction: () => ({ mutateAsync: state.mutate, isPending: false }),
}));

const agent = { id: "agent", workspace_id: "ws", name: "Manual assistant", owner_id: "user", archived_at: null,
  runtime_id: "runtime", runtime_bound: true, runtime_availability: "online", permission_mode: "private" } as Agent;
const squadA = { id: "squad-a", workspace_id: "ws", name: "Project A squad", leader_id: "agent", archived_at: null } as Squad;
const squadB = { ...squadA, id: "squad-b", name: "Project B squad" };
const projectA = { id: "project-a", workspace_id: "ws", title: "Project A", execution_squads: [{ state: "configured", squad_id: "squad-a" }] } as Project;
const projectB = { ...projectA, id: "project-b", title: "Project B", execution_squads: [{ state: "configured", squad_id: "squad-b" }] } as Project;
const item = { issue: { id: "issue", workspace_id: "ws", identifier: "MUL-1", title: "Pending work", revision: 1, admission_status: "pending", priority: "high" },
  candidate_project_id: "project-a", candidate_assignee_type: "member", candidate_assignee_id: "user", reviewer_id: null } as TriageItem;
const settings: TriageSettings = { supported: true, enabled: true, acceptance_status: "todo", require_priority: false,
  responsibility_mode: "none", responsibility_member_id: null, revision: 1 };
let client: QueryClient;
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}
function view(value = item) {
  return <QueryClientProvider client={client}><I18nProvider locale="en" resources={RESOURCES}>
    <TriageActionDialog wsId={state.wsId} item={value} action="accept_and_execute" settings={settings} onClose={state.close} onSuccess={state.success} />
  </I18nProvider></QueryClientProvider>;
}
function receipt() {
  return { item: { ...item, issue: { ...item.issue, admission_status: "accepted" } },
    action: { id: "action", action: "accept", execution_status: "not_requested", task_id: null } };
}
beforeEach(() => {
  vi.clearAllMocks(); state.wsId = "ws";
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, gcTime: Infinity } } });
  vi.mocked(api.listMembers).mockResolvedValue([{ id: "membership", user_id: "user", workspace_id: "ws", name: "Reviewer", role: "member" } as MemberWithUser]);
  vi.mocked(api.listAgents).mockResolvedValue([agent]);
  vi.mocked(api.listSquads).mockResolvedValue([squadA, squadB]);
  vi.mocked(api.listRuntimes).mockResolvedValue([{ id: "runtime", workspace_id: "ws", owner_id: "user", status: "online", name: "Fixture runtime" } as AgentRuntime]);
  vi.mocked(api.listProjects).mockResolvedValue({ projects: [projectA, projectB], total: 2 });
  vi.mocked(api.getProject).mockImplementation(async id => id === "project-a" ? projectA : projectB);
  vi.mocked(api.listProjectResources).mockResolvedValue({ resources: [], total: 0 });
  vi.mocked(api.getTriageItem).mockResolvedValue(item);
  state.mutate.mockResolvedValue(receipt());
});
afterEach(() => { cleanup(); client.clear(); });

it.each(["select", "clear"] as const)("does not overwrite a user %s when the original project default response arrives late", async choice => {
  const user = userEvent.setup();
  const pending = deferred<Project>();
  vi.mocked(api.getProject).mockReturnValue(pending.promise);
  render(view());
  await waitFor(() => expect(api.getProject).toHaveBeenCalled());
  await user.click(screen.getByRole("button", { name: en.quick_confirm.executor }));
  if (choice === "select") await user.click(await screen.findByRole("option", { name: /Manual assistant/ }));
  else await user.click(await screen.findByRole("option", { name: en.quick_confirm.clear_assignment }));
  expect(state.mutate).not.toHaveBeenCalled();
  await act(async () => pending.resolve(projectA));
  await waitFor(() => expect(screen.getByRole("button", { name: en.accept_only })).toBeEnabled());
  expect(screen.getByRole("button", { name: en.quick_confirm.executor })).toHaveTextContent(choice === "select" ? "Manual assistant" : en.quick_confirm.choose_executor);
  await user.click(screen.getByRole("button", { name: en.accept_only }));
  await waitFor(() => expect(state.mutate).toHaveBeenCalledOnce());
  expect(state.mutate.mock.calls[0]![0].input.fields).toMatchObject({ project_id: "project-a",
    assignee_type: choice === "select" ? "agent" : null, assignee_id: choice === "select" ? "agent" : null });
});

it("switches A to B to A through the real project picker and preserves a later manual executor", async () => {
  const user = userEvent.setup();
  render(view());
  const executor = screen.getByRole("button", { name: en.quick_confirm.executor });
  await waitFor(() => expect(executor).toHaveTextContent("Project A squad"));
  await user.click(screen.getByRole("button", { name: en.project }));
  await user.click(await screen.findByRole("button", { name: "Project B" }));
  await waitFor(() => expect(executor).toHaveTextContent("Project B squad"));
  await user.click(screen.getByRole("button", { name: en.project }));
  await user.click(await screen.findByRole("button", { name: "Project A" }));
  await waitFor(() => expect(executor).toHaveTextContent("Project A squad"));
  await user.click(executor);
  await user.click(await screen.findByRole("option", { name: /Manual assistant/ }));
  await user.click(screen.getByRole("button", { name: en.project }));
  await user.click(await screen.findByRole("button", { name: "Project B" }));
  await waitFor(() => expect(screen.getByRole("button", { name: en.project })).toHaveTextContent("Project B"));
  expect(executor).toHaveTextContent("Manual assistant");
  expect(state.mutate).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: en.accept_only }));
  await waitFor(() => expect(state.mutate).toHaveBeenCalledOnce());
  expect(state.mutate.mock.calls[0]![0].input.fields).toMatchObject({ project_id: "project-b", assignee_type: "agent", assignee_id: "agent" });
});
