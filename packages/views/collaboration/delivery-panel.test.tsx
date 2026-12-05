import { withHumanDeliveryContract } from "@multica/core/collaboration/test-fixtures";
import { afterEach, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiClient, setApiInstance } from "@multica/core/api";
import { collaborationScope, collaborationDeliveryHistoryOptions, parseCollaborationIssue, type CollaborationIssue, type CollaborationSubmission } from "@multica/core/collaboration";
import { collaborationIssueFixture } from "@multica/core/collaboration/test-fixtures";
import { NavigationProvider } from "../navigation";
import { renderWithI18n } from "../test/i18n";
import { CollaborationDeliveryPanel } from "./delivery-panel";

// Core delivery-history/result-operation tests own page, provenance and
// original-intent matrices. This suite exercises the real result disclosures.
vi.mock("../rich-content", () => ({ RichContent: ({ content }: { content: string }) => <p>{content}</p> }));
vi.mock("@multica/core/auth", () => ({ useAuthStore: { getState: () => ({ user: { id: "00000000-0000-4000-8000-000000000001" } }) } }));
const issueId = collaborationIssueFixture.id;
const author = { ...collaborationIssueFixture.handler, user_id: "00000000-0000-4000-8000-000000000002", name: "Result author" };
const current: CollaborationSubmission = {
  id: "00000000-0000-4000-8000-000000000009", issue_id: issueId, event_seq: "8", lifecycle_epoch: "1",
  author_user_id: author.user_id, author, created_at: "2026-11-03T01:00:00Z", result: "Current frozen result",
  basis: "Current verified basis", attachment_ids: [], source_comment_id: "00000000-0000-4000-8000-000000000003",
  evidence_state: "available", decision: null,
};
const prior: CollaborationSubmission = {
  ...current, id: "00000000-0000-4000-8000-000000000008", event_seq: "3", created_at: "2026-11-03T00:00:00Z",
  result: "Earlier frozen result", basis: "Earlier recorded basis", source_comment_id: null,
  decision: {
    kind: "returned", submission_id: "00000000-0000-4000-8000-000000000008", event_seq: "4",
    actor_user_id: issueId, actor: collaborationIssueFixture.creator, created_at: "2026-11-03T00:30:00Z",
    reason: "Cover the missing case", target_user_id: author.user_id,
  },
};
const clients: QueryClient[] = [];
afterEach(() => { clients.splice(0).forEach((client) => client.clear()); localStorage.clear(); vi.unstubAllGlobals(); });

function detail(submission: CollaborationSubmission, completed = false) {
  const issue = parseCollaborationIssue({ ...collaborationIssueFixture, status: completed ? "done" : "in_review", status_category: completed ? "done" : "in_review",
    delivery: { current: completed ? null : submission, latest: submission, has_history: true } });
  if (!issue) throw new Error("Invalid delivery detail fixture");
  return issue;
}
function mount(issue: CollaborationIssue, locale: "en" | "zh-Hans" = "en", options: { submissionId?: string; onSubmissionReady?: (element: HTMLElement) => void } = {}) {
  setApiInstance(new ApiClient("https://server.example"));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  const navigation = { pathname: "/account", searchParams: new URLSearchParams(), hash: "", push: vi.fn(), replace: vi.fn(), back: vi.fn(),
    getShareableUrl: (path: string) => `https://server.example${path}` };
  let instance = 0;
  const view = (next: CollaborationIssue) => <QueryClientProvider client={client}><NavigationProvider value={navigation}>
    <CollaborationDeliveryPanel key={instance} scope={collaborationScope(issueId)} issue={next} {...options} />
    <button>Elsewhere</button>
  </NavigationProvider></QueryClientProvider>;
  const rendered = renderWithI18n(view(issue), { locale });
  return { ...rendered, rerenderIssue: (next: CollaborationIssue) => rendered.rerender(view(next)), remountIssue: (next: CollaborationIssue) => { instance++; rendered.rerender(view(next)); }, client };

}

it("opens and locates an exact linked submission through bounded existing history pages", async () => {
  const ready = vi.fn();
  const fetch = vi.fn(async (url: string) => new Response(JSON.stringify(new URL(url).searchParams.has("cursor")
    ? { issue_id: issueId, items: [prior], next_cursor: null }
    : { issue_id: issueId, items: [current], next_cursor: "older" })));
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  mount(detail(current), "en", { submissionId: prior.id, onSubmissionReady: ready });
  await waitFor(() => expect(ready).toHaveBeenCalledOnce());
  expect(ready.mock.calls[0]?.[0]).toHaveAttribute("id", `delivery-${prior.id}`);
  expect(within(ready.mock.calls[0]?.[0]).getByText(prior.result!)).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("keeps exact current and earlier results distinct while loading prior decisions and only selected evidence", async () => {
  const file = { id: "00000000-0000-4000-8000-000000000010", draft_id: current.id, issue_id: issueId, intended_issue_id: issueId,
    source_workspace_id: issueId, uploader_user_id: author.user_id, name: "retained.txt", content_type: "text/plain", size_bytes: 5,
    version: "9007199254740993", created_at: current.created_at, delivered_at: current.created_at };
  const selected = { ...current, attachment_ids: [file.id] };
  const historyReads = vi.fn(async (url: string) => new Response(JSON.stringify(new URL(url).searchParams.has("cursor")
    ? { issue_id: issueId, items: [prior], next_cursor: null }
    : { issue_id: issueId, items: [selected], next_cursor: "older-results" })));
  const fetch = vi.fn(async (url: string, _init?: RequestInit) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/acceptance-submissions")) return historyReads(url);
    if (path.endsWith("/attachments")) return new Response(JSON.stringify({ issue_id: issueId, attachments: [file,
      { ...file, id: "00000000-0000-4000-8000-000000000011", name: "other.txt" }] }));
    throw new Error(`Unexpected result request: ${path}`);
  });
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  mount(detail(selected));
  const panel = screen.getByRole("region", { name: "Current delivery" });
  expect(within(panel).getByText(selected.result!)).toBeInTheDocument();
  expect(within(panel).getByText(selected.basis!)).toBeInTheDocument();
  expect(within(panel).getByText(author.name)).toBeInTheDocument();
  expect(panel.querySelector("time")).toHaveAttribute("datetime", selected.created_at);
  expect(await within(panel).findByRole("button", { name: "Download retained.txt" })).toBeInTheDocument();
  expect(within(panel).queryByText("other.txt")).not.toBeInTheDocument();
  expect(within(panel).getByRole("link", { name: "Open the source comment" })).toHaveAttribute("href", `/account?view=participating&issue=${issueId}#comment-${current.source_comment_id}`);
  expect(historyReads).not.toHaveBeenCalled();
  const history = screen.getByRole("region", { name: "Earlier results and decisions" });
  await userEvent.click(within(history).getByRole("button", { name: "View earlier results and decisions" }));
  await waitFor(() => expect(historyReads).toHaveBeenCalledTimes(1));
  expect(within(history).queryByText("No earlier results.")).not.toBeInTheDocument();
  expect(within(history).queryByText(prior.result!)).not.toBeInTheDocument();
  await userEvent.click(within(history).getByRole("button", { name: "Load more" }));
  await userEvent.click(await within(history).findByRole("button", { name: /Result author.*Returned for revision/ }));
  expect(await within(history).findByText(prior.result!)).toBeVisible();
  const earlier = history.querySelector<HTMLElement>(`[data-submission-id="${prior.id}"]`)!;
  expect(within(earlier).getByText(prior.basis!)).toBeInTheDocument();
  expect(within(earlier).getByText("Returned for revision")).toBeInTheDocument();
  expect(within(earlier).getByText(prior.decision!.reason!)).toBeInTheDocument();
  expect(panel.querySelectorAll(`[data-submission-id="${current.id}"]`)).toHaveLength(1);
  expect(historyReads.mock.calls[1]?.[0]).toContain("cursor=older-results");
  expect(fetch.mock.calls.every(([, init]) => (init?.method ?? "GET") === "GET")).toBe(true);
});

it("keeps the current result readable when earlier history is unavailable and retries the read", async () => {
  let reads = 0;
  const fetch = vi.fn(async (url: string, _init?: RequestInit) => {
    const path = new URL(url).pathname;
    if (!path.endsWith("/acceptance-submissions")) throw new Error(`Unexpected result request: ${path}`);
    return ++reads === 1 ? new Response(JSON.stringify({ error: "Unavailable" }), { status: 503 })
      : new Response(JSON.stringify({ issue_id: issueId, items: [current, prior], next_cursor: null }));
  });
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  mount(detail(current));
  const panel = screen.getByRole("region", { name: "Current delivery" });
  const history = screen.getByRole("region", { name: "Earlier results and decisions" });
  await userEvent.click(within(history).getByRole("button", { name: "View earlier results and decisions" }));
  expect(await within(history).findByRole("alert")).toBeInTheDocument();
  expect(within(panel).getByText(current.result!)).toBeInTheDocument();
  expect(within(history).queryByText("No earlier results.")).not.toBeInTheDocument();
  await userEvent.click(within(history).getByRole("button", { name: "Refresh" }));
  await userEvent.click(await within(history).findByRole("button", { name: /Result author.*Returned for revision/ }));
  expect(await within(history).findByText(prior.result!)).toBeVisible();
  expect(reads).toBe(2);
  expect(fetch.mock.calls.every(([, init]) => (init?.method ?? "GET") === "GET")).toBe(true);
});

it("shows the accepted completion note without an empty basis section", () => {
  const accepted: CollaborationSubmission = { ...current, basis: "", decision: {
    kind: "accepted", submission_id: current.id, event_seq: "9", actor_user_id: current.author_user_id,
    actor: current.author, created_at: current.created_at, reason: null, target_user_id: null,
  } };
  mount(detail(accepted, true));
  const panel = screen.getByRole("region", { name: "Latest delivery" });
  expect(within(panel).getByText(current.result!)).toBeVisible();
  expect(within(panel).getByText("Accepted", { exact: true })).toBeVisible();
  expect(within(panel).queryByRole("heading", { name: "Basis" })).not.toBeInTheDocument();
});

it("shows unavailable legacy basis and author without inventing an acceptance", () => {
  const legacy: CollaborationSubmission = { ...current, lifecycle_epoch: null, author: null, basis: null, source_comment_id: null, evidence_state: "legacy" };
  mount(detail(legacy));
  const panel = screen.getByRole("region", { name: "Current delivery" });
  expect(within(panel).getByText(legacy.result!)).toBeInTheDocument();
  expect(within(panel).getByText("The basis is unavailable.")).toBeInTheDocument();
  expect(within(panel).getByText("Delivery evidence is unavailable. Revise or resubmit before acceptance.")).toBeInTheDocument();
  expect(within(panel).queryByText("Accepted", { exact: true })).not.toBeInTheDocument();
  expect(within(panel).queryByText("Decision by")).not.toBeInTheDocument();
});

it.each([
  ["en", "No initiator acceptance is recorded for this result.", "Accepted"],
  ["zh-Hans", "此结果未记录发起人验收。", "已验收"],
] as const)("shows factual completion without a linked initiator decision in %s", (locale, message, accepted) => {
  mount(detail(current, true), locale);
  const panel = screen.getByRole("region", { name: locale === "en" ? "Latest delivery" : "最近一次交付" });
  expect(within(panel).getByText(current.result!)).toBeInTheDocument();
  expect(within(panel).getByText(message)).toBeInTheDocument();
  expect(within(panel).queryByText(accepted, { exact: true })).not.toBeInTheDocument();
});


it.each([true, false])("replaces confirmed empty history without stealing focus (trigger focused: %s)", async keepFocus => {
  let finish!: (value: Response) => void;
  const fetch = vi.fn(() => new Promise<Response>(resolve => { finish = resolve; }));
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  const mounted = mount(detail(current));
  expect(fetch).not.toHaveBeenCalled();
  const history = screen.getByRole("region", { name: "Earlier results and decisions" });
  const trigger = within(history).getByRole("button", { name: "View earlier results and decisions" });
  await userEvent.click(trigger);
  expect(trigger).toHaveFocus();
  await waitFor(() => expect(fetch).toHaveBeenCalledOnce());
  expect(within(history).queryByText("No earlier results.")).not.toBeInTheDocument();
  if (!keepFocus) await userEvent.click(screen.getByRole("button", { name: "Elsewhere" }));
  await act(async () => finish(new Response(JSON.stringify({ issue_id: issueId, items: [current], next_cursor: null }))));
  expect(await within(history).findByText("No earlier results.")).toBeVisible();
  expect(within(history).queryByRole("button", { name: "View earlier results and decisions" })).not.toBeInTheDocument();
  if (keepFocus) expect(history).toHaveFocus();
  else expect(screen.getByRole("button", { name: "Elsewhere" })).toHaveFocus();
  mounted.rerenderIssue({ ...detail(current), collaboration_revision: "9007199254740994" });
  expect(within(history).queryByText("No earlier results.")).not.toBeInTheDocument();
  expect(within(history).getByRole("button", { name: "View earlier results and decisions" })).toHaveAttribute("aria-expanded", "false");
  expect(fetch).toHaveBeenCalledOnce();
});

it("does not certify empty history when the issue observation changes during the read", async () => {
  let finish!: (value: Response) => void;
  const fetch = vi.fn(() => new Promise<Response>(resolve => { finish = resolve; }));
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  const mounted = mount(detail(current));
  await userEvent.click(screen.getByRole("button", { name: "View earlier results and decisions" }));
  await waitFor(() => expect(fetch).toHaveBeenCalledOnce());
  mounted.rerenderIssue({ ...detail(current), collaboration_revision: "9007199254740994" });
  await act(async () => finish(new Response(JSON.stringify({ issue_id: issueId, items: [current], next_cursor: null }))));
  expect(screen.queryByText("No earlier results.")).not.toBeInTheDocument();
  expect(await screen.findByRole("button", { name: "Refresh" })).toBeVisible();
  expect(fetch).toHaveBeenCalledOnce();
});

it("stops automatic historical target discovery after a failed page and keeps explicit recovery", async () => {
  const fetch = vi.fn(async (url: string) => new URL(url).searchParams.has("cursor")
    ? new Response(JSON.stringify({ error: "Unavailable" }), { status: 503 })
    : new Response(JSON.stringify({ issue_id: issueId, items: [current], next_cursor: "older" })));
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  const ready = vi.fn();
  mount(detail(current), "en", { submissionId: prior.id, onSubmissionReady: ready });
  expect(await screen.findByRole("alert")).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(2);
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 40)); });
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(ready).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Refresh" })).toBeVisible();
  expect(screen.getByText(current.result!)).toBeVisible();
});


it("does not reuse cached empty success as a new observer's confirmed absence or fetch while closed", async () => {
  const fetch = vi.fn(async () => new Response(JSON.stringify({ issue_id: issueId, items: [current], next_cursor: null })));
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  const mounted = mount(detail(current));
  await userEvent.click(screen.getByRole("button", { name: "View earlier results and decisions" }));
  expect(await screen.findByText("No earlier results.")).toBeVisible();
  mounted.remountIssue(detail(current));
  expect(screen.queryByText("No earlier results.")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "View earlier results and decisions" })).toHaveAttribute("aria-expanded", "false");
  expect(fetch).toHaveBeenCalledOnce();
  await userEvent.click(screen.getByRole("button", { name: "View earlier results and decisions" }));
  expect(await screen.findByText("No earlier results.")).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(2);
  await act(async () => { await mounted.client.invalidateQueries(); });
  expect(screen.queryByText("No earlier results.")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "View earlier results and decisions" })).toHaveAttribute("aria-expanded", "false");
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("does not fetch history for a link to the displayed record", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  const ready = vi.fn();
  mount(detail(current), "en", { submissionId: current.id, onSubmissionReady: ready });
  await waitFor(() => expect(ready).toHaveBeenCalledOnce());
  expect(ready.mock.calls[0]?.[0]).toHaveAttribute("id", `delivery-${current.id}`);
  expect(fetch).not.toHaveBeenCalled();
});

it("bounds automatic target lookup to ten pages and permits the next explicit read", async () => {
  let page = 0;
  const fetch = vi.fn(async () => {
    page++;
    return new Response(JSON.stringify(page === 11 ? { issue_id: issueId, items: [prior], next_cursor: null }
      : { issue_id: issueId, items: [{ ...prior, id: `00000000-0000-4000-8000-${String(100 + page).padStart(12, "0")}`, event_seq: String(100 - page), decision: null }], next_cursor: `page-${page}` }));
  });
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  const ready = vi.fn();
  mount(detail(current), "en", { submissionId: prior.id, onSubmissionReady: ready });
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(10));
  expect(ready).not.toHaveBeenCalled();
  expect(screen.queryByText("No earlier results.")).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Load more" }));
  await waitFor(() => expect(ready).toHaveBeenCalledOnce());
  expect(fetch).toHaveBeenCalledTimes(11);
  expect(ready.mock.calls[0]?.[0]).toHaveAttribute("id", `delivery-${prior.id}`);
  expect(screen.getByText(prior.result!)).toBeVisible();
});


it("keeps an exhausted absent deep link truthful without repeatedly reopening or fetching history", async () => {
  const fetch = vi.fn(async () => new Response(JSON.stringify({ issue_id: issueId, items: [current], next_cursor: null })));
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  const ready = vi.fn();
  mount(detail(current), "en", { submissionId: prior.id, onSubmissionReady: ready });
  expect(await screen.findByText("No earlier results.")).toBeVisible();
  expect(screen.getByText("This delivery is not in the loaded history. Load earlier results to continue.")).toBeVisible();
  expect(screen.queryByRole("button", { name: "View earlier results and decisions" })).not.toBeInTheDocument();
  expect(ready).not.toHaveBeenCalled();
  expect(fetch).toHaveBeenCalledOnce();
});

it("never treats a manual cache write as a successful empty-history observation", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  const mounted = mount(detail(current));
  await act(async () => mounted.client.setQueryData(collaborationDeliveryHistoryOptions(mounted.client, collaborationScope(issueId), issueId).queryKey,
    { pages: [{ issue_id: issueId, items: [current], next_cursor: null }], pageParams: [undefined] }));
  expect(screen.queryByText("No earlier results.")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "View earlier results and decisions" })).toHaveAttribute("aria-expanded", "false");
  expect(fetch).not.toHaveBeenCalled();
});
