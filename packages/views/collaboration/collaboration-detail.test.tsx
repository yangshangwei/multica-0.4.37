import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { afterEach, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient } from "@tanstack/react-query";
import { collaborationScope, clearCollaborationAccess, parseCollaborationComment, parseCollaborationIssue, prepareCollaborationCommentChange, preparePersonalWorkTransfer, readPersonalWorkTransfers, saveCollaborationDraft, type CollaborationComment, type CollaborationCommentThread, type CollaborationIssue } from "@multica/core/collaboration";
import { collaborationIssueFixture } from "@multica/core/collaboration/test-fixtures";
import { ApiClient, setApiInstance } from "@multica/core/api";
import { renderWithI18n } from "../test/i18n";
import { CollaborationDetail } from "./collaboration-detail";
import type { PersonalWorkResult } from "./personal-work-merge";
import type { CollaborationInformationActions } from "./workflow";

const state = vi.hoisted(() => ({ comments: [] as { id: string; created_at: string }[], linkedComment: undefined as CollaborationComment | undefined, restoredComments: [] as CollaborationComment[], total: undefined as number | undefined, pending: true, hasNextPage: false, available: true, personalWork: false, informationReady: true, children: undefined as CollaborationIssue["ordinary_children"], projection: undefined as Partial<CollaborationIssue> | undefined }));
const restoredQueries = vi.hoisted(() => vi.fn());
const navigation = vi.hoisted(() => ({ push: vi.fn(), prefetch: vi.fn(), isScopeResume: false, isHistoryTraversal: false, navigationKey: 0, getShareableUrl: (path: string) => `https://detail.example${path}` }));
const restoreScroll = vi.hoisted(() => vi.fn());
const client = new QueryClient();
const issue = parseCollaborationIssue(collaborationIssueFixture)!;
vi.mock("@multica/core/collaboration", async (original) => ({ ...await original<typeof import("@multica/core/collaboration")>(), useCollaborationIssue: (_scope: unknown, id: string) => ({ data: state.available ? { ...issue, ...state.projection, id, ordinary_children: state.children, write_context: state.personalWork ? { participant_epoch: "1", account_epoch: "1" } : issue.write_context } : undefined }) }));
vi.mock("../navigation/context", () => ({ useNavigation: () => navigation }));
vi.mock("@tanstack/react-query", async (original) => ({ ...await original<typeof import("@tanstack/react-query")>(),
  useQueryClient: () => client,
  useQueries: ({ queries, combine }: { queries: { queryKey: readonly unknown[] }[]; combine: (results: { data?: CollaborationComment }[]) => unknown }) => {
    restoredQueries(queries);
    return combine(queries.map(query => ({ data: state.restoredComments.find(comment => comment.id === query.queryKey.at(-1)) })));
  },
  useQuery: ({ queryKey }: { queryKey: readonly unknown[] }) => ({ data: queryKey.at(-2) === "comment" ? state.linkedComment : undefined }),
  useInfiniteQuery: () => ({ data: { pages: [{ items: state.comments, total: state.total }] }, isPending: state.pending, isSuccess: !state.pending, hasNextPage: state.hasNextPage }),
}));
vi.mock("../platform", () => ({ useRestoredScrollRef: () => restoreScroll }));
vi.mock("../rich-content", () => ({ RichContent: () => null }));
vi.mock("./workflow", () => ({ CollaborationWorkflow: ({ progress, onDiscuss, personalWork, toolbarAction, resultFromWork, information, renderHeader, renderLayout }: { progress?: ReactNode; onDiscuss?: () => void; renderHeader?: (participants: ReactNode) => ReactNode; renderLayout?: (slots: { workflow: ReactNode; deliveryActions: ReactNode }) => ReactNode; personalWork?: ReactNode; toolbarAction?: ReactNode; resultFromWork?: PersonalWorkResult | null; information?: (actions: CollaborationInformationActions) => ReactNode }) => {
  const workflow = <section data-testid="workflow-mount">{progress}<button onClick={onDiscuss}>Follow up</button>{information?.({ disabled: true })}{personalWork}{toolbarAction}<output data-testid="selected-work-result">{resultFromWork?.transferId}</output></section>;
  return <>{renderHeader?.(<button>Participants</button>)}{renderLayout ? renderLayout({ workflow, deliveryActions: null }) : workflow}</>;
} }));
// The real protected read and paired rendering are covered in information-discussion.test.tsx.
vi.mock("./information-discussion", () => ({ CollaborationInformationDiscussion: function Panel({ destination, navigationKey, onReady, target, comments }: { destination: { informationHandoffId?: string | null }; navigationKey?: number; onReady?: (element: HTMLElement | null) => void; target: HTMLElement | null; comments: CollaborationComment[] }) {
  const handoffId = destination.informationHandoffId;
  const ref = useRef<HTMLElement>(null);
  const ready = state.informationReady;
  useEffect(() => { if (ready) onReady?.(ref.current); }, [handoffId, navigationKey, onReady, ready]);
  return <>{handoffId ? <section ref={ref} id={`information-${handoffId}`} data-testid="information-panel" tabIndex={-1}>{handoffId}</section> : null}
    {target && createPortal(<ol data-testid="information-replies" hidden={!ready}>{comments.filter(comment => comment.information_request_id).map(comment =>
      <li id={`comment-${comment.id}`} key={comment.id} tabIndex={-1}>{comment.content}</li>)}</ol>, target)}</>;
} }));
// Entry authority, recovery and navigation are covered in personal-work-issue.test.tsx.
vi.mock("./personal-work-issue", () => ({
  PersonalWorkIssueEntry: () => state.personalWork ? <button>Development entry</button> : null,
  PersonalWorkIssueLayout: ({ children }: { children: (slots: { toolbarAction: ReactNode; statusPanel: ReactNode }) => ReactNode }) =>
    <>{children({ toolbarAction: state.personalWork ? <button>Development entry</button> : null, statusPanel: null })}</>,
}));
// The detail composition suite isolates its sibling identities; shared-context
// query/mutation behavior is covered by memory-panel.test.tsx.
vi.mock("./memory-panel", () => ({ CollaborationMemoryPanel: () => <section id="memory" data-testid="memory-mount" tabIndex={-1} /> }));
vi.mock("./knowledge-panel", () => ({ CollaborationKnowledgePanel: ({ issue: value }: { issue: CollaborationIssue }) => <div data-testid="knowledge-mount">{value.id}</div> }));
// The real status/query/recovery flow is covered by knowledge-automation.test.tsx.
vi.mock("./knowledge-automation-status", () => ({ KnowledgeAutomationStatus: ({ issue: value }: { issue: CollaborationIssue }) => <div data-testid="knowledge-status-mount">{value.id}</div> }));
vi.mock("./activity", () => ({ CollaborationActivity: () => null }));
vi.mock("./discussion-actions", () => ({ CollaborationIssueReactions: () => null }));
vi.mock("./attachment-panel", () => ({ CollaborationAttachmentPanel: () => <section data-testid="files-mount" /> }));
vi.mock("./field-summary", () => ({ CollaborationFieldSummary: () => <section data-testid="fields-mount" /> }));
// Keep the list slots mounted. Their placement is covered by comment-list tests.
vi.mock("./comment-list", () => ({ CollaborationCommentList: ({ comments, threads, allLoaded, revealCommentId, revealKey, restorePending, composer, renderPagination }: { composer: ReactNode; renderPagination: (show: () => void) => ReactNode; comments: { id: string }[]; threads: CollaborationCommentThread[]; allLoaded: boolean; revealCommentId: string | null; revealKey?: number | string; restorePending?: boolean }) =>
  <>{renderPagination(() => {})}<ol data-testid="comment-list" data-threads={threads.map((thread) => thread.items.length).join(",")} data-all-loaded={String(allLoaded)} data-reveal={`${revealKey}:${revealCommentId}`} data-restore-pending={String(restorePending)}>{comments.map((comment) => <li id={`comment-${comment.id}`} key={comment.id} tabIndex={-1} />)}</ol>{composer}</> }));
vi.mock("./comment-composer", () => ({ CollaborationCommentComposer: function Composer() {
  const [value, setValue] = useState("");
  return <form data-testid="comment-composer" data-general-composer><textarea aria-label="Composer draft" value={value} onChange={(event) => setValue(event.target.value)} /></form>;
} }));
afterEach(() => { client.clear(); localStorage.clear(); state.comments = []; state.linkedComment = undefined; state.restoredComments = []; state.total = undefined; state.pending = true; state.hasNextPage = false; state.available = true; state.personalWork = false; state.informationReady = true; state.children = undefined; state.projection = undefined; restoredQueries.mockClear(); navigation.push.mockClear(); navigation.prefetch.mockClear(); navigation.isScopeResume = false; navigation.isHistoryTraversal = false; navigation.navigationKey = 0; restoreScroll.mockReset(); vi.restoreAllMocks(); });

it("reveals each exact information target while retaining the same issue draft and restores history without focus replay", async () => {
  setApiInstance(new ApiClient("https://detail.example"));
  const first = "00000000-0000-4000-8000-000000000009";
  const second = "00000000-0000-4000-8000-000000000008";
  const view = (informationHandoffId: string) => <section data-tab-scroll-root="account-detail"><CollaborationDetail scope={collaborationScope(issue.creator.user_id)} destination={{ view: "participating", issueId: issue.id, commentId: null, informationHandoffId }} /></section>;
  const mounted = renderWithI18n(view(first));
  await waitFor(() => expect(document.getElementById(`information-${first}`)).toHaveFocus());
  const draft = screen.getByLabelText("Composer draft");
  await userEvent.type(draft, "Keep this draft");
  navigation.navigationKey += 1;
  mounted.rerender(view(second));
  await waitFor(() => expect(document.getElementById(`information-${second}`)).toHaveFocus());
  expect(screen.getByLabelText("Composer draft")).toBe(draft);
  expect(draft).toHaveValue("Keep this draft");
  draft.focus();
  navigation.navigationKey += 1;
  mounted.rerender(view(second));
  await waitFor(() => expect(document.getElementById(`information-${second}`)).toHaveFocus());
  draft.focus();
  navigation.isHistoryTraversal = true;
  navigation.navigationKey += 1;
  mounted.rerender(view(first));
  expect(screen.getByTestId("information-panel")).toHaveTextContent(first);
  expect(draft).toHaveFocus();
});

it("closes an open auxiliary drawer before focusing a newly selected information exchange", async () => {
  setApiInstance(new ApiClient("https://detail.example"));
  const handoffId = "00000000-0000-4000-8000-000000000009";
  const view = (informationHandoffId?: string) => <section data-tab-scroll-root="account-detail"><CollaborationDetail scope={collaborationScope(issue.creator.user_id)} destination={{ view: "participating", issueId: issue.id, commentId: null, informationHandoffId }} /></section>;
  const mounted = renderWithI18n(view());
  await userEvent.click(screen.getByRole("button", { name: "Files and reference material" }));
  expect(screen.getByRole("dialog", { name: "Attachments" })).toBeVisible();
  navigation.navigationKey += 1;
  mounted.rerender(view(handoffId));
  await waitFor(() => expect(document.getElementById(`information-${handoffId}`)).toHaveFocus());
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("waits for the default information panel before restoring an ordinary task history position", async () => {
  setApiInstance(new ApiClient("https://detail.example"));
  state.informationReady = false;
  state.pending = false;
  navigation.isHistoryTraversal = true;
  const view = () => <section data-tab-scroll-root="account-detail"><CollaborationDetail scope={collaborationScope(issue.creator.user_id)}
    destination={{ view: "participating", issueId: issue.id, commentId: null }} /></section>;
  const mounted = renderWithI18n(view());
  expect(restoreScroll).not.toHaveBeenCalled();
  state.informationReady = true;
  mounted.rerender(view());
  await waitFor(() => expect(restoreScroll).toHaveBeenCalledOnce());
  expect(restoreScroll).toHaveBeenCalledWith(document.querySelector('[data-tab-scroll-root="account-detail"]'));
  mounted.rerender(view());
  expect(restoreScroll).toHaveBeenCalledOnce();
});

it("waits for default information geometry before consuming a fresh description anchor", async () => {
  setApiInstance(new ApiClient("https://detail.example"));
  state.informationReady = false;
  const view = () => <section data-tab-scroll-root="account-detail"><CollaborationDetail scope={collaborationScope(issue.creator.user_id)}
    destination={{ view: "participating", issueId: issue.id, commentId: null, anchor: "description" }} /></section>;
  const mounted = renderWithI18n(view());
  expect(document.getElementById("description")).not.toHaveFocus();
  state.informationReady = true;
  mounted.rerender(view());
  await waitFor(() => expect(document.getElementById("description")).toHaveFocus());
  const draft = screen.getByLabelText("Composer draft");
  draft.focus();
  mounted.rerender(view());
  expect(draft).toHaveFocus();
});

function informationComment() {
  return parseCollaborationComment({ id: "00000000-0000-4000-8000-000000000018", issue_id: issue.id, author_type: "member", author: issue.creator,
    content: "Reply to the historical information request", type: "comment", parent_id: null, information_request_id: "00000000-0000-4000-8000-000000000019",
    comment_revision: "1", attachment_ids: [], created_at: "2026-12-04T01:00:00Z", updated_at: "2026-12-04T01:00:00Z", deleted_at: null,
    resolved_at: null, resolved_by: null, can_edit: true, can_resolve: true, reactions: [] })!;
}

it.each(["linked", "page"] as const)("invalidates ready geometry when a late Q&A anchor arrives through the %s read", async source => {
  setApiInstance(new ApiClient("https://detail.example"));
  state.pending = false;
  const comment = informationComment();
  const view = () => <section data-tab-scroll-root="account-detail"><CollaborationDetail scope={collaborationScope(issue.creator.user_id)}
    destination={{ view: "participating", issueId: issue.id, commentId: comment.id }} /></section>;
  const mounted = renderWithI18n(view());
  const draft = screen.getByLabelText("Composer draft");
  draft.focus();
  expect(document.getElementById(`comment-${comment.id}`)).toBeNull();

  state.informationReady = false;
  if (source === "linked") state.linkedComment = comment;
  else state.comments = [comment];
  mounted.rerender(view());
  const target = document.getElementById(`comment-${comment.id}`)!;
  expect(target).not.toBeVisible();
  expect(draft).toHaveFocus();

  state.informationReady = true;
  mounted.rerender(view());

  await waitFor(() => expect(target).toHaveFocus());
  expect(target).toBeVisible();
  expect(screen.getByTestId("information-replies")).toContainElement(target);
  expect(screen.getByTestId("comment-list")).not.toContainElement(target);
  draft.focus();
  mounted.rerender(view());
  expect(draft).toHaveFocus();
});

it("restores a pending Q&A edit centrally and never renders it again as ordinary discussion", () => {
  setApiInstance(new ApiClient("https://detail.example"));
  state.pending = false;
  const scope = collaborationScope(issue.creator.user_id);
  const comment = informationComment();
  saveCollaborationDraft(prepareCollaborationCommentChange(scope, issue, comment, "00000000-0000-4000-8000-000000000020", { action: "edit", content: "Retained edit" }));
  state.restoredComments = [comment];
  const view = () => <CollaborationDetail scope={scope} destination={{ view: "participating", issueId: issue.id, commentId: null }} />;
  const mounted = renderWithI18n(view());

  expect(restoredQueries).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({
    queryKey: expect.arrayContaining(["comment", comment.id]), enabled: true,
  })]));
  expect(screen.getByTestId("information-replies")).toHaveTextContent(comment.content);
  expect(screen.getByTestId("comment-list")).toHaveAttribute("data-restore-pending", "false");
  expect(screen.getByTestId("comment-list").children).toHaveLength(0);
  expect(document.querySelectorAll(`[id="comment-${comment.id}"]`)).toHaveLength(1);

  state.comments = [comment];
  mounted.rerender(view());

  expect(document.querySelectorAll(`[id="comment-${comment.id}"]`)).toHaveLength(1);
  expect(screen.getByTestId("comment-list").children).toHaveLength(0);
});

it.each(["en", "zh-Hans"] as const)("groups private development and distinguishable drafts in the workflow without consuming a review in %s", async (locale) => {
  setApiInstance(new ApiClient("https://detail.example"));
  state.personalWork = true;
  const scope = collaborationScope(issue.creator.user_id);
  const draftScope = { ...scope, issueId: issue.id };
  const first = preparePersonalWorkTransfer(draftScope, { kind: "delivery", target: { workspaceId: issue.source_workspace.id, issueId: issue.id }, result: "First selected result", basis: "First evidence" });
  const second = preparePersonalWorkTransfer(draftScope, { kind: "delivery", target: first.target, result: "Second selected result", basis: "Second evidence" });
  renderWithI18n(<CollaborationDetail scope={scope} destination={{ view: "participating", issueId: issue.id, commentId: null }} />, { locale });
  const workflow = screen.getByTestId("workflow-mount");
  expect(within(workflow).getByRole("button", { name: "Development entry" })).toBeVisible();
  const buttons = within(workflow).getAllByRole("button", { name: locale === "en" ? "Review delivery draft" : "核对交付草稿" });
  expect(buttons).toHaveLength(2);
  expect(buttons[0]).toHaveAccessibleDescription(locale === "en" ? "Delivery draft 1 Needs review" : "交付草稿 1 待核对");
  expect(buttons[1]).toHaveAccessibleDescription(locale === "en" ? "Delivery draft 2 Needs review" : "交付草稿 2 待核对");
  expect(within(workflow).getByText("Second selected result")).toBeVisible();
  await userEvent.click(buttons[1]!);
  expect(screen.getByTestId("selected-work-result")).toHaveTextContent(second.transferId);
  expect(readPersonalWorkTransfers(draftScope)).toEqual([first, second]);
});

// Core presentation.test.ts owns authority/stage derivation. These assertions own
// only initial reading order and the lifetime of the shared detail composition.
const delivered = {
  id: "00000000-0000-4000-8000-000000000009", issue_id: issue.id, event_seq: "8", lifecycle_epoch: "1",
  author_user_id: issue.handler.user_id, author: issue.handler, created_at: "2026-11-03T01:00:00Z",
  result: "Current result", basis: "Original basis", attachment_ids: [], source_comment_id: null,
  evidence_state: "available" as const, decision: null,
};
const pendingProjection: Partial<CollaborationIssue> = {
  status: "in_review", status_category: "in_review", delivery: { current: delivered, latest: delivered, has_history: true },
};
it("shows the handler and the remaining handoffs instead of a second empty result card, with access to activity", async () => {
  setApiInstance(new ApiClient("https://detail.example"));
  state.projection = { status: "in_progress", status_category: "in_progress", handler: { ...issue.handler, user_id: delivered.id, name: "陈宇" },
    delivery: { current: null, latest: null, has_history: false } };
  renderWithI18n(<CollaborationDetail scope={collaborationScope(issue.creator.user_id)} destination={{ view: "participating", issueId: issue.id, commentId: null }} />, { locale: "zh-Hans" });
  const progress = screen.getByRole("list", { name: "协作进度" });
  expect(progress.querySelector('[aria-current="step"]')).toHaveTextContent("陈宇");
  expect(within(progress).getByText("提交结果")).toBeVisible();
  expect(within(progress).getByText("验收")).toBeVisible();
  expect(screen.getByText("待交付")).toBeVisible();
  expect(screen.queryByText("尚未提交结果。")).not.toBeInTheDocument();
  const history = screen.getByRole("button", { name: "查看流转记录" });
  await userEvent.click(history);
  expect(screen.getByRole("dialog", { name: "操作记录" })).toBeVisible();
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(history).toHaveFocus());
});

it("shows the actual recipient, unblock condition and retained result during an information request", async () => {
  setApiInstance(new ApiClient("https://detail.example"));
  state.projection = { ...pendingProjection, status: "blocked", status_category: "blocked", current_information_request: {
    id: delivered.id, requester: issue.creator, recipient: { ...issue.handler, user_id: delivered.id, name: "Jo" },
    note: "Please verify", created_at: delivered.created_at, return_status: "in_review", return_status_fallback: false,
    block: { protocol_version: 1, state: "complete", unblock_condition: "Attach a test report", estimated_resolution_at: "2026-12-10T15:00:00.000000Z" },
  } };
  renderWithI18n(<CollaborationDetail scope={collaborationScope(issue.creator.user_id)} destination={{ view: "participating", issueId: issue.id, commentId: null }} />);
  const progress = screen.getByRole("list", { name: "Collaboration progress" });
  expect(progress.querySelector('[aria-current="step"]')).toHaveTextContent("Jo");
  expect(within(progress).getByText("Result submitted")).toBeVisible();
  expect(within(screen.getByTestId("workflow-mount")).getByText("Attach a test report")).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "View result" }));
  expect(document.getElementById("delivery")).toHaveFocus();
});

it("leads with the accepted result on fresh entry even after completion advances the lifecycle", () => {
  setApiInstance(new ApiClient("https://detail.example"));
  const accepted = { ...delivered, decision: { kind: "accepted" as const, submission_id: delivered.id, event_seq: "9",
    actor_user_id: issue.creator.user_id, actor: issue.creator, created_at: delivered.created_at, target_user_id: null, reason: null } };
  state.projection = { status: "done", status_category: "done", lifecycle_epoch: "2", delivery: { current: null, latest: accepted, has_history: true } };
  renderWithI18n(<CollaborationDetail scope={collaborationScope(issue.creator.user_id)} destination={{ view: "participating", issueId: issue.id, commentId: null }} />);
  expect(document.getElementById("delivery")!.compareDocumentPosition(document.getElementById("description")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(document.getElementById("delivery")!.compareDocumentPosition(screen.getByTestId("workflow-mount")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.getByRole("list", { name: "Collaboration progress" }).querySelector('[aria-current="step"]')).toBeNull();
});
it.each(["en", "zh-Hans"] as const)("starts a valid pending delivery before requirements and keeps that reading order on refresh in %s", async locale => {
  setApiInstance(new ApiClient("https://detail.example"));
  state.projection = pendingProjection;
  const page = () => <CollaborationDetail scope={collaborationScope(issue.creator.user_id)} destination={{ view: "participating", issueId: issue.id, commentId: null }} />;
  const mounted = renderWithI18n(page(), { locale });
  const delivery = document.getElementById("delivery")!;
  const description = document.getElementById("description")!;
  const composer = screen.getByLabelText("Composer draft");
  expect(delivery.compareDocumentPosition(description) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(delivery.compareDocumentPosition(screen.getByTestId("workflow-mount")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  await userEvent.type(composer, "Keep this draft");
  state.projection = { ...pendingProjection, collaboration_revision: "9007199254740994", status: "done", status_category: "done", delivery: { current: null, latest: delivered, has_history: true } };
  mounted.rerender(page());
  expect(document.getElementById("delivery")).toBe(delivery);
  expect(document.getElementById("description")).toBe(description);
  expect(delivery.compareDocumentPosition(description) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.getByLabelText("Composer draft")).toBe(composer);
  expect(composer).toHaveValue("Keep this draft");
  expect(screen.getByRole("heading", { name: locale === "en" ? "Latest delivery" : "最近一次交付" })).toBeVisible();
});

it.each([
  ["information", { ...pendingProjection, current_information_request: { id: delivered.id, requester: issue.creator, recipient: issue.handler, note: "Supply context", return_status: "in_review", return_status_fallback: false, created_at: delivered.created_at } }],
  ["legacy", { ...pendingProjection, delivery: { current: { ...delivered, evidence_state: "legacy" }, latest: { ...delivered, evidence_state: "legacy" }, has_history: true } }],
  ["completed", { ...pendingProjection, status: "done", status_category: "done", delivery: { current: null, latest: delivered, has_history: true } }],
  ["cancelled", { ...pendingProjection, status: "cancelled", status_category: "cancelled", delivery: { current: null, latest: delivered, has_history: true } }],
] satisfies [string, Partial<CollaborationIssue>][])("starts %s with requirements before the retained delivery", (_stage, projection) => {
  setApiInstance(new ApiClient("https://detail.example"));
  state.projection = projection;
  renderWithI18n(<CollaborationDetail scope={collaborationScope(issue.creator.user_id)} destination={{ view: "participating", issueId: issue.id, commentId: null }} />);
  expect(document.getElementById("description")!.compareDocumentPosition(document.getElementById("delivery")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it("waits for the first valid projection and resets reading order after protected content is removed", () => {
  setApiInstance(new ApiClient("https://detail.example"));
  state.available = false;
  const page = () => <CollaborationDetail scope={collaborationScope(issue.creator.user_id)} destination={{ view: "participating", issueId: issue.id, commentId: null }} />;
  const mounted = renderWithI18n(page());
  state.available = true;
  state.projection = pendingProjection;
  mounted.rerender(page());
  expect(document.getElementById("delivery")!.compareDocumentPosition(document.getElementById("description")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  state.available = false;
  mounted.rerender(page());
  expect(document.getElementById("delivery")).toBeNull();
  state.available = true;
  state.projection = undefined;
  mounted.rerender(page());
  expect(document.getElementById("description")!.compareDocumentPosition(document.getElementById("delivery")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it("keeps an executing visit requirements-first when a delivery arrives, then selects again for a fresh visit", () => {
  setApiInstance(new ApiClient("https://detail.example"));
  const page = () => <CollaborationDetail scope={collaborationScope(issue.creator.user_id)} destination={{ view: "participating", issueId: issue.id, commentId: null }} />;
  const mounted = renderWithI18n(page());
  const description = document.getElementById("description")!;
  const delivery = document.getElementById("delivery")!;
  state.projection = pendingProjection;
  mounted.rerender(page());
  expect(document.getElementById("description")).toBe(description);
  expect(document.getElementById("delivery")).toBe(delivery);
  expect(description.compareDocumentPosition(delivery) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  mounted.unmount();
  renderWithI18n(page());
  expect(document.getElementById("delivery")!.compareDocumentPosition(document.getElementById("description")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it.each(["en", "zh-Hans"] as const)("keeps the main journey visible and task metadata in its resource drawer in %s", async (locale) => {
  setApiInstance(new ApiClient("https://detail.example"));
  const title = locale === "en" ? "Issue details" : "任务信息";
  renderWithI18n(<CollaborationDetail scope={collaborationScope(issue.creator.user_id)} destination={{ view: "participating", issueId: issue.id, commentId: null }} />, { locale });
  const requirements = document.getElementById("description")!;
  const delivery = document.getElementById("delivery")!;
  const discussion = document.getElementById("discussion")!;
  expect(document.getElementById("stage")).toBeNull();
  const resources = screen.getByRole("group", { name: locale === "en" ? "Issue resources" : "任务资料" });
  for (const [before, after] of [[resources, requirements], [requirements, delivery], [delivery, discussion]]) {
    expect(before!.compareDocumentPosition(after!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }
  expect(screen.getByTestId("comment-composer")).toBeVisible();
  expect(screen.getByTestId("fields-mount")).not.toBeVisible();
  expect(screen.getByTestId("knowledge-mount")).not.toBeVisible();
  await userEvent.click(within(resources).getByRole("button", { name: title }));
  const context = screen.getByRole("dialog", { name: title });
  expect(screen.getByTestId("fields-mount")).toBeVisible();
  expect(within(context).getByText(issue.source_workspace.name)).toBeVisible();
});

it("opens reference files directly from requirements without exposing the other auxiliaries", async () => {
  setApiInstance(new ApiClient("https://detail.example"));
  renderWithI18n(<CollaborationDetail scope={collaborationScope(issue.creator.user_id)} destination={{ view: "participating", issueId: issue.id, commentId: null }} />);
  expect(screen.getByTestId("files-mount")).not.toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Files and reference material" }));
  expect(screen.getByTestId("files-mount")).toBeVisible();
  expect(screen.getByRole("dialog", { name: "Attachments" })).toBeVisible();
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(screen.getByRole("button", { name: "Files and reference material" })).toHaveFocus());
  expect(screen.getByTestId("fields-mount")).not.toBeVisible();
  expect(screen.getByTestId("knowledge-mount")).not.toBeVisible();
});

it("reopens and focuses shared context on each explicit anchor navigation", async () => {
  setApiInstance(new ApiClient("https://detail.example"));
  const view = () => <section data-tab-scroll-root="account-detail"><CollaborationDetail scope={collaborationScope(issue.creator.user_id)} destination={{ view: "participating", issueId: issue.id, commentId: null, anchor: "memory" }} /></section>;
  const mounted = renderWithI18n(view());
  const memory = screen.getByTestId("memory-mount");
  expect(memory).toBeVisible();
  await waitFor(() => expect(memory).toHaveFocus());
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(memory).not.toBeVisible());
  screen.getByLabelText("Composer draft").focus();
  navigation.navigationKey += 1;
  mounted.rerender(view());
  expect(memory).toBeVisible();
  await waitFor(() => expect(memory).toHaveFocus());
});

it("reveals the existing draft when following up from the information-only filter", async () => {
  setApiInstance(new ApiClient("https://detail.example"));
  renderWithI18n(<CollaborationDetail scope={collaborationScope(issue.creator.user_id)} destination={{ view: "participating", issueId: issue.id, commentId: null }} />);
  const draft = screen.getByLabelText("Composer draft");
  await userEvent.type(draft, "Still working");
  await userEvent.click(screen.getByRole("button", { name: "Information" }));
  expect(draft).not.toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Follow up" }));
  await waitFor(() => expect(draft).toHaveFocus());
  expect(draft).toBeVisible();
  expect(draft).toHaveValue("Still working");
});

it("shows the loaded range only beside Load more and keeps an older server's unknown total explicit", () => {
  setApiInstance(new ApiClient("https://detail.example"));
  state.pending = false;
  state.total = 5;
  state.hasNextPage = true;
  state.comments = [{ id: "00000000-0000-4000-8000-000000000009", created_at: "2026-10-31T00:00:00Z" }];
  const view = () => <CollaborationDetail scope={collaborationScope(issue.creator.user_id)} destination={{ view: "participating", issueId: issue.id, commentId: null }} />;
  const mounted = renderWithI18n(view());
  expect(screen.getByTestId("knowledge-mount")).toHaveTextContent(issue.id);
  expect(document.querySelector("[data-comment-total]")).toHaveTextContent(/^5$/);
  expect(screen.getByText("5 comments")).toBeInTheDocument();
  expect(screen.getByText("Loaded 1 of 5 comments").parentElement).toContainElement(screen.getByRole("button", { name: "Load more" }));
  expect(screen.getByTestId("comment-list")).toHaveAttribute("data-all-loaded", "false");
  state.total = 1;
  state.hasNextPage = false;
  mounted.rerender(view());
  expect(document.querySelector("[data-comment-total]")).toHaveTextContent(/^1$/);
  expect(screen.getByText("1 comment")).toBeInTheDocument();
  expect(screen.queryByText(/^Loaded /)).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
  expect(screen.getByTestId("comment-list")).toHaveAttribute("data-all-loaded", "true");
  state.total = undefined;
  mounted.rerender(view());
  expect(document.querySelector("[data-comment-total]")).toBeNull();
  expect(screen.getByText("Comment count is unavailable on this server.")).toBeInTheDocument();
});

// The unresolved definition and thread order are core's comment-threads.test.ts matrix.
it.each(["en", "zh-Hans"] as const)("counts unresolved threads beside the heading and focuses the first one in %s", async (locale) => {
  setApiInstance(new ApiClient("https://detail.example"));
  const id = (n: number) => `00000000-0000-4000-8000-0000000000${n}`;
  const at = (minute: number) => `2026-10-19T00:${minute}:00Z`;
  const comment = (n: number, over: Record<string, unknown> = {}) => parseCollaborationComment({ id: id(n), issue_id: issue.id, author_type: "member", author: issue.creator, content: `Comment ${n}`, type: "comment",
    parent_id: null, comment_revision: "1", attachment_ids: [], created_at: at(n), updated_at: at(n), deleted_at: null, resolved_at: null, resolved_by: null, can_edit: false, can_resolve: true, reactions: [], ...over })!;
  state.pending = false;
  state.total = 9;
  state.hasNextPage = true;
  state.comments = [comment(11, { resolved_at: at(50), resolved_by: issue.creator }), comment(12), comment(13, { parent_id: id(12) }),
    comment(14, { deleted_at: at(51), content: "", can_resolve: false }), comment(15)];
  const view = () => <section data-tab-scroll-root="account-detail"><CollaborationDetail scope={collaborationScope(issue.creator.user_id)} destination={{ view: "participating", issueId: issue.id, commentId: null }} /></section>;
  const mounted = renderWithI18n(view(), { locale });
  const en = locale === "en";
  expect(screen.getByTestId("comment-list")).toHaveAttribute("data-threads", "1,2,1,1");
  expect(screen.getByRole("button", { name: en ? "2 unresolved threads in loaded comments" : "已加载评论中有 2 个未解决讨论" })).toBeInTheDocument();
  state.hasNextPage = false;
  mounted.rerender(view());
  await userEvent.click(screen.getByRole("button", { name: en ? "2 unresolved threads" : "2 个未解决讨论" }));
  await waitFor(() => expect(document.getElementById(`comment-${id(12)}`)).toHaveFocus());
  state.comments = [state.comments[0]!, state.comments[3]!];
  mounted.rerender(view());
  expect(screen.queryByRole("button", { name: en ? /unresolved thread/ : /未解决讨论/ })).not.toBeInTheDocument();
});

it("hands each explicit comment navigation to the list so a folded thread can open before focus", () => {
  setApiInstance(new ApiClient("https://detail.example"));
  const commentId = "00000000-0000-4000-8000-000000000009";
  state.pending = false;
  state.comments = [{ id: commentId, created_at: "2026-10-31T00:00:00Z" }];
  navigation.navigationKey = 3;
  // Returning to a tab restores its scroll; it is not a new request to reveal.
  navigation.isScopeResume = true;
  const view = () => <section data-tab-scroll-root="account-detail"><CollaborationDetail scope={collaborationScope(issue.creator.user_id)} destination={{ view: "participating", issueId: issue.id, commentId }} /></section>;
  const mounted = renderWithI18n(view());
  expect(screen.getByTestId("comment-list")).toHaveAttribute("data-reveal", "3:null");
  expect(document.getElementById(`comment-${commentId}`)).not.toHaveFocus();
  navigation.isScopeResume = false;
  mounted.rerender(view());
  expect(screen.getByTestId("comment-list")).toHaveAttribute("data-reveal", `3:${commentId}`);
  expect(document.getElementById(`comment-${commentId}`)).toHaveFocus();
  screen.getByLabelText("Composer draft").focus();
  navigation.navigationKey = 4;
  mounted.rerender(view());
  expect(screen.getByTestId("comment-list")).toHaveAttribute("data-reveal", `4:${commentId}`);
  expect(document.getElementById(`comment-${commentId}`)).toHaveFocus();
});

it("restores an anchored detail on scope resume and refocuses repeated explicit opens", () => {
  setApiInstance(new ApiClient("https://detail.example"));
  const runId = "00000000-0000-4000-8000-000000000009";
  navigation.isScopeResume = true;
  const view = () => <section data-tab-scroll-root="account-detail"><CollaborationDetail scope={collaborationScope(issue.creator.user_id)} destination={{ view: "current", issueId: issue.id, commentId: null, runId }} /></section>;
  const mounted = renderWithI18n(view());
  expect(restoreScroll).toHaveBeenCalledWith(document.querySelector('[data-tab-scroll-root="account-detail"]'));
  expect(document.getElementById("description")).not.toHaveFocus();
  navigation.isScopeResume = false;
  navigation.navigationKey += 1;
  mounted.rerender(view());
  expect(document.getElementById("description")).toHaveFocus();
  screen.getByLabelText("Composer draft").focus();
  mounted.rerender(view());
  expect(screen.getByLabelText("Composer draft")).toHaveFocus();
  navigation.navigationKey += 1;
  mounted.rerender(view());
  expect(document.getElementById("description")).toHaveFocus();
});

it("restores an anchored detail on history traversal without replaying its anchor", () => {
  setApiInstance(new ApiClient("https://detail.example"));
  state.pending = false;
  navigation.isHistoryTraversal = true;
  navigation.isScopeResume = false;
  restoreScroll.mockImplementation((element: HTMLElement | null) => {
    if (element) element.scrollTop = 800;
  });
  renderWithI18n(<section data-tab-scroll-root="account-detail"><CollaborationDetail scope={collaborationScope(issue.creator.user_id)}
    destination={{ view: "participating", issueId: issue.id, commentId: null, anchor: "description" }} /></section>);
  const scrollRoot = document.querySelector<HTMLElement>('[data-tab-scroll-root="account-detail"]')!;
  expect(restoreScroll).toHaveBeenCalledWith(scrollRoot);
  expect(scrollRoot.scrollTop).toBe(800);
  expect(document.getElementById("description")).not.toHaveFocus();
});

// Wire/privacy matrices belong to core's child schema tests. This verifies the
// common detail composition used by account, source, panels and native windows.
it("opens ordinary children in their returned source workspace and downgrades to references after source access changes", async () => {
  setApiInstance(new ApiClient("https://detail.example"));
  const scope = collaborationScope(issue.creator.user_id);
  const child = { id: "00000000-0000-4000-8000-000000000009", identifier: "SRC-9", title: "Independent child", can_open: true };
  state.children = { source_workspace_slug: "actual-source", items: [child] };
  const view = () => <CollaborationDetail scope={scope} destination={{ view: "participating", issueId: issue.id, commentId: null }} />;
  const mounted = renderWithI18n(view());
  await userEvent.click(within(screen.getByRole("group", { name: "Issue resources" })).getByRole("button", { name: /^Sub-issues/ }));
  const section = screen.getByRole("region", { name: "Sub-issues" });
  const link = within(section).getByRole("link", { name: /SRC-9 Independent child/ });
  expect(link).toHaveAttribute("href", `/actual-source/issues/${child.id}`);
  await userEvent.click(link);
  expect(navigation.push).toHaveBeenCalledWith(`/actual-source/issues/${child.id}`);

  state.children = { source_workspace_slug: null, items: [{ ...child, can_open: false }] };
  mounted.rerender(view());
  navigation.prefetch.mockClear();
  await userEvent.hover(within(section).getByText("Independent child"));
  expect(within(section).queryByRole("link")).not.toBeInTheDocument();
  expect(navigation.prefetch).not.toHaveBeenCalled();
});

it("distinguishes missing child support from an explicitly empty projected list", async () => {
  setApiInstance(new ApiClient("https://detail.example"));
  const scope = collaborationScope(issue.creator.user_id);
  const view = () => <CollaborationDetail scope={scope} destination={{ view: "participating", issueId: issue.id, commentId: null }} />;
  const mounted = renderWithI18n(view());
  await userEvent.click(within(screen.getByRole("group", { name: "Issue resources" })).getByRole("button", { name: /^Sub-issues/ }));
  expect(screen.getByText("Sub-issue references are unavailable on this server.")).toBeInTheDocument();
  expect(screen.queryByText("No sub-issues.")).not.toBeInTheDocument();
  state.children = { source_workspace_slug: null, items: [] };
  mounted.rerender(view());
  expect(screen.getByText("No sub-issues.")).toBeInTheDocument();
});

it("falls back from a historical run to the task and copies its human detail anchor", async () => {
  const user = userEvent.setup();
  const clipboard = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
  setApiInstance(new ApiClient("https://detail.example"));
  const runId = "00000000-0000-4000-8000-000000000009";
  renderWithI18n(<section data-tab-scroll-root="account-detail"><CollaborationDetail scope={collaborationScope(issue.creator.user_id)} destination={{ view: "current", issueId: issue.id, commentId: null, runId }} /></section>);
  expect(document.getElementById("description")).toHaveFocus();
  await user.click(screen.getByRole("button", { name: "Copy link" }));
  expect(clipboard).toHaveBeenCalledWith(`https://detail.example/account?view=participating&issue=${issue.id}#description`);
});

it("keeps one comment list and composer across loading, polling and first-comment updates", async () => {
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  setApiInstance(new ApiClient("https://detail.example"));
  const scope = collaborationScope(issue.creator.user_id);
  const view = (id = issue.id) => <CollaborationDetail scope={scope} destination={{ view: "participating", issueId: id, commentId: null }} />;
  const mounted = renderWithI18n(view());
  await userEvent.type(screen.getByLabelText("Composer draft"), "Draft retained across refetch");
  state.pending = false;
  mounted.rerender(view());
  mounted.rerender(view());
  const commentId = "00000000-0000-4000-8000-000000000002";
  state.comments = [{ id: commentId, created_at: "2026-10-19T00:00:00Z" }];
  mounted.rerender(view());
  mounted.rerender(view());
  expect(screen.getAllByTestId("comment-list")).toHaveLength(1);
  expect(document.querySelectorAll(`[id="comment-${commentId}"]`)).toHaveLength(1);
  expect(screen.getAllByTestId("comment-composer")).toHaveLength(1);
  expect(screen.getByLabelText("Composer draft")).toHaveValue("Draft retained across refetch");
  expect(errors.mock.calls.some((call) => String(call[0]).includes("same key"))).toBe(false);

  state.comments = [];
  mounted.rerender(view("00000000-0000-4000-8000-000000000003"));
  expect(screen.getByLabelText("Composer draft")).toHaveValue("");
  expect(screen.getAllByTestId("comment-list")).toHaveLength(1);
});

it("removes an open resource drawer when its protected issue is no longer available", async () => {
  setApiInstance(new ApiClient("https://detail.example"));
  const view = () => <CollaborationDetail scope={collaborationScope(issue.creator.user_id)} destination={{ view: "participating", issueId: issue.id, commentId: null }} />;
  const mounted = renderWithI18n(view());
  await userEvent.click(within(screen.getByRole("group", { name: "Issue resources" })).getByRole("button", { name: "Issue details" }));
  expect(screen.getByRole("dialog")).toBeVisible();
  expect(within(screen.getByRole("dialog")).getByText(issue.source_workspace.name)).toBeVisible();
  state.available = false;
  mounted.rerender(view());
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByText(issue.source_workspace.name)).toBeNull();
  expect(screen.queryByTestId("knowledge-mount")).toBeNull();
});

it("removes all protected content after issue access is denied", () => {
  setApiInstance(new ApiClient("https://detail.example"));const scope = collaborationScope(issue.creator.user_id);
  clearCollaborationAccess(client, scope, issue.id);
  renderWithI18n(<CollaborationDetail scope={scope} destination={{ view: "participating", issueId: issue.id, commentId: null }} />);
  expect(document.getElementById("description")).toBeNull();
  expect(screen.queryByTestId("knowledge-mount")).not.toBeInTheDocument();
  expect(screen.queryByTestId("comment-composer")).not.toBeInTheDocument();
});

it("composes one participant entry immediately after the current handler and outside workflow content", () => {
  setApiInstance(new ApiClient("https://detail.example"));
  renderWithI18n(<CollaborationDetail scope={collaborationScope(issue.creator.user_id)} destination={{ view: "participating", issueId: issue.id, commentId: null }} />);
  const participants = screen.getByRole("button", { name: "Participants" });
  expect(screen.getAllByRole("button", { name: "Participants" })).toHaveLength(1);
  const metadata = participants.closest("dl");
  expect(metadata).not.toBeNull();
  const handler = within(metadata!).getByText("Handler", { selector: "dt" }).parentElement;
  expect(handler?.nextElementSibling).toContainElement(participants);
  expect(screen.getByTestId("workflow-mount")).not.toContainElement(participants);
});
