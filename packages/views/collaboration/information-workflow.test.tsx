import { withHumanDeliveryContract } from "@multica/core/collaboration/test-fixtures";
import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiClient, setApiInstance } from "@multica/core/api";
import { collaborationScope, parseCollaborationIssue, prepareCollaborationAction, readCollaborationDrafts, saveCollaborationDraft } from "@multica/core/collaboration";
import { collaborationIssueFixture } from "@multica/core/collaboration/test-fixtures";
import { renderWithI18n } from "../test/i18n";
import { CollaborationWorkflow } from "./workflow";

// Core information-schema/action tests own malformed data and original-key
// recovery matrices. This suite owns accessible shared form wiring.
vi.mock("../rich-content", () => ({ RichContent: ({ content }: { content: string }) => <p>{content}</p> }));
const actor = collaborationIssueFixture.creator.user_id;
const recipient = "00000000-0000-4000-8000-000000000002";
const repairId = "00000000-0000-4000-8000-000000000003";
vi.mock("@multica/core/auth", () => ({ useAuthStore: { getState: () => ({ user: { id: "00000000-0000-4000-8000-000000000001" } }) } }));
const clients: QueryClient[] = [];
afterEach(() => { clients.splice(0).forEach((client) => client.clear()); localStorage.clear(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const json = (data: unknown) => new Response(JSON.stringify(data));
const context = { protocol_version: 1, context_version: "a".repeat(64), active_request_id: null,
  historical_origin: null, pending_submission: null, human_selection_allowed: true };
function informationIssue(repair: boolean, patch: Record<string, unknown> = {}) {
  const value = parseCollaborationIssue({ ...collaborationIssueFixture, status: repair ? "blocked" : "in_progress", status_category: repair ? "blocked" : "in_progress",
    write_context: { participant_epoch: "2", account_epoch: "3" },
    capabilities: { ...collaborationIssueFixture.capabilities, complete: false, submit_acceptance: false,
      request_information: !repair, transfer: !repair, change_status: !repair },
    information_workflow: { protocol_version: 1, managed: true, context_version: context.context_version, active_request_id: null, record_state: "none",
      actions: { request: { available: !repair, code: repair ? "information_repair_required" : null },
        return: { available: false, code: "information_request_not_active" }, repair: { available: repair, code: repair ? null : "information_repair_not_applicable" } } }, ...patch });
  if (!value) throw new Error("Invalid shared information fixture");
  return value;
}
function mount(repair: boolean, issue = informationIssue(repair), embedded = false) {
  setApiInstance(new ApiClient("https://server.example"));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); clients.push(client);
  return renderWithI18n(<QueryClientProvider client={client}><CollaborationWorkflow scope={collaborationScope(actor)} issue={issue} embedded={embedded} /></QueryClientProvider>);
}
async function selectRecipient(user: ReturnType<typeof userEvent.setup>, form: HTMLElement) {
  await user.click(within(form).getByRole("button", { name: "Recipient" }));
  await user.click(await screen.findByRole("option", { name: new RegExp(recipient) }));
}
function recipientPage() { return { issue_id: collaborationIssueFixture.id, source_workspace_id: collaborationIssueFixture.source_workspace.id,
  scope: "related", source_member: false, recent: [], next_cursor: null,
  recipients: [{ user_id: recipient, name: "Information recipient", avatar_url: "", external: null }] }; }

it("requires the managed information fields and submits the selected local time as an instant", async () => {
  const fetch = vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    if (url.pathname.endsWith("status-options")) return json({ action: "request_information", status_options_version: "b".repeat(64), default_status: "blocked", options: [{ key: "blocked", name: "Blocked", category: "blocked" }] });
    if (url.pathname.endsWith("recipients/search")) return json(recipientPage());
    if (url.pathname.endsWith("handoffs") && init?.method === "POST") return json({ code: "information_requested", collaboration_revision: "9007199254740994" });
    throw new Error(`Unexpected shared test path ${url.pathname}`);
  }); vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  mount(false); const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Request information" }));
  const form = screen.getByRole("form", { name: "Request information" });
  const confirm = within(form).getByRole("button", { name: "Send information request" });
  fireEvent.change(within(form).getByLabelText("Reason"), { target: { value: "Need the original receipt" } });
  await selectRecipient(user, form);
  expect(confirm).toBeDisabled();
  fireEvent.change(within(form).getByLabelText("Unblock condition"), { target: { value: "Verify the original receipt" } });
  expect(confirm).toBeDisabled();
  const estimate = within(form).getByLabelText("Estimated resolution time");
  expect(estimate).toHaveAttribute("type", "datetime-local");
  fireEvent.change(estimate, { target: { value: "2026-11-20T18:00" } });
  await waitFor(() => expect(confirm).toBeEnabled());
  fireEvent.change(estimate, { target: { value: "" } });
  expect(confirm).toBeDisabled();
  fireEvent.change(estimate, { target: { value: "2026-11-20T18:00" } });
  await waitFor(() => expect(confirm).toBeEnabled());
  await user.click(confirm);
  await screen.findByText("Action confirmed.");
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  const writes = fetch.mock.calls.filter(([url, init]) => init?.method === "POST" && new URL(url).pathname.endsWith("/handoffs"));
  expect(writes).toHaveLength(1);
  expect(JSON.parse(String(writes[0]?.[1]?.body))).toMatchObject({ purpose: "information", target_user_id: recipient, note: "Need the original receipt",
    unblock_condition: "Verify the original receipt", estimated_resolution_at: new Date(2026, 10, 20, 18, 0).toISOString() });
});

it.each([false, true])("keeps restored distinct condition and zoned estimate unchanged: managed=%s", async managed => {
  const originalEstimate = "2026-11-20T18:00:30.123456+08:00";
  const fetch = vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    if (url.pathname.endsWith("status-options")) return json({ action: "request_information", status_options_version: "b".repeat(64), default_status: "blocked", options: [{ key: "blocked", name: "Blocked", category: "blocked" }] });
    if (url.pathname.includes("/operations/")) return json({ status: 409, code: "information_context_changed", collaboration_revision: "9007199254740994" });
    if (url.pathname.endsWith("handoffs") && init?.method === "POST") return json({ code: "information_requested", collaboration_revision: "9007199254740995" });
    throw new Error(`Unexpected restored estimate test path ${url.pathname}`);
  });
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  setApiInstance(new ApiClient("https://server.example"));
  const issue = informationIssue(false, managed ? {} : { information_workflow: undefined });
  saveCollaborationDraft(prepareCollaborationAction(collaborationScope(actor), issue, "00000000-0000-4000-8000-000000000008", {
    action: "request_information", targetUserId: issue.handler.user_id, expectedStatus: "blocked", statusOptionsVersion: "b".repeat(64),
    note: "Keep the original request", unblockCondition: "Verify the original receipt", estimatedResolutionAt: originalEstimate,
  }));
  mount(false, issue);
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Check original result" }));
  const form = await screen.findByRole("form", { name: "Request information" });
  expect(within(form).getByLabelText("Estimated resolution time")).toHaveAttribute("type", "datetime-local");
  expect(within(form).getByLabelText("Unblock condition")).toHaveValue("Verify the original receipt");
  expect(within(form).getByLabelText("Reason")).toHaveValue("Keep the original request");
  const confirm = within(form).getByRole("button", { name: "Send information request" });
  await waitFor(() => expect(confirm).toBeEnabled());
  await user.click(confirm);
  await screen.findByText("Action confirmed.");
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  const writes = fetch.mock.calls.filter(([url, init]) => init?.method === "POST" && new URL(url).pathname.endsWith("/handoffs"));
  expect(writes).toHaveLength(1);
  expect(JSON.parse(String(writes[0]?.[1]?.body))).toMatchObject({ note: "Keep the original request", unblock_condition: "Verify the original receipt", estimated_resolution_at: originalEstimate });
});

it("requires explicit repair basis, status and recipient before one atomic repair", async () => {
  const fetch = vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    if (url.pathname.endsWith("status-options")) return json({ action: "repair_information", status_options_version: "b".repeat(64), default_status: "",
      options: [{ key: "todo", name: "To do", category: "todo" }], information_repair_context: context });
    if (url.pathname.endsWith("recipients/search")) return json(recipientPage());
    if (url.pathname.endsWith("handoffs") && init?.method === "POST") return json({ code: "information_repaired", collaboration_revision: "9007199254740994",
      information_repair_confirmation: { repair_handoff_id: repairId, prior_active_request_id: null, status: "todo", handler_user_id: recipient, superseded_count: "0" } });
    throw new Error(`Unexpected shared test path ${url.pathname}`);
  }); vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  mount(true); const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Repair information block" }));
  const form = screen.getByRole("form", { name: "Repair information block" });
  const status = within(form).getByRole("combobox", { name: "Status" });
  await waitFor(() => expect(status).toHaveTextContent("Choose a restoration status"));
  fireEvent.change(within(form).getByLabelText("Repair reason"), { target: { value: "Restore an available handler" } });
  await selectRecipient(user, form);
  const confirm = within(form).getByRole("button", { name: "Confirm" });
  expect(confirm).toBeDisabled();
  await user.click(status);
  await user.click(await screen.findByRole("option", { name: "Todo" }));
  expect(confirm).toBeDisabled();
  await user.click(within(form).getByRole("radio", { name: "Choose a working status" }));
  await waitFor(() => expect(confirm).toBeEnabled());
  await user.click(confirm);
  await screen.findByText("Action confirmed.");
  const writes = fetch.mock.calls.filter(([url, init]) => init?.method === "POST" && new URL(url).pathname.endsWith("/handoffs"));
  expect(writes).toHaveLength(1);
  expect(new URL(writes[0]![0]).pathname).toMatch(/\/handoffs$/);
  expect(JSON.parse(String(writes[0]?.[1]?.body))).toMatchObject({ purpose: "information_repair", expected_status: "todo", target_user_id: recipient,
    information_repair: { context_version: context.context_version, active_request_id: null, basis: { kind: "human_selected" } } });
  expect(fetch.mock.calls.some(([url]) => /commands|resume|acceptance-submissions/.test(new URL(url).pathname))).toBe(false);
});

it("wires pending repair with closed generic capabilities to one explicit creator and submission", async () => {
  const submissionId = "00000000-0000-4000-8000-000000000006";
  const submissionEventId = "00000000-0000-4000-8000-000000000007";
  const submission = { id: submissionId, issue_id: collaborationIssueFixture.id, event_seq: "1", lifecycle_epoch: "1",
    author_user_id: recipient, author: null, created_at: "2026-11-18T08:00:00Z", result: "Retained result", basis: "Retained basis",
    attachment_ids: [], source_comment_id: null, evidence_state: "available", decision: null };
  const pendingContext = { ...context, human_selection_allowed: false,
    pending_submission: { submission_id: submissionId, submission_event_id: submissionEventId, creator_user_id: actor } };
  const fetch = vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    if (url.pathname.endsWith("status-options")) return json({ action: "repair_information", status_options_version: "b".repeat(64), default_status: "",
      options: [{ key: "in_review", name: "In review", category: "in_review" }], information_repair_context: pendingContext });
    if (url.pathname.endsWith("handoffs") && init?.method === "POST") return json({ code: "information_repaired", collaboration_revision: "9007199254740994",
      information_repair_confirmation: { repair_handoff_id: repairId, prior_active_request_id: null, status: "in_review", handler_user_id: actor, superseded_count: "0" } });
    throw new Error(`Unexpected pending repair test path ${url.pathname}`);
  }); vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  const pending = informationIssue(true, { delivery: { current: submission, latest: submission, has_history: true } });
  mount(true, pending); const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Repair information block" }));
  const form = screen.getByRole("form", { name: "Repair information block" });
  fireEvent.change(within(form).getByLabelText("Repair reason"), { target: { value: "Restore the exact pending submission" } });
  await user.click(within(form).getByRole("radio", { name: new RegExp("Restore this pending submission") }));
  await user.click(within(form).getByRole("combobox", { name: "Status" }));
  await user.click(await screen.findByRole("option", { name: "In review" }));
  const confirm = within(form).getByRole("button", { name: "Confirm" });
  expect(confirm).toBeDisabled();
  await user.click(within(form).getByRole("button", { name: "Use the creator" }));
  await waitFor(() => expect(confirm).toBeEnabled());
  await user.click(confirm);
  await screen.findByText("Action confirmed.");
  const writes = fetch.mock.calls.filter(([url, init]) => new URL(url).pathname.endsWith("/handoffs") && init?.method === "POST");
  expect(writes).toHaveLength(1);
  expect(JSON.parse(String(writes[0]?.[1]?.body))).toMatchObject({ purpose: "information_repair", target_user_id: actor, expected_status: "in_review",
    information_repair: { context_version: context.context_version, active_request_id: null,
      basis: { kind: "pending_submission", submission_id: submissionId, submission_event_id: submissionEventId } } });
  expect(pending.delivery?.current).toEqual(submission);
  expect(fetch.mock.calls.some(([url]) => /commands|resume|acceptance-submissions/.test(new URL(url).pathname))).toBe(false);
});

it("preserves the original repair after a recovered refusal and requires an explicit creator selection for new pending context", async () => {
  const submissionId = "00000000-0000-4000-8000-000000000006";
  const submissionEventId = "00000000-0000-4000-8000-000000000007";
  const pendingContext = { ...context, context_version: "c".repeat(64), human_selection_allowed: false,
    pending_submission: { submission_id: submissionId, submission_event_id: submissionEventId, creator_user_id: actor } };
  let latest = false;
  let firstWrite = true;
  const fetch = vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    if (url.pathname.endsWith("status-options")) return json({ action: "repair_information", status_options_version: (latest ? "d" : "b").repeat(64), default_status: "",
      options: latest ? [{ key: "in_review", name: "In review", category: "in_review" }] : [{ key: "todo", name: "To do", category: "todo" }], information_repair_context: latest ? pendingContext : context });
    if (url.pathname.endsWith("recipients/search")) return json(recipientPage());
    if (url.pathname.includes("/operations/")) return json({ status: 409, code: "information_context_changed", collaboration_revision: "9007199254740994" });
    if (url.pathname.endsWith("handoffs") && init?.method === "POST") {
      if (firstWrite) { firstWrite = false; throw new TypeError("Lost original response"); }
      return json({ code: "information_repaired", collaboration_revision: "9007199254740995", information_repair_confirmation: {
        repair_handoff_id: repairId, prior_active_request_id: null, status: "in_review", handler_user_id: actor, superseded_count: "0" } });
    }
    throw new Error(`Unexpected retained repair test path ${url.pathname}`);
  }); vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  const user = userEvent.setup(); const initial = mount(true);
  await user.click(screen.getByRole("button", { name: "Repair information block" }));
  let form = screen.getByRole("form", { name: "Repair information block" });
  fireEvent.change(within(form).getByLabelText("Repair reason"), { target: { value: "Keep the original repair reason" } });
  await selectRecipient(user, form);
  await user.click(within(form).getByRole("combobox", { name: "Status" }));
  await user.click(await screen.findByRole("option", { name: "Todo" }));
  await user.click(within(form).getByRole("radio", { name: "Choose a working status" }));
  await user.click(within(form).getByRole("button", { name: "Confirm" }));
  await within(form).findByRole("button", { name: "Check original result" });
  const original = readCollaborationDrafts({ ...collaborationScope(actor), issueId: collaborationIssueFixture.id })[0];
  expect(original).toBeDefined();
  initial.unmount(); latest = true;
  const current = informationIssue(true);
  mount(true, { ...current, collaboration_revision: "9007199254740994", information_workflow: { ...current.information_workflow!, context_version: pendingContext.context_version } });
  await user.click(screen.getByRole("button", { name: "Check original result" }));
  form = await screen.findByRole("form", { name: "Repair information block" });
  await waitFor(() => expect(within(form).getByRole("combobox", { name: "Status" })).toHaveTextContent("Todo"));
  expect(within(form).getByLabelText("Repair reason")).toHaveValue("Keep the original repair reason");
  expect(within(form).getByText(context.context_version)).toBeInTheDocument();
  expect(form).toHaveTextContent(recipient);
  expect(within(form).getByRole("button", { name: "Confirm" })).toBeDisabled();
  expect(fetch.mock.calls.filter(([url, init]) => new URL(url).pathname.endsWith("/handoffs") && init?.method === "POST")).toHaveLength(1);
  expect(fetch.mock.calls.find(([url]) => new URL(url).pathname.includes("/operations/"))?.[0]).toContain(`/operations/${original!.requestId}`);
  await user.click(within(form).getByRole("button", { name: "Keep input and use current version" }));
  expect(within(form).getByRole("combobox", { name: "Status" })).toHaveTextContent("Todo");
  expect(within(form).getByLabelText("Repair reason")).toHaveValue("Keep the original repair reason");
  await user.click(within(form).getByRole("radio", { name: new RegExp("Restore this pending submission") }));
  await user.click(within(form).getByRole("combobox", { name: "Status" }));
  await user.click(await screen.findByRole("option", { name: "In review" }));
  expect(within(form).getByRole("button", { name: "Confirm" })).toBeDisabled();
  await user.click(within(form).getByRole("button", { name: "Use the creator" }));
  await waitFor(() => expect(within(form).getByRole("button", { name: "Confirm" })).toBeEnabled());
  await user.click(within(form).getByRole("button", { name: "Confirm" }));
  await screen.findByText("Action confirmed.");
  const writes = fetch.mock.calls.filter(([url, init]) => new URL(url).pathname.endsWith("/handoffs") && init?.method === "POST");
  expect(writes).toHaveLength(2);
  expect(JSON.parse(String(writes[1]?.[1]?.body))).toMatchObject({ target_user_id: actor, expected_status: "in_review", information_repair: {
    context_version: pendingContext.context_version, active_request_id: null, basis: { kind: "pending_submission", submission_id: submissionId, submission_event_id: submissionEventId } } });
});

function mockInformationForm() {
  const fetch = vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    if (url.pathname.endsWith("status-options")) return json({ action: "request_information", status_options_version: "b".repeat(64), default_status: "blocked", options: [{ key: "blocked", name: "Blocked", category: "blocked" }] });
    if (url.pathname.endsWith("recipients/search")) return json(recipientPage());
    if (url.pathname.endsWith("handoffs") && init?.method === "POST") return json({ code: "information_requested", collaboration_revision: "9007199254740994" });
    throw new Error(`Unexpected information form path ${url.pathname}`);
  });
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  return fetch;
}

it("localizes the default information status without offering an unnecessary status choice", async () => {
  mockInformationForm();
  setApiInstance(new ApiClient("https://server.example"));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); clients.push(client);
  renderWithI18n(<QueryClientProvider client={client}><CollaborationWorkflow scope={collaborationScope(actor)} issue={informationIssue(false, { information_workflow: undefined })} /></QueryClientProvider>, { locale: "zh-Hans" });
  await userEvent.click(screen.getByRole("button", { name: "请求补充信息" }));
  const form = screen.getByRole("form", { name: "请求补充信息" });
  expect(await within(form).findByText("操作后状态: 已阻塞")).toBeVisible();
  expect(within(form).queryByRole("combobox", { name: "操作后状态" })).not.toBeInTheDocument();
  expect(within(form).queryByText("Blocked")).not.toBeInTheDocument();
});

it.each([false, true])("ordinary information sends the note with optional reply time: %s", async timed => {
  const fetch = mockInformationForm();
  mount(false, informationIssue(false, { information_workflow: undefined }));
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Request information" }));
  const form = screen.getByRole("form", { name: "Request information" });
  await selectRecipient(user, form);
  const confirm = within(form).getByRole("button", { name: "Send information request" });
  expect(confirm).toBeDisabled();
  expect(within(form).getByLabelText("Information needed")).toBeRequired();
  expect(within(form).queryByLabelText("Unblock condition")).not.toBeInTheDocument();
  expect(within(form).queryByLabelText("Status after this action")).not.toBeInTheDocument();
  const time = within(form).getByLabelText("Expected reply time");
  expect(time).not.toBeVisible();
  const note = "Please provide the original receipt and its verification result.";
  fireEvent.change(within(form).getByLabelText("Information needed"), { target: { value: note } });
  expect(confirm).toBeEnabled();
  if (timed) {
    await user.click(within(form).getByText("Expected reply time (optional)"));
    expect(time).toBeVisible();
    fireEvent.change(time, { target: { value: "2026-12-02T09:00" } });
    await user.click(within(form).getByText("Expected reply time (optional)"));
    expect(time).not.toBeVisible();
    expect(time).toHaveValue("2026-12-02T09:00");
  }
  await user.click(confirm);
  await screen.findByText("Action confirmed.");
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  const writes = fetch.mock.calls.filter(([url, init]) => init?.method === "POST" && new URL(url).pathname.endsWith("/handoffs"));
  expect(writes).toHaveLength(1);
  const input = JSON.parse(String(writes[0]?.[1]?.body));
  expect(input).toMatchObject({ note, expected_status: "blocked", target_user_id: recipient });
  if (timed) expect(input).toMatchObject({ unblock_condition: note, estimated_resolution_at: new Date(2026, 11, 2, 9).toISOString() });
  else { expect(input).not.toHaveProperty("unblock_condition"); expect(input).not.toHaveProperty("estimated_resolution_at"); }
});

it("ordinary reply time validates partial input, preserves it when collapsed and allows clearing", async () => {
  mockInformationForm(); mount(false, informationIssue(false, { information_workflow: undefined })); const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Request information" }));
  const form = screen.getByRole("form", { name: "Request information" });
  await selectRecipient(user, form);
  const confirm = within(form).getByRole("button", { name: "Send information request" });
  fireEvent.change(within(form).getByLabelText("Information needed"), { target: { value: " " } });
  expect(confirm).toBeDisabled();
  fireEvent.change(within(form).getByLabelText("Information needed"), { target: { value: "Need the receipt" } });
  expect(confirm).toBeEnabled();
  await user.click(within(form).getByText("Expected reply time (optional)"));
  const time = within(form).getByLabelText("Expected reply time");
  Object.defineProperty(time, "validity", { configurable: true, value: { badInput: true } });
  fireEvent.input(time, { target: { value: "" } });
  expect(confirm).toBeDisabled(); expect(confirm).toHaveAccessibleDescription(/Expected reply time/);
  await user.click(within(form).getByText("Expected reply time (optional)"));
  expect(confirm).toBeDisabled();
  await user.click(within(form).getByText("Expected reply time (optional)"));
  Object.defineProperty(time, "validity", { configurable: true, value: { badInput: false } });
  fireEvent.change(time, { target: { value: "2026-12-02T09:00" } });
  expect(confirm).toBeEnabled();
  await user.click(within(form).getByRole("button", { name: "Clear reply time" }));
  expect(time).toHaveValue(""); expect(confirm).toBeEnabled();
  fireEvent.change(within(form).getByLabelText("Information needed"), { target: { value: "x".repeat(4097) } });
  expect(confirm).toBeDisabled();
  expect(confirm).toHaveAccessibleDescription(/Information needed/);
});

it.each(["Close", "Escape", "X", "backdrop"])("protects edited information when dismissed with %s", async method => {
  const fetch = mockInformationForm();
  mount(false); const user = userEvent.setup();
  const opener = screen.getByRole("button", { name: "Request information" });
  await user.click(opener);
  const form = screen.getByRole("form", { name: "Request information" });
  fireEvent.change(within(form).getByLabelText("Reason"), { target: { value: "Keep this unsent request" } });
  if (method === "Close") await user.click(within(form).getByRole("button", { name: "Close" }));
  else if (method === "Escape") await user.keyboard("{Escape}");
  else if (method === "X") await user.click(screen.getByRole("dialog", { name: "Request information" }).querySelector<HTMLButtonElement>("[data-slot=dialog-close]")!);
  else await user.click(document.querySelector<HTMLElement>("[data-slot=dialog-overlay]")!);
  const guard = await screen.findByRole("alertdialog", { name: "Discard this information request?" });
  const keep = within(guard).getByRole("button", { name: "Continue editing" });
  await waitFor(() => expect(keep).toHaveFocus());
  if (method === "Escape") await user.keyboard("{Escape}");
  else await user.click(keep);
  await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  expect(screen.getByRole("form", { name: "Request information" })).toBe(form);
  expect(within(form).getByLabelText("Reason")).toHaveValue("Keep this unsent request");
  await user.click(within(form).getByRole("button", { name: "Close" }));
  await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Discard and close" }));
  await waitFor(() => expect(screen.queryByRole("form", { name: "Request information" })).not.toBeInTheDocument());
  expect(fetch.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(0);
  await user.click(opener);
  expect(screen.getByLabelText("Reason")).toHaveValue("");
});

it("closes a pristine request directly but protects a recipient-only edit and partial date input", async () => {
  mockInformationForm(); mount(false); const user = userEvent.setup();
  const opener = screen.getByRole("button", { name: "Request information" });
  await user.click(opener); await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("form", { name: "Request information" })).not.toBeInTheDocument());
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  await user.click(opener);
  let form = screen.getByRole("form", { name: "Request information" });
  await selectRecipient(user, form);
  await user.click(within(form).getByRole("button", { name: "Close" }));
  await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Discard and close" }));
  await user.click(opener);
  form = screen.getByRole("form", { name: "Request information" });
  fireEvent.input(within(form).getByLabelText("Estimated resolution time"), { target: { value: "" } });
  await user.keyboard("{Escape}");
  expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
});

it.each(["issue", "account", "apiScope", "permission"])("drops private input and the discard prompt when %s changes", async kind => {
  mockInformationForm(); const initial = informationIssue(false); const view = mount(false, initial); const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Request information" }));
  fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Private unsent information" } });
  await user.keyboard("{Escape}");
  expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
  const next = kind === "issue" ? { ...initial, id: recipient } : kind === "permission" ? { ...initial, capabilities: { ...initial.capabilities, request_information: false } } : initial;
  const scope = kind === "account" ? { ...collaborationScope(actor), userId: recipient } : kind === "apiScope" ? { ...collaborationScope(actor), apiScope: "new-session" } : collaborationScope(actor);
  view.rerender(<QueryClientProvider client={clients[clients.length - 1]!}><CollaborationWorkflow scope={scope} issue={next} /></QueryClientProvider>);
  await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  expect(screen.queryByDisplayValue("Private unsent information")).not.toBeInTheDocument();
});

it("does not treat searching for a recipient as an unsent field edit", async () => {
  mockInformationForm(); mount(false); const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Request information" }));
  const form = screen.getByRole("form", { name: "Request information" });
  await user.click(within(form).getByRole("button", { name: "Recipient" }));
  await user.type(screen.getByRole("combobox"), "Information");
  await user.keyboard("{Escape}");
  await user.click(within(form).getByRole("button", { name: "Close" }));
  await waitFor(() => expect(screen.queryByRole("form", { name: "Request information" })).not.toBeInTheDocument());
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});

it("closes an unknown submitted request without claiming its retained operation is discarded", async () => {
  const fetch = mockInformationForm();
  fetch.mockImplementation(async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    if (url.pathname.endsWith("status-options")) return json({ action: "request_information", status_options_version: "b".repeat(64), default_status: "blocked", options: [{ key: "blocked", name: "Blocked", category: "blocked" }] });
    if (url.pathname.endsWith("recipients/search")) return json(recipientPage());
    if (url.pathname.endsWith("handoffs") && init?.method === "POST") throw new TypeError("Response lost");
    throw new Error(`Unexpected unknown operation path ${url.pathname}`);
  });
  mount(false); const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Request information" }));
  const form = screen.getByRole("form", { name: "Request information" });
  await selectRecipient(user, form);
  fireEvent.change(within(form).getByLabelText("Reason"), { target: { value: "Need receipt" } });
  fireEvent.change(within(form).getByLabelText("Unblock condition"), { target: { value: "Receipt verified" } });
  fireEvent.change(within(form).getByLabelText("Estimated resolution time"), { target: { value: "2026-12-02T09:00" } });
  await user.click(within(form).getByRole("button", { name: "Send information request" }));
  await within(form).findByRole("button", { name: "Check original result" });
  const scope = { ...collaborationScope(actor), issueId: collaborationIssueFixture.id };
  const original = readCollaborationDrafts(scope);
  expect(original).toHaveLength(1);
  await user.click(within(form).getByRole("button", { name: "Close" }));
  await waitFor(() => expect(screen.queryByRole("form", { name: "Request information" })).not.toBeInTheDocument());
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  expect(readCollaborationDrafts(scope)).toEqual(original);
  expect(screen.getByRole("button", { name: "Check original result" })).toBeVisible();
});

it("uses the same discard guard inside an embedded workflow", async () => {
  mockInformationForm(); mount(false, informationIssue(false), true); const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Request information" }));
  const form = screen.getByRole("form", { name: "Request information" });
  fireEvent.change(within(form).getByLabelText("Reason"), { target: { value: "Embedded unsent request" } });
  await user.click(within(form).getByRole("button", { name: "Close" }));
  const guard = await screen.findByRole("alertdialog");
  await user.click(within(guard).getByRole("button", { name: "Continue editing" }));
  expect(within(form).getByLabelText("Reason")).toHaveValue("Embedded unsent request");
  await user.click(within(form).getByRole("button", { name: "Close" }));
  await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Discard and close" }));
  await waitFor(() => expect(screen.queryByRole("form", { name: "Request information" })).not.toBeInTheDocument());
});

it("keeps ordinary status unavailable until the server options can be retried", async () => {
  const fetch = mockInformationForm(); let invalid = true;
  fetch.mockImplementation(async (input: string) => {
    const url = new URL(input);
    if (url.pathname.endsWith("status-options")) return json({ action: "request_information", status_options_version: "b".repeat(64), default_status: invalid ? "missing" : "waiting-receipt", options: [{ key: "waiting-receipt", name: "Waiting for receipt", category: "blocked" }] });
    if (url.pathname.endsWith("recipients/search")) return json(recipientPage());
    throw new Error(`Unexpected status fallback path ${url.pathname}`);
  });
  mount(false, informationIssue(false, { information_workflow: undefined })); const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Request information" }));
  const form = screen.getByRole("form", { name: "Request information" });
  await selectRecipient(user, form);
  fireEvent.change(within(form).getByLabelText("Information needed"), { target: { value: "Send receipt" } });
  const confirm = within(form).getByRole("button", { name: "Send information request" });
  expect(confirm).toBeDisabled();
  expect(within(form).getByLabelText("Status after this action")).toBeVisible();
  const retry = await within(form).findByRole("button", { name: "Refresh" });
  invalid = false; await user.click(retry);
  await waitFor(() => expect(confirm).toBeEnabled());
  expect(within(form).queryByLabelText("Status after this action")).not.toBeInTheDocument();
});

it("does not enrich a restored ordinary empty note until the user supplies it", async () => {
  const fetch = mockInformationForm();
  fetch.mockImplementation(async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    if (url.pathname.endsWith("status-options")) return json({ action: "request_information", status_options_version: "b".repeat(64), default_status: "blocked", options: [{ key: "blocked", name: "Blocked", category: "blocked" }] });
    if (url.pathname.includes("/operations/")) return json({ status: 409, code: "information_context_changed", collaboration_revision: "9007199254740994" });
    if (url.pathname.endsWith("handoffs") && init?.method === "POST") return json({ code: "information_requested", collaboration_revision: "9007199254740995" });
    throw new Error(`Unexpected empty recovery path ${url.pathname}`);
  });
  setApiInstance(new ApiClient("https://server.example"));
  const issue = informationIssue(false, { information_workflow: undefined });
  const requestId = "00000000-0000-4000-8000-000000000008";
  saveCollaborationDraft(prepareCollaborationAction(collaborationScope(actor), issue, requestId, {
    action: "request_information", targetUserId: issue.handler.user_id, expectedStatus: "blocked", statusOptionsVersion: "b".repeat(64), note: "",
  }));
  mount(false, issue); const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Check original result" }));
  const form = await screen.findByRole("form", { name: "Request information" });
  const note = within(form).getByLabelText("Information needed");
  expect(note).toHaveValue("");
  expect(within(form).getByRole("button", { name: "Send information request" })).toBeDisabled();
  expect(fetch.mock.calls.find(([url]) => new URL(url).pathname.includes("/operations/"))?.[0]).toContain(`/operations/${requestId}`);
  expect(fetch.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(0);
  fireEvent.change(note, { target: { value: "Original receipt needed" } });
  await user.click(within(form).getByRole("button", { name: "Send information request" }));
  await screen.findByText("Action confirmed.");
  const body = JSON.parse(String(fetch.mock.calls.find(([url, init]) => init?.method === "POST" && new URL(url).pathname.endsWith("/handoffs"))?.[1]?.body));
  expect(body.note).toBe("Original receipt needed");
  expect(body).not.toHaveProperty("unblock_condition"); expect(body).not.toHaveProperty("estimated_resolution_at");
});
