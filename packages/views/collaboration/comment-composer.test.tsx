import { withHumanDeliveryContract } from "@multica/core/collaboration/test-fixtures";
import { afterEach, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiClient, setApiInstance } from "@multica/core/api";
import { collaborationScope, newCollaborationDeliveryForm, parseCollaborationComment, parseCollaborationIssue, readCollaborationDeliveryRecords, saveCollaborationDeliveryRecord } from "@multica/core/collaboration";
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
