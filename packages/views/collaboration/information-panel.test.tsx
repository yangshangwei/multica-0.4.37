import { afterEach, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiClient, setApiInstance } from "@multica/core/api";
import { collaborationScope, parseCollaborationIssue, type CollaborationIssue } from "@multica/core/collaboration";
import { collaborationIssueFixture, withHumanDeliveryContract } from "@multica/core/collaboration/test-fixtures";
import { NavigationProvider } from "../navigation";
import { renderWithI18n } from "../test/i18n";
import { CollaborationInformationPanel } from "./information-panel";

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
const clients: QueryClient[] = [];
afterEach(() => { clients.splice(0).forEach(client => client.clear()); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
function mount({ locale = "en", selected, value = issue, onReady = vi.fn(), returnInformation = vi.fn(), requestInformation = vi.fn(), disabled = false }:
  { locale?: "en" | "zh-Hans"; selected?: string; value?: CollaborationIssue; onReady?: (element: HTMLElement | null) => void; returnInformation?: (element: HTMLElement) => void; requestInformation?: (element: HTMLElement) => void; disabled?: boolean } = {}) {
  setApiInstance(new ApiClient("https://information.example"));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); clients.push(client);
  const content = (handoffId = selected, navigationKey = 0, current = value) => <QueryClientProvider client={client}><NavigationProvider value={{ pathname: "/account", searchParams: new URLSearchParams(), hash: "", push: vi.fn(), replace: vi.fn(), back: vi.fn(), getShareableUrl: path => path }}>
    <CollaborationInformationPanel scope={collaborationScope(id)} issue={current} handoffId={handoffId} navigationKey={navigationKey} onReady={onReady}
      destination={{ view: "participating", issueId: id, commentId: null, informationHandoffId: handoffId }} actions={{ disabled, requestInformation, returnInformation }} />
  </NavigationProvider></QueryClientProvider>;
  const rendered = renderWithI18n(content(), { locale });
  return { ...rendered, onReady, returnInformation, requestInformation, navigate: (handoffId: string | undefined, key: number, current = value) => rendered.rerender(content(handoffId, key, current)) };
}

it.each(["en", "zh-Hans"] as const)("shows the exact question and reply together with truthful next steps in %s", async locale => {
  const fetch = vi.fn(async (_input: string, _init?: RequestInit) => json(exchange)); vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  const view = mount({ locale });
  const panel = await screen.findByRole("region", { name: locale === "en" ? "Information reply" : "补充回复" });
  expect(await within(panel).findByText(question)).toBeVisible();
  expect(within(panel).getByText(answer)).toBeVisible();
  expect(within(panel).getByText(question)).toHaveAttribute("data-resource-policy", "restricted");
  expect(within(panel).getByText("yanfa1")).toBeVisible();
  expect(within(panel).getByText("11052")).toBeVisible();
  expect(within(panel).queryByText(locale === "en" ? "New reply" : "新回复")).toBeNull();
  expect(within(panel).queryByRole("button", { name: locale === "en" ? "Submit information" : "提交补充信息" })).toBeNull();
  await userEvent.click(within(panel).getByRole("button", { name: locale === "en" ? "Ask for more information" : "继续补充提问" }));
  expect(view.requestInformation).toHaveBeenCalledOnce();
  expect(fetch.mock.calls.every(([, init]) => !init?.method || init.method === "GET")).toBe(true);
});

it("offers formal return only for the active request and respects the workflow lock", async () => {
  const active = { id: requestId, requester, recipient, note: question, return_status: "in_progress", return_status_fallback: false, created_at: request.created_at };
  const value = { ...issue, handler: recipient, current_information_request: active };
  vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn(async () => json({ ...exchange, selected_handoff_id: requestId, request: { ...request, resolution: "open" }, response: null }))));
  const view = mount({ value, disabled: true });
  await screen.findByText(question);
  expect(screen.getByRole("button", { name: "Submit information" })).toBeDisabled();
  expect(view.returnInformation).not.toHaveBeenCalled();
});

it("retains an older selected pair while a later request is active and links to current information", async () => {
  const value = { ...issue, current_information_request: { id: nextId, requester, recipient, note: "Later question", return_status: "in_progress", return_status_fallback: false, created_at: request.created_at } };
  const fetch = vi.fn(async (input: string) => { expect(new URL(input).searchParams.get("handoff_id")).toBe(responseId); return json(exchange); });
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  mount({ selected: responseId, value });
  expect(await screen.findByText(answer)).toBeVisible();
  expect(screen.getByText("Earlier information exchange")).toBeVisible();
  expect(screen.getByRole("link", { name: "View current information" })).toHaveAttribute("href", `/account?view=participating&issue=${id}#information-${nextId}`);
  expect(screen.queryByRole("button", { name: "Submit information" })).toBeNull();
  expect(screen.queryByText("Later question")).toBeNull();
});

it("reports failed reads with retry and never replaces a missing original question with a guessed one", async () => {
  let fail = true;
  vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn(async () => fail ? json({}, 503) : json({ ...exchange, request: null, response: { ...response, consumed_request_id: null } }))));
  mount();
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not load collaboration");
  expect(screen.queryByText(answer)).toBeNull();
  fail = false;
  await userEvent.click(screen.getByRole("button", { name: "Refresh" }));
  expect(await screen.findByText(answer)).toBeVisible();
  expect(screen.getByText("The original question is unavailable.")).toBeVisible();
  expect(screen.queryByText(question)).toBeNull();
});

it("keeps the exact loading target and reports readiness again for repeated explicit navigation", async () => {
  let complete!: (response: Response) => void;
  vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn(() => new Promise<Response>(resolve => { complete = resolve; }))));
  const view = mount({ selected: responseId });
  expect(screen.getByRole("status")).toHaveTextContent("Loading information exchange");
  expect(view.onReady).not.toHaveBeenCalled();
  await act(async () => complete(json(exchange)));
  await waitFor(() => expect(view.onReady).toHaveBeenCalledOnce());
  expect(view.onReady).toHaveBeenLastCalledWith(document.getElementById(`information-${responseId}`));
  view.navigate(responseId, 2);
  await waitFor(() => expect(view.onReady).toHaveBeenCalledTimes(2));
});

it("reports a settled null target when a default read confirms no information exchange", async () => {
  let complete!: (response: Response) => void;
  vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn(() => new Promise<Response>(resolve => { complete = resolve; }))));
  const view = mount();
  expect(view.onReady).not.toHaveBeenCalled();
  await act(async () => complete(json({ ...exchange, state: "none", selected_handoff_id: null, request: null, response: null, accounts: [] })));
  await waitFor(() => expect(view.onReady).toHaveBeenCalledExactlyOnceWith(null));
  expect(screen.queryByRole("region")).toBeNull();
});
