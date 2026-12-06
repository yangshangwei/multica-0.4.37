import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import type {
  Agent,
  RuntimeDevice,
  ProjectResource,
  Squad,
  TriageItem,
  TriageSettings,
} from "@multica/core/types";
import userEvent from "@testing-library/user-event";
import { I18nProvider } from "@multica/core/i18n/react";
import { RESOURCES } from "../locales";
import en from "../locales/en/triage.json";
import { TriageActionDialog } from "./triage-action-dialog";

const state = vi.hoisted(() => ({
  agents: [] as Agent[],
  squads: [] as Squad[],
  runtimes: [] as RuntimeDevice[],
  resources: [] as ProjectResource[],
  resourceLoading: false,
  resourceError: false,
  projectSquadId: null as string | null,
  mutate: vi.fn(),
}));
vi.mock("@multica/core/auth", () => ({ useAuthStore: (selector: (state: { user: { id: string } }) => unknown) => selector({ user: { id: "user-1" } }) }));
vi.mock("@multica/core/hooks", () => ({ useWorkspaceId: () => "ws" }));
vi.mock("../issues/utils/status-label", () => ({ useStatusLabel: () => (value: string) => value }));
vi.mock("@multica/core/paths", () => ({
  useCurrentWorkspace: () => ({ slug: "acme" }),
  useWorkspacePaths: () => ({ issueDetail: (id: string) => `/acme/issues/${id}` }),
}));
vi.mock("@multica/core/permissions", async (original) => ({
  ...(await original<typeof import("@multica/core/permissions")>()),
  useCurrentMember: () => ({
    userId: "user-1",
    role: "member",
    isLoading: false,
  }),
}));
vi.mock("@multica/core/triage", async (original) => ({
  ...(await original<typeof import("@multica/core/triage")>()),
  useTriageAction: () => ({ mutateAsync: state.mutate, isPending: false }),
}));
vi.mock("@tanstack/react-query", async (original) => ({
  ...(await original<typeof import("@tanstack/react-query")>()),
  useQuery: ({
    queryKey,
    enabled,
  }: {
    queryKey: readonly unknown[];
    enabled?: boolean;
  }) => {
    if (enabled === false)
      return {
        data: undefined,
        isPending: true,
        isFetching: false,
        refetch: vi.fn(),
      };
    const key = queryKey.join("/");
    if (key.endsWith("resources"))
      return {
        data: state.resourceLoading ? undefined : state.resources,
        isPending: state.resourceLoading,
        isSuccess: !state.resourceLoading && !state.resourceError,
        isError: state.resourceError,
        refetch: vi.fn(),
      };
    if (key.endsWith("members")) return { data: [{ user_id: "user-1", workspace_id: "ws", role: "member", name: "Reviewer" }], isSuccess: true, refetch: vi.fn() };
    if (key.startsWith("projects/") && key.endsWith("list")) return { data: [{ id: "project-1", workspace_id: "ws", title: "Release project" }], isSuccess: true, refetch: vi.fn() };
    if (key.startsWith("projects/"))
      return {
        data: { id: "project-1", workspace_id: "ws", title: "Release project", execution_squads: state.projectSquadId ? [{ state: "configured", squad_id: state.projectSquadId }] : [] },
        isSuccess: true,
        refetch: vi.fn(),
      };
    if (key.startsWith("runtimes/"))
      return { data: state.runtimes, isSuccess: true, refetch: vi.fn() };
    if (key.endsWith("agents"))
      return { data: state.agents, isSuccess: true, refetch: vi.fn() };
    if (key.endsWith("squads"))
      return { data: state.squads, isSuccess: true, refetch: vi.fn() };
    return { refetch: vi.fn() };
  },
}));
vi.mock("../modals/issue-picker-modal", () => ({
  IssuePickerModal: () => null,
}));
vi.mock("./triage-fields", () => ({
  TriageField: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  ReviewerSelect: () => null,
  TriageFieldsEditor: () => null,
}));
const item = {
  issue: {
    id: "issue-1",
    identifier: "MUL-1",
    title: "Pending task",
    revision: 7,
    admission_status: "pending",
    priority: "high",
  },
  candidate_project_id: "project-1",
  candidate_assignee_id: "agent-1",
  candidate_assignee_type: "agent",
  reviewer_id: null,
} as TriageItem;
const settings: TriageSettings = {
  supported: true,
  enabled: true,
  acceptance_status: "todo",
  require_priority: true,
  responsibility_mode: "none",
  responsibility_member_id: null,
  revision: 1,
};
function renderDialog(override: Partial<TriageItem> = {}) {
  return render(
    <I18nProvider locale="en" resources={RESOURCES}><TriageActionDialog
      wsId="ws"
      item={{ ...item, ...override }}
      action="accept_and_execute"
      settings={settings}
      onClose={vi.fn()}
      onSuccess={vi.fn()}
    /></I18nProvider>,
  );
}
beforeEach(() => {
  state.mutate.mockReset();
  state.resourceLoading = false;
  state.resourceError = false;
  state.projectSquadId = null;
  state.squads = [];
  state.agents = [
    {
      id: "agent-1",
      workspace_id: "ws",
      name: "Release agent",
      runtime_id: "runtime-1",
      archived_at: null,
      owner_id: "user-2",
      permission_mode: "public_to",
      invocation_targets: [{ target_type: "workspace", target_id: null }],
      runtime_availability: "online",
    } as Agent,
  ];
  state.runtimes = [
    {
      id: "runtime-1",
      workspace_id: "ws",
      name: "Build machine",
      custom_name: null,
      provider: "codex",
      status: "online",
      owner_id: "user-2",
      visibility: "private",
      daemon_id: "daemon-1",
      metadata: {},
    } as RuntimeDevice,
  ];
  state.resources = [
    {
      id: "resource-1",
      workspace_id: "ws",
      project_id: "project-1",
      resource_type: "github_repo",
      label: "Main repository",
      resource_ref: { url: "https://github.com/acme/release", ref: "main" },
    } as ProjectResource,
  ];
});
it("shows the named executor, runtime, project and resources without executing or changing pending admission", () => {
  renderDialog();
  expect(screen.queryByText(en.accept_hint)).not.toBeInTheDocument();
  expect(screen.getByText(en.immediate_submit_hint)).toBeVisible();
  expect(screen.getAllByText("Release agent").at(-1)).toBeVisible();
  expect(screen.getAllByText("Release project").at(-1)).toBeVisible();
  expect(screen.getByText("Main repository")).toBeVisible();
  expect(screen.getByText(/https:\/\/github.com\/acme\/release/)).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Accept and execute" }),
  ).toBeEnabled();
  expect(state.mutate).not.toHaveBeenCalled();
});
it("blocks confirmation when invocation is denied even if the runtime is online", () => {
  state.agents[0]!.permission_mode = "private";
  renderDialog();
  const confirm = screen.getByRole("button", { name: "Accept and execute" });
  expect(confirm).toBeDisabled();
  fireEvent.click(confirm);
  expect(state.mutate).not.toHaveBeenCalled();
});
it.each(["offline", "missing", "loading", "error"])(
  "blocks confirmation for unavailable or unresolved prerequisites: %s",
  (failure) => {
    if (failure === "offline") state.runtimes[0]!.status = "offline";
    if (failure === "missing") state.agents = [];
    if (failure === "loading") state.resourceLoading = true;
    if (failure === "error") state.resourceError = true;
    renderDialog();
    expect(
      screen.getByRole("button", { name: "Accept and execute" }),
    ).toBeDisabled();
    expect(state.mutate).not.toHaveBeenCalled();
  },
);

it("uses the selected squad's leader for invocation and execution confirmation", () => {
  state.squads = [
    {
      id: "squad-1",
      workspace_id: "ws",
      name: "Release squad",
      leader_id: "agent-1",
      archived_at: null,
    } as Squad,
  ];
  renderDialog({
    candidate_assignee_type: "squad",
    candidate_assignee_id: "squad-1",
  });
  expect(screen.queryByText(en.accept_hint)).not.toBeInTheDocument();
  expect(screen.getByText(en.immediate_submit_hint)).toBeVisible();
  expect(screen.getAllByText("Release agent").at(-1)).toBeVisible();
  expect(screen.getByText("Leader of Release squad")).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Accept and execute" }),
  ).toBeEnabled();
});
it("uses coarse availability for a hidden runtime without requiring runtime binding permission", () => {
  state.runtimes = [];
  renderDialog();
  expect(screen.getByText("Runtime managed by the agent owner")).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Accept and execute" }),
  ).toBeEnabled();
  expect(state.mutate).not.toHaveBeenCalled();
});

// Readiness boundary matrices live in core/triage/execution-context.test.tsx.
// This regression keeps the real executor picker and verifies the actual decision payload.
it("selects a legal offline AI through the real picker and only accepts that complete identity", async () => {
  const user = userEvent.setup();
  state.agents.push({ ...state.agents[0]!, id: "agent-2", name: "Offline assistant", runtime_id: "", runtime_availability: "offline" });
  state.mutate.mockResolvedValue({ item: { ...item, issue: { ...item.issue, admission_status: "accepted" } },
    action: { id: "action-1", issue_id: item.issue.id, action: "accept", execution_status: "not_requested", task_id: null } });
  renderDialog();
  await user.click(screen.getByRole("button", { name: en.quick_confirm.executor }));
  await user.click(await screen.findByRole("option", { name: /Offline assistant/ }));
  expect(state.mutate).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: en.accept_and_execute })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: en.accept_only }));
  await waitFor(() => expect(state.mutate).toHaveBeenCalledOnce());
  expect(state.mutate.mock.calls[0]![0].input).toMatchObject({ action: "accept", fields: { assignee_type: "agent", assignee_id: "agent-2" } });
});

it("brings the checked project default into a member draft without submitting and saves it on only-accept", async () => {
  const user = userEvent.setup();
  state.projectSquadId = "squad-1";
  state.squads = [{ id: "squad-1", workspace_id: "ws", name: "Delivery squad", leader_id: "agent-1", archived_at: null } as Squad];
  state.mutate.mockResolvedValue({ item: { ...item, issue: { ...item.issue, admission_status: "accepted" } },
    action: { id: "action-1", action: "accept", execution_status: "not_requested", task_id: null } });
  renderDialog({ candidate_assignee_type: "member", candidate_assignee_id: "user-1" });
  expect(await screen.findByText(en.quick_confirm.reassign.replace("{{member}}", "Reviewer").replace("{{executor}}", "Delivery squad"))).toBeVisible();
  expect(screen.getByRole("button", { name: en.quick_confirm.executor })).toHaveTextContent("Delivery squad");
  expect(state.mutate).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: en.accept_only }));
  await waitFor(() => expect(state.mutate).toHaveBeenCalledOnce());
  expect(state.mutate.mock.calls[0]![0].input).toMatchObject({ action: "accept", fields: { assignee_type: "squad", assignee_id: "squad-1" } });
});
