import { withHumanDeliveryContract } from "@multica/core/collaboration/test-fixtures";
import { afterEach, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiClient, setApiInstance } from "@multica/core/api";
import { collaborationScope, newCollaborationDeliveryForm, parseCollaborationComment, parseCollaborationIssue, prepareCollaborationComment, readCollaborationDeliveryRecords, saveCollaborationDeliveryRecord, saveCollaborationDraft } from "@multica/core/collaboration";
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
const issue = parseCollaborationIssue({ human_delivery_version: 1, id, title: "Issue", description: "Body", status: "todo", status_category: "todo", priority: "none", source_workspace: { id, name: "Source", identifier: "SRC" }, creator: account, handler: account,
  collaboration_revision: "1", lifecycle_epoch: "1", write_context: { participant_epoch: "2", account_epoch: "3" }, session: { id, queue_state: "paused", control_version: "1" },
  capabilities: { reference: true, read: true, comment: true, control_ai: false, submit_command: false, invite: false, transfer: false, remove_participants: false, leave: false, edit: false, edit_source_structure: false, reorder: false, change_status: false, complete: false, cancel: false, reopen: false, resolve_thread: false, react: false } })!;

function renderMentionComposer(locale: "en" | "zh-Hans" = "en") {
  setApiInstance(new ApiClient("https://server.example"));
  const fetcher = vi.fn(async (_url: string) => new Response(JSON.stringify({ protocol_version: 2, issue_id: id,
    participants: [account, { ...account, user_id: target, name: "张三" }], can_submit_commands: false, targets: [] })));
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetcher));
  renderWithI18n(<QueryClientProvider client={client}><CollaborationCommentComposer scope={collaborationScope(id)} issue={issue} /></QueryClientProvider>, { locale });
  return fetcher;
}

it("opens authorized suggestions on @ and inserts the keyboard choice without sending", async () => {
  const fetcher = renderMentionComposer();
  const user = userEvent.setup();
  const input = screen.getByRole("textbox", { name: "Add comment" });
  await user.type(input, "Hello @");
  expect(await screen.findByRole("listbox", { name: "Issue participants" })).toBeVisible();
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
  expect(await screen.findByText("No matching participants.")).toBeVisible();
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
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetcher));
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
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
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
  vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn(async () => new Response(JSON.stringify({ protocol_version: 2, issue_id: id,
    participants: [account], can_submit_commands: false, targets: [] })))));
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
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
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
it("publishes an ordinary comment with one action without an AI preflight", async () => {
  setApiInstance(new ApiClient("https://server.example"));
  const scope = collaborationScope(id);
  const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>().mockImplementation(async (url: string) => new Response(JSON.stringify(new URL(url).pathname.endsWith("mention-targets")
    ? { protocol_version: 2, issue_id: id, participants: [], can_submit_commands: false, targets: [] }
    : url.endsWith("trigger-preview")
      ? { protocol_version: 2, issue_id: id, lifecycle_epoch: "1", write_context: { participant_epoch: "2", account_epoch: "3" }, recipients: [], targets: [] }
      : { protocol_version: 2, issue_id: id, status: 201, code: "comment_created", comment_id: eventId, comment_revision: "1", event_id: eventId, event_seq: "1", targets: [] })));
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  renderWithI18n(<QueryClientProvider client={client}><CollaborationCommentComposer scope={scope} issue={issue} /></QueryClientProvider>);
  await userEvent.type(screen.getByLabelText("Add comment"), "A human progress update");
  await userEvent.click(screen.getByRole("button", { name: "Send comment" }));
  expect(await screen.findByText("Comment confirmed.")).toBeInTheDocument();
  const writes = fetch.mock.calls.filter(([url]) => String(url).endsWith("/comments"));
  expect(writes).toHaveLength(1);
  expect(fetch.mock.calls.some(([url]) => String(url).endsWith("trigger-preview"))).toBe(false);
  expect(JSON.parse(String(writes[0]![1]?.body))).toMatchObject({ content: "A human progress update", parent_id: null, target_versions: [], suppressed_target_ids: [] });
});

it("keeps pasted historical agent links as a human discussion", async () => {
  setApiInstance(new ApiClient("https://server.example"));
  const fetcher = vi.fn(async () => new Response(JSON.stringify({ protocol_version: 2, issue_id: id, participants: [account], can_submit_commands: false, targets: [] })));
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetcher));
  renderWithI18n(<QueryClientProvider client={client}><CollaborationCommentComposer scope={collaborationScope(id)} issue={issue} /></QueryClientProvider>);
  await userEvent.type(screen.getByLabelText("Add comment"), "Historical mention://agent/example");
  expect(screen.queryByRole("button", { name: "Preview delivery" })).not.toBeInTheDocument();
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
});


// Core tests own UUID and draft persistence matrices. These cases exercise the
// actual editors so a thread cannot overwrite another thread's text or retry.
function threadComposers() {
  const scope = collaborationScope(id);
  return <QueryClientProvider client={client}>
    <section aria-label="First question"><CollaborationCommentComposer scope={scope} issue={issue} informationRequestId={target} /></section>
    <section aria-label="Second question"><CollaborationCommentComposer scope={scope} issue={issue} informationRequestId={agent} /></section>
    <section aria-label="Ordinary discussion"><CollaborationCommentComposer scope={scope} issue={issue} /></section>
  </QueryClientProvider>;
}

function mockThreadTransport() {
  setApiInstance(new ApiClient("https://server.example"));
  const fetcher = vi.fn(async (url: string, _init?: RequestInit) => new Response(JSON.stringify(url.endsWith("mention-targets")
    ? { protocol_version: 2, issue_id: id, participants: [account], can_submit_commands: false, targets: [] }
    : { protocol_version: 2, issue_id: id, status: 201, code: "comment_created", comment_id: eventId,
      comment_revision: "1", event_id: eventId, event_seq: "1", targets: [],
      information_request_id: _init?.body ? JSON.parse(String(_init.body)).information_request_id : target })));
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetcher));
  return fetcher;
}

it("preserves three separate editors and sends a question reply only to its own request", async () => {
  const fetcher = mockThreadTransport();
  const view = renderWithI18n(threadComposers());
  const user = userEvent.setup();
  const first = within(screen.getByRole("region", { name: "First question" }));
  const second = within(screen.getByRole("region", { name: "Second question" }));
  const ordinary = within(screen.getByRole("region", { name: "Ordinary discussion" }));
  await user.type(first.getByRole("textbox"), "First reply");
  await user.type(second.getByRole("textbox"), "Second reply");
  await user.type(ordinary.getByRole("textbox"), "General update");
  expect(first.getByRole("textbox")).toHaveValue("First reply");
  expect(second.getByRole("textbox")).toHaveValue("Second reply");
  expect(ordinary.getByRole("textbox")).toHaveValue("General update");
  view.unmount();
  renderWithI18n(threadComposers());
  const restored = within(screen.getByRole("region", { name: "First question" }));
  expect(restored.getByRole("textbox")).toHaveValue("First reply");
  await user.click(restored.getByRole("button", { name: "Send comment" }));
  expect(await restored.findByText("Comment confirmed.")).toBeVisible();
  const writes = fetcher.mock.calls.filter(([, init]) => init?.method === "POST");
  expect(writes).toHaveLength(1);
  expect(JSON.parse(String(writes[0]![1]?.body))).toMatchObject({ content: "First reply", parent_id: null, information_request_id: target });
  expect(within(screen.getByRole("region", { name: "Second question" })).getByRole("textbox")).toHaveValue("Second reply");
  expect(within(screen.getByRole("region", { name: "Ordinary discussion" })).getByRole("textbox")).toHaveValue("General update");
});

it("keeps an unknown send locked and recoverable only in its original question", async () => {
  const fetcher = mockThreadTransport();
  const scope = collaborationScope(id);
  const requestId = "00000000-0000-4000-8000-000000000009";
  const pending = prepareCollaborationComment(scope, issue, requestId, "Unknown first reply", { attachmentIds: [], informationRequestId: target });
  saveCollaborationDraft(pending);
  renderWithI18n(threadComposers());
  const first = within(screen.getByRole("region", { name: "First question" }));
  const second = within(screen.getByRole("region", { name: "Second question" }));
  const ordinary = within(screen.getByRole("region", { name: "Ordinary discussion" }));
  expect(first.getByRole("textbox")).toBeDisabled();
  expect(second.getByRole("textbox")).toBeEnabled();
  expect(ordinary.getByRole("textbox")).toBeEnabled();
  expect(second.queryByRole("button", { name: "Check original result" })).toBeNull();
  expect(ordinary.queryByRole("button", { name: "Check original result" })).toBeNull();
  await userEvent.click(first.getByRole("button", { name: "Check original result" }));
  await waitFor(() => expect(first.getByRole("textbox")).toBeEnabled());
  expect(fetcher.mock.calls.some(([url]) => url.endsWith(`/comments/operations/${requestId}`))).toBe(true);
  expect(fetcher.mock.calls.every(([, init]) => !init?.method || init.method === "GET")).toBe(true);
});

it("ignores a parent comment from another question instead of redirecting the reply", async () => {
  const fetcher = mockThreadTransport();
  const timestamp = "2026-12-04T00:00:00Z";
  const otherParent = parseCollaborationComment({ id: eventId, issue_id: id, author_type: "member", author: account,
    content: "Other question reply", type: "comment", parent_id: null, information_request_id: agent,
    comment_revision: "1", created_at: timestamp, updated_at: timestamp, deleted_at: null, resolved_at: null,
    resolved_by: null, can_edit: false, can_resolve: false, reactions: [] })!;
  renderWithI18n(<QueryClientProvider client={client}><CollaborationCommentComposer scope={collaborationScope(id)} issue={issue}
    informationRequestId={target} replyTo={otherParent} /></QueryClientProvider>);
  expect(screen.queryByText("Replying to Participant")).toBeNull();
  await userEvent.type(screen.getByRole("textbox"), "Correct question reply");
  await userEvent.click(screen.getByRole("button", { name: "Send comment" }));
  await screen.findByText("Comment confirmed.");
  const write = fetcher.mock.calls.find(([, init]) => init?.method === "POST");
  expect(JSON.parse(String(write?.[1]?.body))).toMatchObject({ parent_id: null, information_request_id: target });
});


it("restores a thread draft without moving focus away from the page", async () => {
  const fetcher = mockThreadTransport();
  const scope = collaborationScope(id);
  const timestamp = "2026-12-04T00:00:00Z";
  const parent = parseCollaborationComment({ id: eventId, issue_id: id, author_type: "member", author: account,
    content: "Earlier reply", type: "comment", parent_id: null, information_request_id: target,
    comment_revision: "1", created_at: timestamp, updated_at: timestamp, deleted_at: null, resolved_at: null,
    resolved_by: null, can_edit: false, can_resolve: false, reactions: [] })!;
  fetcher.mockImplementation(async url => new Response(JSON.stringify(url.endsWith(`/comments/${eventId}`) ? parent
    : { protocol_version: 2, issue_id: id, participants: [account], can_submit_commands: false, targets: [] })));
  const form = newCollaborationDeliveryForm({ server: scope.server, userId: id,
    context: { kind: "issue", issueId: id, sourceWorkspaceId: id } }, "comment", { informationRequestId: target });
  saveCollaborationDeliveryRecord({ ...form, content: "Retained question reply", parentCommentId: eventId });
  const opener = document.createElement("button");
  document.body.append(opener);
  opener.focus();
  renderWithI18n(<QueryClientProvider client={client}><CollaborationCommentComposer scope={scope} issue={issue} informationRequestId={target} /></QueryClientProvider>);
  expect(await screen.findByText("Replying to Participant")).toBeVisible();
  expect(screen.getByRole("textbox")).toHaveValue("Retained question reply");
  expect(opener).toHaveFocus();
  opener.remove();
});

it("recovers the original send for an unavailable question while new replies stay disabled", async () => {
  const fetcher = mockThreadTransport();
  const scope = collaborationScope(id);
  const requestId = "00000000-0000-4000-8000-000000000010";
  const form = newCollaborationDeliveryForm({ server: scope.server, userId: id,
    context: { kind: "issue", issueId: id, sourceWorkspaceId: id } }, "comment", { informationRequestId: target });
  saveCollaborationDeliveryRecord({ ...form, content: "Reply awaiting confirmation" });
  saveCollaborationDraft(prepareCollaborationComment(scope, issue, requestId, "Reply awaiting confirmation",
    { draftId: form.draftId, attachmentIds: [], informationRequestId: target }));
  renderWithI18n(<QueryClientProvider client={client}><CollaborationCommentComposer scope={scope} issue={issue}
    informationRequestId={target} allowNewReplies={false} /></QueryClientProvider>);
  expect(screen.getByRole("textbox")).toBeDisabled();
  expect(screen.getByRole("button", { name: "Check original result" })).toBeEnabled();
  expect(screen.getByRole("button", { name: "Retry original request" })).toBeEnabled();
  await userEvent.click(screen.getByRole("button", { name: "Check original result" }));
  expect(await screen.findByText("Comment confirmed.")).toBeVisible();
  expect(screen.getByRole("textbox")).toBeDisabled();
  expect(screen.getByRole("button", { name: "Send comment" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Mention" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Attachments" })).toBeDisabled();
  expect(fetcher.mock.calls.some(([url]) => url.endsWith(`/comments/operations/${requestId}`))).toBe(true);
  expect(fetcher.mock.calls.every(([, init]) => !init?.method || init.method === "GET")).toBe(true);
});
