import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@multica/core/api";
import type { TriageItem, TriageSettings } from "@multica/core/triage";
import en from "../locales/en/triage.json";
import { TriageActionDialog } from "./triage-action-dialog";

const { mutate, close, success, state } = vi.hoisted(() => ({
  state: { canExecute: true, selectedAssignment: "valid", projectAssignment: "valid", refetch: vi.fn() },
  mutate: vi.fn(),
  close: vi.fn(),
  success: vi.fn(),
}));
vi.mock("../i18n", () => ({
  useT: () => ({
    t: (selector: (value: typeof en) => string) => selector(en),
    i18n: { language: "en" },
  }),
}));
vi.mock("@multica/core/paths", () => ({
  useCurrentWorkspace: () => ({ slug: "acme" }),
  useWorkspacePaths: () => ({ issueDetail: (id: string) => `/acme/issues/${id}` }),
}));
vi.mock("@tanstack/react-query", async (original) => ({
  ...(await original<typeof import("@tanstack/react-query")>()),
  useQuery: () => ({ refetch: state.refetch }),
}));
vi.mock("@multica/core/triage", async (original) => ({
  ...(await original<typeof import("@multica/core/triage")>()),
  useTriageAction: () => ({ mutateAsync: mutate, isPending: false }),
  useTriageExecutionContext: () => ({ ...state, proposal: null }),
}));
vi.mock("../navigation", () => ({ AppLink: (props: React.AnchorHTMLAttributes<HTMLAnchorElement>) => <a {...props} /> }));
vi.mock("./triage-execute-form", () => ({
  TriageExecuteForm: ({ disabled }: { disabled: boolean }) => <button disabled={disabled}>Execution fields</button>,
}));
vi.mock("./triage-execution-preview", () => ({
  useTriageExecutionPrerequisites: () => ({ canExecute: false }),
  TriageExecutionSummary: () => null,
}));
vi.mock("./triage-fields", () => ({
  TriageField: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  ReviewerSelect: () => null,
  TriageFieldsEditor: () => <div>Acceptance fields</div>,
}));

const item = {
  issue: {
    id: "issue-1",
    identifier: "MUL-1",
    title: "Pending task",
    revision: 7,
    admission_status: "pending",
    priority: "none",
  },
  candidate_project_id: null,
  candidate_assignee_id: null,
  candidate_assignee_type: null,
  reviewer_id: null,
} as TriageItem;
const settings: TriageSettings = {
  supported: true,
  enabled: true,
  acceptance_status: "backlog",
  require_priority: true,
  responsibility_mode: "none",
  responsibility_member_id: null,
  revision: 1,
};

beforeEach(() => {
  vi.clearAllMocks();
  state.canExecute = true;
  state.selectedAssignment = "valid";
  state.projectAssignment = "valid";
});

describe("triage decision dialog", () => {
  it("keeps the reason and request identity after a failed decision, then closes only on success", async () => {
    mutate
      .mockRejectedValueOnce(new Error("Network unavailable"))
      .mockResolvedValueOnce({ item, action: { id: "action-1" } });
    render(
      <TriageActionDialog
        wsId="ws-1"
        item={item}
        action="reject"
        settings={settings}
        onClose={close}
        onSuccess={success}
      />,
    );
    fireEvent.change(screen.getByRole("textbox", { name: "Reason" }), {
      target: { value: "Needs more context" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    await screen.findByText("Network unavailable");
    expect(screen.queryByText(en.refresh_conflict)).not.toBeInTheDocument();
    expect(close).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox", { name: "Reason" })).toHaveValue(
      "Needs more context",
    );
    const first = mutate.mock.calls[0]![0];
    expect(first.input).toMatchObject({
      action: "reject",
      expected_revision: 7,
      reason: "Needs more context",
    });
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    await waitFor(() => expect(close).toHaveBeenCalledOnce());
    expect(mutate.mock.calls[1]![0].input.request_id).toBe(
      first.input.request_id,
    );
    expect(success).toHaveBeenCalledOnce();
  });
  it("does not accept without the configured priority, and never hides the form", async () => {
    render(
      <TriageActionDialog
        wsId="ws-1"
        item={item}
        action="accept"
        settings={settings}
        onClose={close}
        onSuccess={success}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Accept" }));
    expect(await screen.findByText(en.priority_required)).toBeVisible();
    expect(screen.getByText("Acceptance fields")).toBeVisible();
    expect(mutate).not.toHaveBeenCalled();
  });
  it("requires a nonblank rejection reason", () => {
    render(
      <TriageActionDialog
        wsId="ws-1"
        item={item}
        action="reject"
        settings={settings}
        onClose={close}
        onSuccess={success}
      />,
    );
    fireEvent.change(screen.getByRole("textbox", { name: "Reason" }), {
      target: { value: "   " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    expect(screen.getByText(en.reason_required)).toBeVisible();
    expect(screen.queryByText(en.refresh_conflict)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: en.refresh }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Reason" })).toHaveFocus();
    expect(mutate).not.toHaveBeenCalled();
  });
});

it("offers refresh only for an actual task revision conflict and preserves the reason", async () => {
  mutate.mockRejectedValueOnce(
    new ApiError(
      "triage item changed; refresh before deciding",
      409,
      "Conflict",
    ),
  );
  render(
    <TriageActionDialog
      wsId="ws-1"
      item={item}
      action="reject"
      settings={settings}
      onClose={close}
      onSuccess={success}
    />,
  );
  fireEvent.change(screen.getByRole("textbox", { name: "Reason" }), {
    target: { value: "Keep this reason" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Reject" }));
  expect(await screen.findByText(en.refresh_conflict)).toBeVisible();
  expect(screen.getByRole("button", { name: en.refresh })).toBeVisible();
  expect(screen.getByRole("textbox", { name: "Reason" })).toHaveValue(
    "Keep this reason",
  );
});


function executeDialog(overrides: Partial<TriageItem> = {}, wsId = "ws-1") {
  return <TriageActionDialog wsId={wsId} item={{ ...item, ...overrides }} action="accept_and_execute"
    settings={{ ...settings, require_priority: false }} onClose={close} onSuccess={success} />;
}

it("only accepts the current assignment without requiring executable runtime and shares the submit lock", async () => {
  state.canExecute = false;
  let resolve!: (value: unknown) => void;
  mutate.mockImplementation(() => new Promise(done => { resolve = done; }));
  render(executeDialog());
  const accept = screen.getByRole("button", { name: "Accept only, execute later" });
  const execute = screen.getByRole("button", { name: "Accept and execute" });
  fireEvent.click(accept);
  fireEvent.click(accept);
  fireEvent.click(execute);
  expect(mutate).toHaveBeenCalledOnce();
  expect(mutate.mock.calls[0]![0].input.action).toBe("accept");
  expect(screen.getByRole("button", { name: "Execution fields" })).toBeDisabled();
  await act(async () => resolve({ item: { ...item, issue: { ...item.issue, admission_status: "accepted" } },
    action: { id: "action-1", action: "accept", issue_id: item.issue.id, execution_status: "not_requested", task_id: null } }));
  expect(close).toHaveBeenCalledOnce();
});

it("locks an uncertain execute request and replays its exact intent even after readiness changes", async () => {
  state.canExecute = true;
  mutate.mockRejectedValueOnce(new Error("Response lost"));
  const mounted = render(executeDialog());
  fireEvent.click(screen.getByRole("button", { name: "Accept and execute" }));
  await screen.findByText("Response lost");
  const input = mutate.mock.calls[0]![0].input;
  expect(screen.getByRole("button", { name: "Accept only, execute later" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Execution fields" })).toBeDisabled();
  state.canExecute = false;
  mounted.rerender(executeDialog());
  mutate.mockResolvedValueOnce({ item: { ...item, issue: { ...item.issue, admission_status: "accepted" } },
    action: { id: "action-1", issue_id: item.issue.id, action: "accept_and_execute", execution_status: "queued", task_id: "task-1" } });
  fireEvent.click(screen.getByRole("button", { name: "Check original request" }));
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(mutate.mock.calls[1]![0].input).toEqual(input);
});

it("ignores the prior session's result after the dialog switches tasks", async () => {
  state.canExecute = true;
  let resolve!: (value: unknown) => void;
  mutate.mockImplementation(() => new Promise(done => { resolve = done; }));
  const mounted = render(executeDialog());
  fireEvent.click(screen.getByRole("button", { name: "Accept only, execute later" }));
  mounted.rerender(executeDialog({ issue: { ...item.issue, id: "issue-2", title: "New pending task" } }));
  await act(async () => resolve({ item: { ...item, issue: { ...item.issue, admission_status: "accepted" } },
    action: { id: "action-1", issue_id: item.issue.id, action: "accept", execution_status: "not_requested" } }));
  expect(close).not.toHaveBeenCalled();
  expect(success).not.toHaveBeenCalled();
  expect(screen.getByText(/New pending task/)).toBeVisible();
});


it("creates a new intention when a known rejection is followed by the other acceptance action", async () => {
  mutate.mockRejectedValueOnce(new ApiError("priority rejected", 400, "Bad Request"));
  render(executeDialog());
  fireEvent.click(screen.getByRole("button", { name: en.accept_and_execute }));
  await screen.findByText("priority rejected");
  const first = mutate.mock.calls[0]![0].input;
  mutate.mockResolvedValueOnce({ item: { ...item, issue: { ...item.issue, admission_status: "accepted" } },
    action: { id: "action-2", action: "accept", execution_status: "not_requested", task_id: null } });
  fireEvent.click(screen.getByRole("button", { name: en.accept_only }));
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(mutate.mock.calls[1]![0].input.action).toBe("accept");
  expect(mutate.mock.calls[1]![0].input.request_id).not.toBe(first.request_id);
});

it("keeps an unknown accepted receipt locked for original-request reconciliation", async () => {
  mutate.mockResolvedValueOnce({ item: { ...item, issue: { ...item.issue, admission_status: "accepted" } },
    action: { id: "action-1", action: "accept_and_execute", execution_status: "future_status", task_id: null } });
  render(executeDialog());
  fireEvent.click(screen.getByRole("button", { name: en.accept_and_execute }));
  expect(await screen.findByRole("button", { name: en.retry_original_request })).toBeEnabled();
  expect(screen.getByRole("button", { name: en.accept_only })).toBeDisabled();
  expect(close).not.toHaveBeenCalled();
  expect(success).not.toHaveBeenCalled();
});

it("does not accept again after conflict refresh discovers an already accepted task", async () => {
  mutate.mockRejectedValueOnce(new ApiError("triage item changed; refresh before deciding", 409, "Conflict"));
  state.refetch.mockResolvedValue({ isSuccess: true, fetchStatus: "idle", data: { ...item, issue: { ...item.issue, workspace_id: "ws-1", admission_status: "accepted", revision: 9 } } });
  render(executeDialog());
  fireEvent.click(screen.getByRole("button", { name: en.accept_only }));
  await screen.findByText(en.refresh_conflict);
  fireEvent.click(screen.getByRole("button", { name: en.refresh }));
  expect(await screen.findByText(en.already_processed)).toBeVisible();
  expect(screen.getByRole("button", { name: en.accept_only })).toBeDisabled();
  expect(screen.getByRole("button", { name: en.accept_and_execute })).toBeDisabled();
  expect(screen.getByRole("link", { name: en.open_task })).toHaveAttribute("href", "/acme/issues/issue-1");
  expect(mutate).toHaveBeenCalledOnce();
});

it("does not unlock another decision when reconciliation loses access", async () => {
  mutate.mockRejectedValueOnce(new Error("Response lost"));
  render(executeDialog());
  fireEvent.click(screen.getByRole("button", { name: en.accept_and_execute }));
  await screen.findByText("Response lost");
  mutate.mockRejectedValueOnce(new ApiError("Access revoked", 403, "Forbidden"));
  fireEvent.click(screen.getByRole("button", { name: en.retry_original_request }));
  await screen.findByText("Access revoked");
  expect(screen.getByRole("button", { name: en.accept_only })).toBeDisabled();
  expect(screen.getByRole("button", { name: en.retry_original_request })).toBeEnabled();
  expect(mutate.mock.calls[1]![0].input).toEqual(mutate.mock.calls[0]![0].input);
});

it("locks revision reconciliation before another acceptance can replace its intention", async () => {
  mutate.mockRejectedValueOnce(new ApiError("triage item changed; refresh before deciding", 409, "Conflict"));
  let resolve!: (value: unknown) => void;
  state.refetch.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  render(executeDialog());
  fireEvent.click(screen.getByRole("button", { name: en.accept_only }));
  await screen.findByText(en.refresh_conflict);
  const accept = screen.getByRole("button", { name: en.accept_only });
  fireEvent.click(screen.getByRole("button", { name: en.refresh }));
  fireEvent.click(accept);
  expect(mutate).toHaveBeenCalledOnce();
  expect(accept).toBeDisabled();
  expect(screen.getByRole("button", { name: "Execution fields" })).toBeDisabled();
  await act(async () => resolve({ isSuccess: true, fetchStatus: "idle", data: { ...item, issue: { ...item.issue, workspace_id: "ws-1", revision: 8 } } }));
  mutate.mockRejectedValueOnce(new Error("Response lost"));
  fireEvent.click(screen.getByRole("button", { name: en.accept_only }));
  await screen.findByText("Response lost");
  const input = mutate.mock.calls[1]![0].input;
  expect(input.expected_revision).toBe(8);
  mutate.mockResolvedValueOnce({ item: { ...item, issue: { ...item.issue, admission_status: "accepted" } },
    action: { id: "action-2", action: "accept", execution_status: "not_requested", task_id: null } });
  fireEvent.click(screen.getByRole("button", { name: en.retry_original_request }));
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(mutate.mock.calls[2]![0].input).toEqual(input);
});

it("keeps revision conflict recovery when a failed refresh retains stale data", async () => {
  mutate.mockRejectedValueOnce(new ApiError("triage item changed; refresh before deciding", 409, "Conflict"));
  state.refetch.mockResolvedValueOnce({ isError: true, isSuccess: false, error: new Error("Refresh unavailable"),
    data: { ...item, issue: { ...item.issue, workspace_id: "ws-1", revision: 8 } } });
  render(executeDialog());
  fireEvent.click(screen.getByRole("button", { name: en.accept_only }));
  await screen.findByText(en.refresh_conflict);
  fireEvent.click(screen.getByRole("button", { name: en.refresh }));
  expect(await screen.findByText("Refresh unavailable")).toBeVisible();
  expect(screen.getByRole("button", { name: en.refresh })).toBeEnabled();
  expect(screen.getByText(en.refresh_conflict)).toBeVisible();
  mutate.mockRejectedValueOnce(new ApiError("Still changed", 409, "Conflict"));
  fireEvent.click(screen.getByRole("button", { name: en.accept_only }));
  await screen.findByText("Still changed");
  expect(mutate.mock.calls[1]![0].input.expected_revision).toBe(7);
});

it("isolates an old acceptance callback when the same task ID is opened in another workspace", async () => {
  let resolve!: (value: unknown) => void;
  mutate.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  const mounted = render(executeDialog());
  fireEvent.click(screen.getByRole("button", { name: en.accept_only }));
  mounted.rerender(executeDialog({ issue: { ...item.issue, workspace_id: "ws-2", title: "Other workspace draft" } }, "ws-2"));
  fireEvent.change(screen.getByRole("textbox", { name: en.triage_note_optional }), { target: { value: "Keep the new draft" } });
  await act(async () => resolve({ item: { ...item, issue: { ...item.issue, admission_status: "accepted" } },
    action: { id: "action-1", action: "accept", execution_status: "not_requested", task_id: null } }));
  expect(close).not.toHaveBeenCalled();
  expect(success).not.toHaveBeenCalled();
  expect(screen.getByRole("textbox", { name: en.triage_note_optional })).toHaveValue("Keep the new draft");
  expect(screen.getByRole("button", { name: en.accept_only })).toBeEnabled();
});
