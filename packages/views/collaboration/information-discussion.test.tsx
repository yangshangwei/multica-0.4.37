import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiClient, setApiInstance } from "@multica/core/api";
import { collaborationScope, parseCollaborationComment, parseCollaborationIssue, type CollaborationIssue } from "@multica/core/collaboration";
import { collaborationIssueFixture, withHumanDeliveryContract } from "@multica/core/collaboration/test-fixtures";
import { NavigationProvider } from "../navigation";
import { renderWithI18n } from "../test/i18n";
import { CollaborationInformationDiscussion } from "./information-discussion";
import type { CollaborationComment } from "@multica/core/collaboration";

// Core exchange-schema/query suites own malformed relations and authority matrices.
// These tests exercise visible paired content, exact navigation and action wiring.
vi.mock("../rich-content", () => ({ RichContent: ({ content, resourcePolicy }: { content: string; resourcePolicy: string }) => <p data-resource-policy={resourcePolicy}>{content}</p> }));
vi.mock("@multica/core/auth", () => ({ useAuthStore: { getState: () => ({ user: { id: "00000000-0000-4000-8000-000000000001" } }) } }));
const id = collaborationIssueFixture.id;
const requestId = "00000000-0000-4000-8000-000000000002";
const responseId = "00000000-0000-4000-8000-000000000003";
const recipientId = "00000000-0000-4000-8000-000000000004";
const nextId = "00000000-0000-4000-8000-000000000005";
const requester = { user_id: id, name: "yanfa1", avatar_url: "", external: false };
const recipient = { user_id: recipientId, name: "11052", avatar_url: "", external: false };
const question = "二次验证码是支持数字、支持数字和字母，还是图片？有没有具体要求？";
const answer = "只需要支持数字就可以了。";
const provenance = { state: "legacy_unlinked", event_id: null, event_sequence: null };
const request = { kind: "information_request", handoff_id: requestId, created_at: "2026-12-04T02:02:00.000000Z", provenance,
  actor_user_id: id, from_user_id: id, to_user_id: recipientId, note: question, previous_status: "in_progress", resolution: "returned",
  requester_user_id: id, parent_request_id: null, block: { protocol_version: 1, state: "legacy" }, superseded_by_repair_handoff_id: null };
const response = { kind: "information_return", handoff_id: responseId, created_at: "2026-12-04T02:03:00.000000Z", provenance,
  actor_user_id: recipientId, from_user_id: recipientId, to_user_id: id, note: answer, previous_status: "blocked", resolution: "open",
  consumed_request_id: requestId, restored_status: "in_progress", return_status_fallback: false };
const issue = parseCollaborationIssue({ ...collaborationIssueFixture, creator: recipient, handler: requester, status: "in_progress", status_category: "in_progress" })!;
const exchange = { protocol_version: 1, issue_id: id, collaboration_revision: issue.collaboration_revision, lifecycle_epoch: issue.lifecycle_epoch,
  state: "available", selected_handoff_id: responseId, request, response, accounts: [requester, recipient] };

vi.mock("./comment-composer", () => ({ CollaborationCommentComposer: ({ informationRequestId }: { informationRequestId: string }) => <textarea aria-label={`Reply ${informationRequestId}`} /> }));
vi.mock("./comment-list", () => ({ CollaborationInformationReplies: ({ comments, response }: { comments: CollaborationComment[]; response?: { content: React.ReactNode } }) => <div>{response?.content}{comments.map(comment => <p key={comment.id}>{comment.content}</p>)}</div> }));
const clients: QueryClient[] = [];
afterEach(() => { clients.splice(0).forEach(client => client.clear()); localStorage.clear(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
const older = { ...request, handoff_id: nextId, created_at: "2026-12-04T01:00:00.000000Z", note: question };
function reads(failHistory = false, options?: { revision?: () => string; olderResponse?: () => Promise<Response> }) {
  const fetch = vi.fn(async (input: string) => {
    const url = new URL(input);
    const revision = options?.revision?.() ?? issue.collaboration_revision;
    if (url.pathname.endsWith("/handoffs")) return failHistory ? json({}, 503) : json({ protocol_version: 1, issue_id: id, collaboration_revision: revision,
      lifecycle_epoch: issue.lifecycle_epoch, upper_handoff: { handoff_id: requestId, created_at: request.created_at }, next_cursor: null, items: [request, older] });
    if (url.pathname.endsWith("/information-exchange")) {
      const selected = url.searchParams.get("handoff_id");
      if (selected === nextId && options?.olderResponse) return options.olderResponse();
      return json(selected === nextId ? { ...exchange, collaboration_revision: revision, selected_handoff_id: nextId, request: older, response: null } : { ...exchange, collaboration_revision: revision, selected_handoff_id: selected ?? responseId });
    }
    throw new Error(`Unexpected read ${url.pathname}`);
  });
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  return fetch;
}
type HostState = { selected?: string; value: CollaborationIssue; comments: CollaborationComment[]; navigationKey: number; commentId?: string | null; revealCommentId?: string | null };
function mount({ selected, value = issue, comments = [], onReady = vi.fn(), commentId, revealCommentId }: { selected?: string; value?: CollaborationIssue; comments?: CollaborationComment[]; onReady?: (el: HTMLElement | null) => void; commentId?: string | null; revealCommentId?: string | null } = {}) {
  setApiInstance(new ApiClient("https://information.example"));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); clients.push(client);
  const returnInformation = vi.fn();
  let state: HostState = { selected, value, comments, navigationKey: 0, commentId, revealCommentId };
  function Host({ state: current }: { state: HostState }) {
    const [target, setTarget] = useState<HTMLDivElement | null>(null);
    return <><header data-testid="header"><CollaborationInformationDiscussion scope={collaborationScope(id)} issue={current.value}
      destination={{ view: "participating", issueId: id, commentId: current.commentId ?? null, informationHandoffId: current.selected }} actions={{ disabled: false, returnInformation }}
      target={target} comments={current.comments} allCommentsLoaded revealCommentId={current.revealCommentId} navigationKey={current.navigationKey} onReady={onReady} /></header><section aria-label="Task discussion"><div ref={setTarget} /></section></>;
  }
  const content = () => <QueryClientProvider client={client}><NavigationProvider value={{ pathname: "/account", searchParams: new URLSearchParams(), hash: "", push: vi.fn(), replace: vi.fn(), back: vi.fn(), getShareableUrl: path => path }}><Host state={state} /></NavigationProvider></QueryClientProvider>;
  const rendered = renderWithI18n(content());
  return { ...rendered, onReady, returnInformation, navigate: (change: Partial<HostState>) => { state = { ...state, ...change }; rendered.rerender(content()); } };
}

it("moves the exact conversation into discussion, leaving only a compact factual notice at the top", async () => {
  reads(); const view = mount();
  const discussion = screen.getByRole("region", { name: "Task discussion" });
  expect(await within(discussion).findByText(answer)).toBeVisible();
  expect(within(screen.getByTestId("header")).getByText("11052 returned information to yanfa1")).toBeVisible();
  expect(within(screen.getByTestId("header")).queryByText(question)).toBeNull();
  expect(screen.queryByText("New reply")).toBeNull();
  const thread = document.querySelector(`[data-information-thread="${requestId}"]`)!;
  expect(within(thread as HTMLElement).getByText(question)).toHaveAttribute("data-resource-policy", "restricted");
  const olderThread = document.querySelector(`[data-information-thread="${nextId}"]`)!;
  expect(within(olderThread as HTMLElement).getByRole("button").getAttribute("aria-expanded")).toBe("false");
  await waitFor(() => expect(view.onReady).toHaveBeenCalled());
  await userEvent.click(screen.getByRole("button", { name: "View reply" }));
  expect(screen.queryByRole("button", { name: "View reply" })).toBeNull();
});

it("keeps same-title requests independent and reply editors under their own question", async () => {
  reads(); mount();
  await within(screen.getByRole("region", { name: "Task discussion" })).findByText(answer);
  const first = document.querySelector(`[data-information-thread="${requestId}"]`) as HTMLElement;
  const second = document.querySelector(`[data-information-thread="${nextId}"]`) as HTMLElement;
  await userEvent.click(within(first).getByRole("button", { name: "Reply" }));
  await userEvent.type(within(first).getByRole("textbox"), "First draft");
  await userEvent.click(within(second).getByRole("button"));
  await userEvent.click(await within(second).findByRole("button", { name: "Reply" }));
  expect(within(first).getByRole("textbox")).toHaveValue("First draft");
  expect(within(second).getByRole("textbox")).toHaveValue("");
  await userEvent.click(within(first).getByRole("button", { expanded: true }));
  expect(within(first).queryByRole("textbox")).toBeNull();
  await userEvent.click(within(first).getByRole("button", { expanded: false }));
  expect(within(first).getByRole("textbox")).toHaveValue("First draft");
});

it("offers formal return only on the current round and keeps the historical round selected", async () => {
  reads();
  const value = { ...issue, current_information_request: { id: nextId, requester, recipient, note: "Active question", return_status: "in_progress", return_status_fallback: false, created_at: older.created_at } };
  const view = mount({ value, selected: responseId });
  await within(screen.getByRole("region", { name: "Task discussion" })).findByText(answer);
  const first = document.querySelector(`[data-information-thread="${requestId}"]`) as HTMLElement;
  expect(within(first).queryByRole("button", { name: /Submit information and return/ })).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "View Q&A" }));
  const second = document.querySelector(`[data-information-thread="${nextId}"]`) as HTMLElement;
  await userEvent.click(await within(second).findByRole("button", { name: "Submit information and return to yanfa1" }));
  expect(view.returnInformation).toHaveBeenCalledOnce();
});

it("retains selected content and reports a history read error instead of claiming empty history", async () => {
  reads(true); mount();
  expect(await within(screen.getByRole("region", { name: "Task discussion" })).findByText(answer)).toBeVisible();
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not load collaboration");
  expect(screen.queryByText("No information requests yet.")).toBeNull();
});

it("opens the active request from a historical selection even when history cannot load", async () => {
  reads(true);
  const value = { ...issue, current_information_request: { id: nextId, requester, recipient, note: "Active question", return_status: "in_progress", return_status_fallback: false, created_at: older.created_at } };
  mount({ selected: responseId, value });
  await within(screen.getByRole("region", { name: "Task discussion" })).findByText(answer);
  await screen.findByRole("alert");
  await userEvent.click(screen.getByRole("button", { name: "View Q&A" }));

  await waitFor(() => {
    const active = document.querySelector(`[data-information-thread="${nextId}"]`) as HTMLElement;
    expect(active).not.toBeNull();
    expect(within(active).getByRole("button", { name: "Submit information and return to yanfa1" })).toBeVisible();
  });
});

function olderComment() {
  return parseCollaborationComment({ id: "00000000-0000-4000-8000-000000000006", issue_id: id, author_type: "member", author: requester,
    content: "A reply in the historical question", type: "comment", parent_id: null, information_request_id: nextId, comment_revision: "1",
    created_at: "2026-12-04T01:20:00Z", updated_at: "2026-12-04T01:20:00Z", deleted_at: null, resolved_at: null, resolved_by: null,
    can_edit: true, can_resolve: true, reactions: [] })!;
}

it("reports settled geometry after a revision refresh without reopening a collapsed selected question", async () => {
  let revision = issue.collaboration_revision;
  reads(false, { revision: () => revision });
  const onReady = vi.fn();
  const view = mount({ onReady });
  await within(screen.getByRole("region", { name: "Task discussion" })).findByText(answer);
  const first = document.querySelector(`[data-information-thread="${requestId}"]`) as HTMLElement;
  await userEvent.click(within(first).getByRole("button", { expanded: true }));
  await waitFor(() => expect(within(first).getByRole("button", { expanded: false })).toBeVisible());
  onReady.mockClear();
  revision = String(BigInt(revision) + 1n);
  view.navigate({ value: { ...issue, collaboration_revision: revision } });

  await waitFor(() => expect(onReady).toHaveBeenCalledWith(first));
  expect(within(first).getByRole("button", { expanded: false })).toBeVisible();
  expect(within(first).queryByText(answer)).not.toBeVisible();
});

it("waits for the historical reply's enclosing question before releasing navigation readiness", async () => {
  let finish!: (response: Response) => void;
  reads(false, { olderResponse: () => new Promise<Response>(resolve => { finish = resolve; }) });
  const comment = olderComment();
  const onReady = vi.fn();
  mount({ comments: [comment], commentId: comment.id, revealCommentId: comment.id, onReady });
  await within(screen.getByRole("region", { name: "Task discussion" })).findByText(answer);
  await waitFor(() => expect(finish).toBeTypeOf("function"));
  const historical = document.querySelector(`[data-information-thread="${nextId}"]`) as HTMLElement;
  expect(within(historical).getByRole("button", { expanded: true })).toBeVisible();
  expect(onReady).not.toHaveBeenCalled();

  await act(async () => finish(json({ ...exchange, selected_handoff_id: nextId, request: older, response: null })));

  await waitFor(() => expect(onReady).toHaveBeenCalled());
  expect(within(historical).getByText(comment.content)).toBeVisible();
});

it("keeps historical questions folded for history restoration when fresh reveal is suppressed", async () => {
  const fetch = reads();
  const comment = olderComment();
  const onReady = vi.fn();
  mount({ comments: [comment], commentId: comment.id, revealCommentId: null, onReady });
  await within(screen.getByRole("region", { name: "Task discussion" })).findByText(answer);
  await waitFor(() => expect(onReady).toHaveBeenCalled());
  const historical = document.querySelector(`[data-information-thread="${nextId}"]`) as HTMLElement;
  expect(within(historical).getByRole("button", { expanded: false })).toBeVisible();
  expect(within(historical).getByText(comment.content)).not.toBeVisible();
  expect(fetch.mock.calls.some(([input]) => new URL(input).searchParams.get("handoff_id") === nextId)).toBe(false);
});

it.each([undefined, null])("does not label an ordinary other-author comment as an information reply (association %s)", async informationRequestId => {
  vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn(async (input: string) => {
    const path = new URL(input).pathname;
    if (path.endsWith("/information-exchange")) return json({ ...exchange, state: "none", selected_handoff_id: null, request: null, response: null, accounts: [] });
    if (path.endsWith("/handoffs")) return json({ protocol_version: 1, issue_id: id, collaboration_revision: issue.collaboration_revision,
      lifecycle_epoch: issue.lifecycle_epoch, upper_handoff: null, next_cursor: null, items: [] });
    throw new Error(`Unexpected read ${path}`);
  })));
  const comment = { ...olderComment(), author: recipient, content: "Ordinary historical note", information_request_id: informationRequestId };
  const view = mount({ comments: [comment] });
  await waitFor(() => expect(view.onReady).toHaveBeenCalledWith(null));
  expect(within(screen.getByTestId("header")).queryByText("Information reply")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "View reply" })).not.toBeInTheDocument();
  expect(document.querySelector("[data-information-thread]")).toBeNull();
});
