import { afterEach, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiClient, setApiInstance } from "@multica/core/api";
import { collaborationScope, finishCollaborationDeliveryDraft, newCollaborationDeliveryForm, parseCollaborationComment, parseCollaborationIssue, readCollaborationDeliveryRecords, saveCollaborationDeliveryRecord } from "@multica/core/collaboration";
import { renderWithI18n } from "../test/i18n";
import { CollaborationCommentComposer } from "./comment-composer";

const id = "00000000-0000-4000-8000-000000000001";
const target = "00000000-0000-4000-8000-000000000002";
const agent = "00000000-0000-4000-8000-000000000003";
const eventId = "00000000-0000-4000-8000-000000000004";
const account = { user_id: id, name: "Participant", avatar_url: "", external: true };
vi.mock("@multica/core/auth", () => ({ useAuthStore: { getState: () => ({ user: { id: "00000000-0000-4000-8000-000000000001" } }) } }));
const client = new QueryClient();
afterEach(() => { client.clear(); localStorage.clear(); vi.unstubAllGlobals(); });
const issue = parseCollaborationIssue({ id, title: "Issue", description: "Body", status: "todo", status_category: "todo", priority: "none", source_workspace: { id, name: "Source", identifier: "SRC" }, creator: account, handler: account,
  collaboration_revision: "1", lifecycle_epoch: "1", write_context: { participant_epoch: "2", account_epoch: "3" }, session: { id, queue_state: "paused", control_version: "1" },
  capabilities: { reference: true, read: true, comment: true, control_ai: false, submit_command: false, invite: false, transfer: false, remove_participants: false, leave: false, edit: false, edit_source_structure: false, reorder: false, change_status: false, complete: false, cancel: false, reopen: false, resolve_thread: false, react: false } })!;

function renderMentionComposer(locale: "en" | "zh-Hans" = "en") {
  setApiInstance(new ApiClient("https://server.example"));
  const fetcher = vi.fn(async (_url: string) => new Response(JSON.stringify({ protocol_version: 2, issue_id: id,
    participants: [account, { ...account, user_id: target, name: "张三" }], can_submit_commands: false, targets: [] })));
  vi.stubGlobal("fetch", fetcher);
  renderWithI18n(<QueryClientProvider client={client}><CollaborationCommentComposer scope={collaborationScope(id)} issue={issue} /></QueryClientProvider>, { locale });
  return fetcher;
}

it("opens authorized suggestions on @ and inserts the keyboard choice without sending", async () => {
  const fetcher = renderMentionComposer();
  const user = userEvent.setup();
  const input = screen.getByRole("textbox", { name: "Add comment" });
  await user.type(input, "Hello @");
  expect(await screen.findByRole("listbox", { name: "Issue participants and AI targets" })).toBeVisible();
  expect(screen.getAllByRole("option")).toHaveLength(3);
  await user.keyboard("{ArrowDown}{Enter}");
  expect(input).toHaveValue(`Hello [@Participant](mention://member/${id}) `);
  expect(input).toHaveFocus();
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  expect(fetcher.mock.calls.filter(([url]) => !new URL(url).pathname.endsWith("mention-targets"))).toEqual([]);
});

it("filters Chinese names and replaces only the query before the caret", async () => {
  renderMentionComposer("zh-Hans");
  const user = userEvent.setup();
  const input = screen.getByRole("textbox", { name: "添加评论" });
  await user.type(input, "请@张，帮忙确认");
  fireEvent.select(input, { target: { selectionStart: 3, selectionEnd: 3 } });
  await user.click(await screen.findByRole("option", { name: "张三" }));
  const prefix = `请[@张三](mention://member/${target}) `;
  expect(input).toHaveValue(`${prefix}，帮忙确认`);
  await waitFor(() => expect(input).toHaveFocus());
  expect((input as HTMLTextAreaElement).selectionStart).toBe(prefix.length);
  await user.keyboard("已检查");
  expect(input).toHaveValue(`${prefix}已检查，帮忙确认`);
});

it("selects @all and dismisses suggestions with Escape or a moved caret", async () => {
  renderMentionComposer();
  const user = userEvent.setup();
  const input = screen.getByRole("textbox", { name: "Add comment" });
  await user.type(input, "@all");
  expect(await screen.findByRole("option", { name: "@all · All participants" })).toBeVisible();
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  expect(input).toHaveValue("@all");
  await user.keyboard("{Backspace}");
  await screen.findByRole("listbox");
  await user.keyboard("{Home}");
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  await user.keyboard("{End}{Enter}");
  expect(input).toHaveValue("[@all](mention://all/all) ");
});

it("does not autocomplete email addresses or canonical mention labels", async () => {
  renderMentionComposer();
  const user = userEvent.setup();
  const input = screen.getByRole("textbox", { name: "Add comment" });
  await user.type(input, "person@example.com");
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  fireEvent.change(input, { target: { value: `[@Participant](mention://member/${id})`, selectionStart: 5, selectionEnd: 5 } });
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
});

it("keeps Escape dismissal through a delayed select until the caret or text changes", async () => {
  renderMentionComposer();
  const input = screen.getByRole("textbox", { name: "Add comment" });
  input.focus();
  fireEvent.change(input, { target: { value: "@", selectionStart: 1, selectionEnd: 1 } });
  await screen.findByRole("listbox");
  fireEvent.keyDown(input, { key: "Escape" });
  fireEvent.keyUp(input, { key: "Escape" });
  // Chromium may deliver selectionchange after Escape's keyup. Reset React's
  // cached native selection so this event reaches onSelect with the same caret.
  fireEvent.focus(input);
  fireEvent.select(input);
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  fireEvent.change(input, { target: { value: "@P", selectionStart: 2, selectionEnd: 2 } });
  expect(await screen.findByRole("option", { name: "Participant" })).toBeVisible();
});

it("keeps controls stationary through pointer blur and dismisses after the outside click", async () => {
  renderMentionComposer();
  const user = userEvent.setup();
  const input = screen.getByRole("textbox", { name: "Add comment" });
  await user.type(input, "@");
  const list = await screen.findByRole("listbox");
  const attachments = screen.getByRole("button", { name: "Attachments" });
  fireEvent.mouseDown(attachments);
  fireEvent.blur(input, { relatedTarget: attachments });
  expect(list).toBeVisible();
  fireEvent.mouseUp(attachments);
  fireEvent.click(attachments);
  expect(screen.getByLabelText("Attach files")).toBeVisible();
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
});

it("dismisses suggestions when tabbing out without inserting a mention", async () => {
  renderMentionComposer();
  const user = userEvent.setup();
  const input = screen.getByRole("textbox", { name: "Add comment" });
  await user.type(input, "@");
  await screen.findByRole("listbox");
  await user.tab();
  expect(input).toHaveValue("@");
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  expect(input).not.toHaveFocus();
});

it("keeps unmatched text and does not use IME Enter to pick or send", async () => {
  renderMentionComposer();
  const user = userEvent.setup();
  const input = screen.getByRole("textbox", { name: "Add comment" });
  await user.type(input, "@nobody");
  expect(await screen.findByText("No matching mentions.")).toBeVisible();
  expect(screen.queryByRole("option")).not.toBeInTheDocument();
  await user.clear(input);
  await user.type(input, "@");
  fireEvent.compositionStart(input);
  fireEvent.change(input, { target: { value: "@张", selectionStart: 2, selectionEnd: 2 } });
  fireEvent.keyDown(input, { key: "Enter", isComposing: true, keyCode: 229 });
  expect(input).toHaveValue("@张");
  fireEvent.compositionEnd(input);
  await screen.findByRole("option", { name: "张三" });
  await user.keyboard("{Enter}");
  expect(input).toHaveValue(`[@张三](mention://member/${target}) `);
});

it("shows loading and recovers a failed target request without losing the draft", async () => {
  setApiInstance(new ApiClient("https://server.example"));
  client.setDefaultOptions({ queries: { retry: false } });
  let respond!: (value: Response) => void;
  const fetcher = vi.fn().mockImplementationOnce(() => new Promise<Response>((resolve) => { respond = resolve; }))
    .mockResolvedValue(new Response(JSON.stringify({ protocol_version: 2, issue_id: id, participants: [account], can_submit_commands: false, targets: [] })));
  vi.stubGlobal("fetch", fetcher);
  renderWithI18n(<QueryClientProvider client={client}><CollaborationCommentComposer scope={collaborationScope(id)} issue={issue} /></QueryClientProvider>);
  const user = userEvent.setup();
  const input = screen.getByRole("textbox", { name: "Add comment" });
  await user.type(input, "Hi @Par");
  expect(screen.getByRole("status")).toHaveTextContent("Loading");
  await act(async () => respond(new Response("Unavailable", { status: 500 })));
  await user.click(await screen.findByRole("button", { name: "Refresh" }));
  await user.click(await screen.findByRole("option", { name: "Participant" }));
  expect(input).toHaveValue(`Hi [@Participant](mention://member/${id}) `);
});

it("respects manual AI policy and keeps typed AI mentions behind the existing delivery confirmation", async () => {
  setApiInstance(new ApiClient("https://server.example"));
  const scope = collaborationScope(id);
  const candidate = { target_id: target, kind: "agent", resource_id: id, name: "Authorized agent", target_epoch: "1", config_version: "1", hold_reason: null, hold_version: "1" };
  const squad = { ...candidate, target_id: agent, kind: "squad", name: "Authorized squad" };
  const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>().mockImplementation(async (url: string) => new Response(JSON.stringify(new URL(url).pathname.endsWith("mention-targets")
    ? { protocol_version: 2, issue_id: id, participants: [account], can_submit_commands: true,
      targets: [candidate, squad].map((entry) => ({ ...entry, queue_state: "paused", waiting_reason: "queue_paused", execution_available: false })) }
    : url.endsWith("trigger-preview")
      ? { protocol_version: 2, issue_id: id, lifecycle_epoch: "1", write_context: { participant_epoch: "2", account_epoch: "3" }, recipients: [],
        targets: [{ ...squad, state: "waiting", code: "command_waiting", command_id: null }] }
      : { protocol_version: 2, issue_id: id, status: 201, code: "comment_created", comment_id: eventId, comment_revision: "1", event_id: eventId, event_seq: "1",
        targets: [{ ...squad, state: "waiting", code: "command_waiting", command_id: eventId, command_sequence: "1" }] })));
  vi.stubGlobal("fetch", fetch);
  const view = renderWithI18n(<QueryClientProvider client={client}><CollaborationCommentComposer scope={scope} issue={{ ...issue, ai_policy: "manual" }} /></QueryClientProvider>);
  const user = userEvent.setup();
  const input = screen.getByRole("textbox", { name: "Add comment" });
  await user.type(input, "@");
  await screen.findByRole("option", { name: "Participant" });
  expect(screen.getAllByRole("option")).toHaveLength(2);
  expect(screen.queryByRole("option", { name: "Authorized agent" })).not.toBeInTheDocument();
  expect(screen.queryByRole("option", { name: "Authorized squad" })).not.toBeInTheDocument();

  view.rerender(<QueryClientProvider client={client}><CollaborationCommentComposer scope={scope} issue={issue} /></QueryClientProvider>);
  await screen.findByRole("option", { name: "Authorized agent" });
  expect(screen.getByRole("option", { name: "Authorized squad" })).toBeVisible();
  const optionIds = screen.getAllByRole("option").map((option) => option.id);
  expect(new Set(optionIds).size).toBe(4);
  await user.keyboard("{ArrowUp}{Enter}");
  const content = `[@Authorized squad](mention://squad/${id}) `;
  expect(input).toHaveValue(content);
  await user.click(screen.getByRole("button", { name: "Send comment" }));
  expect(await screen.findByRole("checkbox", { name: /Authorized squad/ })).toBeInTheDocument();
  expect(fetch.mock.calls.filter(([url]) => url.endsWith("/comments"))).toHaveLength(0);
  await user.click(screen.getByRole("button", { name: "Send comment" }));
  expect(await screen.findByText("Comment confirmed.")).toBeInTheDocument();
  const posts = fetch.mock.calls.filter(([url]) => url.endsWith("/comments"));
  expect(posts).toHaveLength(1);
  expect(JSON.parse(String(posts[0]![1]?.body))).toMatchObject({ content: content.trim(),
    target_versions: [{ target_id: agent, expected_target_epoch: "1", expected_config_version: "1" }] });
});

it.each(["en", "zh-Hans"] as const)("shows and restores the concrete Agent reply identity in %s from the comment alone", async locale => {
  setApiInstance(new ApiClient("https://server.example"));
  const scope = collaborationScope(id);
  const name = "Payment reviewer / 支付回归审核";
  const timestamp = "2026-10-19T00:00:00Z";
  const replyTo = parseCollaborationComment({ id: target, issue_id: id, author_type: "agent", author: null,
    author_agent: { agent_id: agent, name }, content: "Earlier AI output", type: "comment", parent_id: null,
    comment_revision: "1", created_at: timestamp, updated_at: timestamp, deleted_at: null, resolved_at: null,
    resolved_by: null, can_edit: false, can_resolve: false, reactions: [] })!;
  const fetch = vi.fn(async (url: string) => new Response(JSON.stringify(url.endsWith(`/comments/${target}`) ? replyTo
    : { protocol_version: 2, issue_id: id, participants: [], can_submit_commands: false, targets: [] })));
  vi.stubGlobal("fetch", fetch);
  const initial = renderWithI18n(<QueryClientProvider client={client}><CollaborationCommentComposer scope={scope} issue={issue} replyTo={replyTo} /></QueryClientProvider>, { locale });
  const replying = `${locale === "en" ? "Replying to" : "正在回复"} ${name}`;
  const badge = locale === "en" ? "Agent" : "智能体";
  expect(screen.getByText(replying)).toBeInTheDocument();
  expect(screen.getByText(badge, { exact: true })).toBeInTheDocument();
  initial.unmount();
  client.clear();
  renderWithI18n(<QueryClientProvider client={client}><CollaborationCommentComposer scope={scope} issue={issue} /></QueryClientProvider>, { locale });
  expect(await screen.findByText(replying)).toBeInTheDocument();
  expect(screen.getByText(badge, { exact: true })).toBeInTheDocument();
  expect(fetch.mock.calls.some(([url]) => url.endsWith(`/comments/${target}`))).toBe(true);
  expect([...new Set(fetch.mock.calls.map(([url]) => new URL(url).pathname))].sort()).toEqual([
    `/api/collaboration/issues/${id}/comments/${target}`, `/api/collaboration/issues/${id}/mention-targets`,
  ]);
});

it("keeps optional tools collapsed and preserves the comment when toggled by keyboard", async () => {
  setApiInstance(new ApiClient("https://server.example"));
  const scope = collaborationScope(id);
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ protocol_version: 2, issue_id: id,
    participants: [account], can_submit_commands: false, targets: [] }))));
  renderWithI18n(<QueryClientProvider client={client}><CollaborationCommentComposer scope={scope} issue={issue} /></QueryClientProvider>);
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Add comment"), "Progress");
  expect(screen.queryByRole("button", { name: "Participant" })).not.toBeInTheDocument();
  expect(screen.getByLabelText("Attach files")).not.toBeVisible();
  const mention = screen.getByRole("button", { name: "Mention" });
  mention.focus();
  await user.keyboard("{Enter}");
  expect(mention).toHaveAttribute("aria-expanded", "true");
  await user.click(await screen.findByRole("button", { name: "Participant" }));
  await user.click(mention);
  expect(mention).toHaveAttribute("aria-expanded", "false");
  expect(screen.getByLabelText("Add comment")).toHaveValue(`Progress [@Participant](mention://member/${id})`);
  await user.click(screen.getByRole("button", { name: "Attachments" }));
  const fileInput = screen.getByLabelText("Attach files");
  expect(fileInput).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Attachments" }));
  expect(fileInput).not.toBeVisible();
  await user.click(screen.getByRole("button", { name: "Attachments" }));
  expect(screen.getByLabelText("Attach files")).toBe(fileInput);
});

it("reveals a retained upload and preserves its original recovery request", async () => {
  setApiInstance(new ApiClient("https://server.example"));
  const scope = collaborationScope(id);
  const form = newCollaborationDeliveryForm({ server: scope.server, userId: id,
    context: { kind: "issue", issueId: id, sourceWorkspaceId: id } }, "comment");
  saveCollaborationDeliveryRecord({ ...form, content: "Preserved comment" });
  const requestId = "00000000-0000-4000-8000-000000000005";
  saveCollaborationDeliveryRecord({ scope: form.scope, draftId: form.draftId, kind: "upload", requestId,
    createdAt: Date.now(), file: { name: "unconfirmed.txt", type: "text/plain", size: 5, sha256: "a".repeat(64) } });
  const fetch = vi.fn(async (url: string, _init?: RequestInit) => new Response(JSON.stringify(url.endsWith("mention-targets")
    ? { protocol_version: 2, issue_id: id, participants: [], can_submit_commands: false, targets: [] }
    : { draft_id: form.draftId, attachments: [] })));
  vi.stubGlobal("fetch", fetch);
  renderWithI18n(<QueryClientProvider client={client}><CollaborationCommentComposer scope={scope} issue={issue} /></QueryClientProvider>);
  expect(await screen.findByRole("button", { name: "Check upload" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Attachments" })).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByLabelText("Add comment")).toHaveValue("Preserved comment");
  expect(screen.getByRole("button", { name: "Send comment" })).toBeDisabled();
  expect(readCollaborationDeliveryRecords(scope).find((record) => record.kind === "upload")).toMatchObject({ requestId });
  expect(fetch.mock.calls.every(([, init]) => (init?.method ?? "GET") === "GET")).toBe(true);
});

// Pure input and authority matrices belong to Core. These regressions prove
// the Publish button still uses the validated preflight before any write.
it("publishes an ordinary comment with one action after the validated preflight", async () => {
  setApiInstance(new ApiClient("https://server.example"));
  const scope = collaborationScope(id);
  const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>().mockImplementation(async (url: string) => new Response(JSON.stringify(new URL(url).pathname.endsWith("mention-targets")
    ? { protocol_version: 2, issue_id: id, participants: [], can_submit_commands: false, targets: [] }
    : url.endsWith("trigger-preview")
      ? { protocol_version: 2, issue_id: id, lifecycle_epoch: "1", write_context: { participant_epoch: "2", account_epoch: "3" }, recipients: [], targets: [] }
      : { protocol_version: 2, issue_id: id, status: 201, code: "comment_created", comment_id: eventId, comment_revision: "1", event_id: eventId, event_seq: "1", targets: [] })));
  vi.stubGlobal("fetch", fetch);
  renderWithI18n(<QueryClientProvider client={client}><CollaborationCommentComposer scope={scope} issue={issue} /></QueryClientProvider>);
  await userEvent.type(screen.getByLabelText("Add comment"), "A human progress update");
  await userEvent.click(screen.getByRole("button", { name: "Send comment" }));
  expect(await screen.findByText("Comment confirmed.")).toBeInTheDocument();
  const writes = fetch.mock.calls.filter(([url]) => String(url).endsWith("/comments"));
  expect(writes).toHaveLength(1);
  expect(fetch.mock.calls.findIndex(([url]) => String(url).endsWith("trigger-preview"))).toBeLessThan(fetch.mock.calls.findIndex(([url]) => String(url).endsWith("/comments")));
  expect(JSON.parse(String(writes[0]![1]?.body))).toMatchObject({ content: "A human progress update", parent_id: null, target_versions: [], suppressed_target_ids: [] });
});

it("shows AI impact and requires a second explicit action before publishing targeted input", async () => {
  setApiInstance(new ApiClient("https://server.example"));
  const scope = collaborationScope(id);
  const candidate = { target_id: target, kind: "agent", resource_id: agent, name: "Authorized agent", target_epoch: "1", config_version: "1", hold_reason: null, hold_version: "1" };
  const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>().mockImplementation(async (url: string) => new Response(JSON.stringify(new URL(url).pathname.endsWith("mention-targets")
    ? { protocol_version: 2, issue_id: id, participants: [], can_submit_commands: true, targets: [{ ...candidate, queue_state: "active", waiting_reason: "waiting", execution_available: false }] }
    : url.endsWith("trigger-preview")
      ? { protocol_version: 2, issue_id: id, lifecycle_epoch: "1", write_context: { participant_epoch: "2", account_epoch: "3" }, recipients: [], targets: [{ ...candidate, state: "waiting", code: "command_waiting", command_id: null }] }
      : { protocol_version: 2, issue_id: id, status: 201, code: "comment_created", comment_id: eventId, comment_revision: "1", event_id: eventId, event_seq: "1", targets: [{ ...candidate, state: "waiting", code: "command_waiting", command_id: eventId, command_sequence: "1" }] })));
  vi.stubGlobal("fetch", fetch);
  renderWithI18n(<QueryClientProvider client={client}><CollaborationCommentComposer scope={scope} issue={issue} /></QueryClientProvider>);
  await userEvent.click(screen.getByRole("button", { name: "Mention" }));
  await userEvent.click(await screen.findByRole("button", { name: "Authorized agent" }));
  await userEvent.click(screen.getByRole("button", { name: "Send comment" }));
  expect(await screen.findByRole("checkbox", { name: /Authorized agent/ })).toBeInTheDocument();
  expect(fetch.mock.calls.filter(([url]) => String(url).endsWith("/comments"))).toHaveLength(0);
  await userEvent.click(screen.getByRole("button", { name: "Send comment" }));
  expect(await screen.findByText("Comment confirmed.")).toBeInTheDocument();
  expect(fetch.mock.calls.filter(([url]) => String(url).endsWith("/comments"))).toHaveLength(1);
});

it("keeps changed shared input when a one-action preflight resolves after the draft changes", async () => {
  setApiInstance(new ApiClient("https://server.example"));
  const scope = collaborationScope(id);
  let finish!: (response: Response) => void;
  const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>().mockImplementation((url: string) => new URL(url).pathname.endsWith("mention-targets")
    ? Promise.resolve(new Response(JSON.stringify({ protocol_version: 2, issue_id: id, participants: [], can_submit_commands: false, targets: [] })))
    : new Promise<Response>((resolve) => { finish = resolve; }));
  vi.stubGlobal("fetch", fetch);
  renderWithI18n(<QueryClientProvider client={client}><CollaborationCommentComposer scope={scope} issue={issue} /></QueryClientProvider>);
  await userEvent.type(screen.getByLabelText("Add comment"), "Original progress");
  await userEvent.click(screen.getByRole("button", { name: "Send comment" }));
  await waitFor(() => expect(fetch.mock.calls.some(([url]) => String(url).endsWith("trigger-preview"))).toBe(true));
  const form = readCollaborationDeliveryRecords(scope).find((record) => record.kind === "form" && record.purpose === "comment");
  if (!form || form.kind !== "form") throw new Error("Missing comment form");
  act(() => saveCollaborationDeliveryRecord({ ...form, content: "New progress from another form" }));
  await act(async () => finish(new Response(JSON.stringify({ protocol_version: 2, issue_id: id, lifecycle_epoch: "1", write_context: { participant_epoch: "2", account_epoch: "3" }, recipients: [], targets: [] }))));
  expect(screen.getByLabelText("Add comment")).toHaveValue("New progress from another form");
  expect(fetch.mock.calls.filter(([url]) => String(url).endsWith("/comments"))).toHaveLength(0);
});

it("invalidates grouping when another form updates the shared draft", async () => {
  setApiInstance(new ApiClient("https://server.example"));
  const scope = collaborationScope(id);
  const candidate = { target_id: target, kind: "agent", resource_id: agent, name: "Leader", target_epoch: "1", config_version: "1", hold_reason: null, hold_version: "1" };
  const fetch = vi.fn().mockImplementation(async (url: string) => new Response(JSON.stringify(new URL(url).pathname.endsWith("mention-targets")
    ? { protocol_version: 2, issue_id: id, participants: [], can_submit_commands: true, targets: [{ ...candidate, queue_state: "active", waiting_reason: "waiting", execution_available: false }] }
    : { protocol_version: 2, issue_id: id, lifecycle_epoch: "1", recipients: [], targets: [{ ...candidate, state: "waiting", code: "command_queued", command_id: null,
      grouping: { kind: "pending_batch", target_ids: [target], has_existing_inputs: false, follows_pending_batch: false } }] })));
  vi.stubGlobal("fetch", fetch);
  renderWithI18n(<QueryClientProvider client={client}><CollaborationCommentComposer scope={scope} issue={issue} /></QueryClientProvider>);
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Mention" }));
  await user.click(await screen.findByRole("button", { name: "Leader" }));
  await user.click(screen.getByRole("button", { name: "Preview delivery" }));
  expect(await screen.findByRole("region", { name: "AI grouping preview" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Send comment" })).toBeEnabled();

  // Another mounted form writes through the shared store, without this
  // composer's local change handler or mutation reset running.
  const form = readCollaborationDeliveryRecords(scope).find((record) => record.kind === "form" && record.purpose === "comment");
  if (!form || form.kind !== "form") throw new Error("Missing shared comment form");
  const changed = `${form.content} Changed in another form`;
  act(() => saveCollaborationDeliveryRecord({ ...form, content: changed }));
  expect(screen.getByLabelText("Add comment")).toHaveValue(changed);
  expect(screen.queryByRole("region", { name: "AI grouping preview" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Send comment" })).toBeEnabled();
  await user.click(screen.getByRole("button", { name: "Preview delivery" }));
  expect(await screen.findByRole("region", { name: "AI grouping preview" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Send comment" })).toBeEnabled();
  act(() => {
    finishCollaborationDeliveryDraft(form.scope, form.draftId);
    saveCollaborationDeliveryRecord({ ...form, draftId: crypto.randomUUID(), content: changed });
  });
  expect(screen.getByLabelText("Add comment")).toHaveValue(changed);
  expect(screen.queryByRole("region", { name: "AI grouping preview" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Send comment" })).toBeEnabled();
  expect(fetch.mock.calls.filter(([url]) => String(url).endsWith("/comments"))).toHaveLength(0);
});

// The malformed/reciprocal grouping matrix belongs to core/content-schema.test.ts.
it("shows merged and later pending batches, then requires a fresh preview after suppression and editing", async () => {
  setApiInstance(new ApiClient("https://server.example"));
  const scope = collaborationScope(id);
  const squadId = "00000000-0000-4000-8000-000000000005";
  const laterId = "00000000-0000-4000-8000-000000000006";
  const direct = { target_id: target, kind: "agent", resource_id: agent, name: "Leader", target_epoch: "1", config_version: "1", hold_reason: null, hold_version: "1", state: "waiting", code: "command_waiting", command_id: null };
  const squad = { ...direct, target_id: squadId, kind: "squad", resource_id: squadId, name: "Build squad" };
  const later = { ...squad, target_id: laterId, resource_id: laterId, name: "Review squad" };
  const candidates = [direct, squad, later];
  const fetch = vi.fn().mockImplementation(async (url: string, init: RequestInit) => {
    if (new URL(url).pathname.endsWith("mention-targets")) return new Response(JSON.stringify({ protocol_version: 2, issue_id: id, participants: [], can_submit_commands: true,
      targets: candidates.map((item) => ({ ...item, queue_state: "active", waiting_reason: "waiting", execution_available: false })) }));
    const body = JSON.parse(String(init.body));
    const firstBatch = [target, body.suppressed_target_ids.includes(squadId) ? laterId : squadId].filter((value) => !body.suppressed_target_ids.includes(value));
    const targets = candidates.map((item) => {
      if (body.suppressed_target_ids.includes(item.target_id)) return { ...item, state: "suppressed" };
      const merged = firstBatch.includes(item.target_id);
      return { ...item, grouping: { kind: "pending_batch", target_ids: merged ? firstBatch : [item.target_id], has_existing_inputs: merged, follows_pending_batch: !merged } };
    });
    return new Response(JSON.stringify({ protocol_version: 2, issue_id: id, lifecycle_epoch: "1", write_context: { participant_epoch: "2", account_epoch: "3" }, recipients: [], targets }));
  });
  vi.stubGlobal("fetch", fetch);
  renderWithI18n(<QueryClientProvider client={client}><CollaborationCommentComposer scope={scope} issue={issue} /></QueryClientProvider>);
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Mention" }));
  await user.click(await screen.findByRole("button", { name: "Leader" }));
  await user.click(screen.getByRole("button", { name: "Build squad" }));
  await user.click(screen.getByRole("button", { name: "Review squad" }));
  const original = `[@Leader](mention://agent/${agent}) [@Build squad](mention://squad/${squadId}) [@Review squad](mention://squad/${laterId})`;
  await user.click(screen.getByRole("button", { name: "Preview delivery" }));
  const groups = within(await screen.findByRole("region", { name: "AI grouping preview" }));
  expect(groups.getByText("Leader, Build squad")).toBeInTheDocument();
  expect(groups.getByText("Expected to merge into one squad execution.")).toBeInTheDocument();
  expect(groups.getByText("Includes earlier waiting input.")).toBeInTheDocument();
  expect(groups.getByText("Follows an earlier batch in the same agent's queue.")).toBeInTheDocument();
  expect(groups.getByText("Preview only. Sending rechecks permissions and queue state.")).toBeInTheDocument();
  expect(screen.queryByText("Joined the current squad; waiting to be read.")).not.toBeInTheDocument();
  await user.click(screen.getByRole("checkbox", { name: /Build squad/ }));
  expect(screen.queryByRole("region", { name: "AI grouping preview" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Send comment" })).toBeEnabled();
  expect(screen.getByLabelText("Add comment")).toHaveValue(original);
  await user.click(screen.getByRole("button", { name: "Preview delivery" }));
  const updated = within(await screen.findByRole("region", { name: "AI grouping preview" }));
  expect(updated.queryByText(/Build squad/)).not.toBeInTheDocument();
  expect(updated.getByText("Leader, Review squad")).toBeInTheDocument();
  expect(updated.getByText("Expected to merge into one squad execution.")).toBeInTheDocument();
  expect(updated.queryByText("Follows an earlier batch in the same agent's queue.")).not.toBeInTheDocument();
  await user.type(screen.getByLabelText("Add comment"), " More detail");
  expect(screen.queryByRole("region", { name: "AI grouping preview" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Send comment" })).toBeEnabled();
  expect(fetch.mock.calls.filter(([url]) => String(url).endsWith("/comments"))).toHaveLength(0);
});

it("describes a possible squad continuation in Chinese before any comment is sent", async () => {
  setApiInstance(new ApiClient("https://server.example"));
  const scope = collaborationScope(id);
  const candidate = { target_id: target, kind: "agent", resource_id: agent, name: "Leader", target_epoch: "1", config_version: "1", hold_reason: null, hold_version: "1" };
  vi.stubGlobal("fetch", vi.fn().mockImplementation(async (url: string) => new Response(JSON.stringify(new URL(url).pathname.endsWith("mention-targets")
    ? { protocol_version: 2, issue_id: id, participants: [], can_submit_commands: true, targets: [{ ...candidate, queue_state: "active", waiting_reason: "waiting", execution_available: false }] }
    : { protocol_version: 2, issue_id: id, lifecycle_epoch: "1", recipients: [], targets: [{ ...candidate, state: "waiting", code: "command_waiting", command_id: null,
      grouping: { kind: "squad_continuation", target_ids: [target], has_existing_inputs: true, follows_pending_batch: false } }] }))));
  renderWithI18n(<QueryClientProvider client={client}><CollaborationCommentComposer scope={scope} issue={issue} /></QueryClientProvider>, { locale: "zh-Hans" });
  await userEvent.click(screen.getByRole("button", { name: "提及" }));
  await userEvent.click(await screen.findByRole("button", { name: "Leader" }));
  await userEvent.click(screen.getByRole("button", { name: "预览发送" }));
  const groups = within(await screen.findByRole("region", { name: "AI 分组预览" }));
  expect(groups.getByText("预计并入当前 AI小队的下一次队长续作。")).toBeInTheDocument();
  expect(groups.getByText("包含已在等待队长读取的输入。")).toBeInTheDocument();
  expect(screen.queryByText("已并入当前小队，等待读取。")).not.toBeInTheDocument();
});

// Syntax and authority cases belong to core/collaboration/comment.test.ts;
// human notification expansion/deduplication belongs to the server comment tests.
it("groups people and AI, inserts @all without losing explicit targets, and sends the reviewed delivery", async () => {
  setApiInstance(new ApiClient("https://server.example"));
  const scope = collaborationScope(id);
  const squadId = "00000000-0000-4000-8000-000000000005";
  const recipient = { ...account, user_id: "00000000-0000-4000-8000-000000000006", name: "Human participant" };
  const candidate = { target_id: target, kind: "agent", resource_id: agent, target_epoch: "1", config_version: "1", hold_reason: null, hold_version: "1", state: "waiting", code: "command_waiting", command_id: null };
  const squad = { ...candidate, target_id: squadId, kind: "squad", resource_id: squadId };
  const fetch = vi.fn().mockImplementation(async (url: string, init: RequestInit) => {
    if (new URL(url).pathname.endsWith("mention-targets")) return new Response(JSON.stringify({ protocol_version: 2, issue_id: id, participants: [account, recipient], can_submit_commands: true,
      targets: [{ ...candidate, name: "Authorized agent", queue_state: "paused", waiting_reason: "queue_paused", execution_available: false },
        { ...squad, name: "Authorized squad", queue_state: "paused", waiting_reason: "queue_paused", execution_available: false }] }));
    const body = JSON.parse(String(init.body));
    if (url.endsWith("trigger-preview")) return new Response(JSON.stringify({ protocol_version: 2, issue_id: id, lifecycle_epoch: "1", write_context: { participant_epoch: "2", account_epoch: "3" },
      recipients: [{ recipient, is_mention: true }], targets: [{ ...candidate, state: body.suppressed_target_ids.length ? "suppressed" : "waiting" }, squad] }));
    return new Response(JSON.stringify({ protocol_version: 2, issue_id: id, status: 201, code: "comment_created", comment_id: eventId, comment_revision: "1", event_id: eventId, event_seq: "1",
      targets: [{ ...candidate, state: "suppressed" }, { ...squad, command_id: eventId, command_sequence: "1" }] }));
  });
  vi.stubGlobal("fetch", fetch);
  renderWithI18n(<QueryClientProvider client={client}><CollaborationCommentComposer scope={scope} issue={issue} /></QueryClientProvider>);
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Mention" }));
  const people = within(await screen.findByRole("group", { name: "People" }));
  const ai = within(screen.getByRole("group", { name: "AI targets" }));
  expect(people.getByText("People")).toBeVisible();
  expect(ai.getByText("AI targets")).toBeVisible();
  expect(ai.queryByRole("button", { name: /@all/ })).not.toBeInTheDocument();
  await user.click(people.getByRole("button", { name: "Human participant" }));
  await user.click(ai.getByRole("button", { name: "Authorized agent" }));
  await user.click(ai.getByRole("button", { name: "Authorized squad" }));
  const explicit = `[@Human participant](mention://member/${recipient.user_id}) [@Authorized agent](mention://agent/${agent}) [@Authorized squad](mention://squad/${squadId})`;
  expect(screen.getByLabelText("Add comment")).toHaveValue(explicit);
  await user.click(screen.getByRole("button", { name: "Preview delivery" }));
  expect(await screen.findByRole("checkbox", { name: /Authorized squad/ })).toBeChecked();
  expect(screen.getByRole("button", { name: "Send comment" })).toBeEnabled();

  await user.click(people.getByRole("button", { name: "@all · All participants" }));
  const content = `${explicit} [@all](mention://all/all)`;
  expect(screen.getByLabelText("Add comment")).toHaveValue(content);
  expect(screen.getByRole("button", { name: "Send comment" })).toBeEnabled();
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Preview delivery" }));
  expect(await screen.findByText("1 notification recipients")).toBeVisible();
  expect(fetch.mock.calls.filter(([url]) => String(url).endsWith("/comments"))).toHaveLength(0);
  await user.click(screen.getByRole("checkbox", { name: /Authorized agent/ }));
  expect(screen.getByRole("button", { name: "Send comment" })).toBeEnabled();
  expect(screen.getByLabelText("Add comment")).toHaveValue(content);
  await user.click(screen.getByRole("button", { name: "Preview delivery" }));
  await user.click(screen.getByRole("button", { name: "Send comment" }));
  expect(await screen.findByText("Comment confirmed.")).toBeInTheDocument();
  const posts = fetch.mock.calls.filter(([url]) => String(url).endsWith("/comments"));
  expect(posts).toHaveLength(1);
  expect(JSON.parse(String(posts[0]![1].body))).toMatchObject({ content, suppressed_target_ids: [target], expected_participant_epoch: "2", expected_account_epoch: "3",
    target_versions: [{ target_id: target, expected_target_epoch: "1", expected_config_version: "1" }, { target_id: squadId, expected_target_epoch: "1", expected_config_version: "1" }] });
  expect(fetch.mock.calls.every(([url]) => !String(url).includes("/api/workspaces"))).toBe(true);
});

it("identifies notification recipients and rejected targets instead of calling them waiting", async () => {
  setApiInstance(new ApiClient("https://server.example"));
  const scope = collaborationScope(id);
  vi.stubGlobal("fetch", vi.fn().mockImplementation(async (url: string) => new Response(JSON.stringify(new URL(url).pathname.endsWith("mention-targets")
    ? { protocol_version: 2, issue_id: id, participants: [account], can_submit_commands: false, targets: [] }
    : { protocol_version: 2, issue_id: id, lifecycle_epoch: "1", recipients: [{ recipient: { ...account, name: "Notified participant" }, is_mention: true }],
      targets: [{ target_id: null, kind: "agent", resource_id: agent, state: "blocked", code: "target_unavailable", command_id: null, hold_reason: null, hold_version: null }] }))));
  renderWithI18n(<QueryClientProvider client={client}><CollaborationCommentComposer scope={scope} issue={issue} /></QueryClientProvider>);
  await userEvent.type(screen.getByLabelText("Add comment"), "Comment with a revoked target");
  await userEvent.click(screen.getByRole("button", { name: "Preview delivery" }));
  expect(await screen.findByText("Notified participant")).toBeInTheDocument();
  expect(screen.getByText("Target is unavailable or its configuration changed")).toBeInTheDocument();
  expect(screen.queryByText("Waiting")).toBeNull();
});

it("replies to an AI comment using its stable anchor without selecting any AI targets", async () => {
  setApiInstance(new ApiClient("https://server.example"));
  const scope = collaborationScope(id);
  const replyTo = parseCollaborationComment({ id: target, issue_id: id, author_type: "agent", author: null, content: "Earlier AI output", type: "comment", parent_id: null,
    comment_revision: "1", created_at: "2026-10-19T00:00:00Z", updated_at: "2026-10-19T00:00:00Z", deleted_at: null, resolved_at: null, resolved_by: null, can_edit: false, can_resolve: true, reactions: [] })!;
  const fetch = vi.fn().mockImplementation(async (url: string, _init: RequestInit) => {
    if (url.endsWith(`/comments/${target}`)) return new Response(JSON.stringify(replyTo));
    if (new URL(url).pathname.endsWith("mention-targets")) return new Response(JSON.stringify({ protocol_version: 2, issue_id: id, participants: [account], can_submit_commands: false, targets: [] }));
    if (url.endsWith("trigger-preview")) return new Response(JSON.stringify({ protocol_version: 2, issue_id: id, lifecycle_epoch: "1", recipients: [], targets: [] }));
    return new Response(JSON.stringify({ protocol_version: 2, issue_id: id, status: 201, code: "comment_created", comment_id: eventId, comment_revision: "1", event_id: eventId, event_seq: "1", targets: [] }));
  });
  vi.stubGlobal("fetch", fetch);
  const onSent = vi.fn();
  const initial = renderWithI18n(<QueryClientProvider client={client}><CollaborationCommentComposer scope={scope} issue={issue} replyTo={replyTo} onSent={onSent} /></QueryClientProvider>);
  await userEvent.type(screen.getByLabelText("Add comment"), "Thanks for the explanation");
  initial.unmount();
  renderWithI18n(<QueryClientProvider client={client}><CollaborationCommentComposer scope={scope} issue={issue} onSent={onSent} /></QueryClientProvider>);
  expect(await screen.findByText("Replying to Agent")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Preview delivery" }));
  await userEvent.click(await screen.findByRole("button", { name: "Send comment" }));
  expect(await screen.findByText("Comment confirmed.")).toBeInTheDocument();
  for (const [url, init] of fetch.mock.calls) {
    if (new URL(url).pathname.endsWith("mention-targets") || url.endsWith(`/comments/${target}`)) continue;
    expect(JSON.parse(String(init.body))).toMatchObject({ parent_id: target, content: "Thanks for the explanation", suppressed_target_ids: [] });
    if (url.endsWith("/comments")) expect(JSON.parse(String(init.body)).target_versions).toEqual([]);
  }
  expect(onSent).toHaveBeenCalledOnce();
});
