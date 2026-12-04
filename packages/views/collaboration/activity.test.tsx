import { withHumanDeliveryContract } from "@multica/core/collaboration/test-fixtures";
import { afterEach, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiClient, setApiInstance } from "@multica/core/api";
import { collaborationScope } from "@multica/core/collaboration";
import type { AccountDestination } from "@multica/core/paths";
import { NavigationProvider } from "../navigation";
import { renderWithI18n } from "../test/i18n";
import { CollaborationActivity } from "./activity";

const id = "00000000-0000-4000-8000-000000000001";
const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
vi.mock("@multica/core/auth", () => ({ useAuthStore: { getState: () => ({ user: { id: "00000000-0000-4000-8000-000000000001" } }) } }));
afterEach(() => { client.clear(); vi.unstubAllGlobals(); });

// Wire validation and malformed-event cases live in core/collaboration/activity-schema.test.ts.
it.each([
  { locale: "zh-Hans" as const, labels: ["已解决讨论", "已取消解决讨论", "已添加评论表情回应", "已移除评论表情回应", "已添加任务表情回应", "已移除任务表情回应"], openComment: "查看评论", unavailable: "此事件的详细记录暂不可用。" },
  { locale: "en" as const, labels: ["Thread resolved", "Thread reopened", "Comment reaction added", "Comment reaction removed", "Issue reaction added", "Issue reaction removed"], openComment: "Open comment", unavailable: "Detailed records are unavailable for this event." },
])("shows discussion actions, emoji and exact comment links in $locale", async ({ locale, labels, openComment, unavailable }) => {
  const events = [
    { kind: "discussion_comment_resolve", comment_id: id },
    { kind: "discussion_comment_unresolve", comment_id: id },
    { kind: "discussion_comment_add_reaction", comment_id: id, emoji: "👍" },
    { kind: "discussion_comment_remove_reaction", comment_id: id, emoji: "👍🏽" },
    { kind: "discussion_issue_add_reaction", comment_id: null, emoji: "🎉" },
    { kind: "discussion_issue_remove_reaction", comment_id: null, emoji: "❤️" },
  ];
  setApiInstance(new ApiClient("https://server.example"));
  vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn(async () => new Response(JSON.stringify({ issue_id: id, next_cursor: null,
    items: events.map((event, index) => ({ id: `00000000-0000-4000-8000-${String(index + 2).padStart(12, "0")}`, issue_id: id,
      event_seq: String(events.length - index), actor: { user_id: id, name: "yanfa1", avatar_url: "", external: false }, created_at: "2026-12-04T02:19:26Z",
      details_available: true, target: null, handoff: null, changes: [], ...event })),
  })))));
  renderWithI18n(<QueryClientProvider client={client}><NavigationProvider value={{ pathname: "/account", searchParams: new URLSearchParams(), hash: "", push: vi.fn(), replace: vi.fn(), back: vi.fn(), getShareableUrl: path => path }}>
    <CollaborationActivity scope={collaborationScope(id)} destination={{ view: "participating", issueId: id, commentId: null }} />
  </NavigationProvider></QueryClientProvider>, { locale });
  await screen.findByText(labels[0]!);
  const rows = screen.getAllByRole("listitem");
  expect(rows).toHaveLength(events.length);
  events.forEach((event, index) => {
    const row = within(rows[index]!);
    expect(row.getByText(labels[index]!)).toBeVisible();
    expect(row.getByText("yanfa1")).toBeVisible();
    if (event.emoji) expect(row.getByText(event.emoji)).toBeVisible();
    if (event.comment_id) expect(row.getByRole("link", { name: openComment })).toHaveAttribute("href", `/account?view=participating&issue=${id}#comment-${id}`);
    else expect(row.queryByRole("link", { name: openComment })).toBeNull();
  });
  expect(screen.queryByText(unavailable)).toBeNull();
});

it("reports activity read failures to the drawer entry and clears attention after retry", async () => {
  setApiInstance(new ApiClient("https://server.example"));
  const fetch = vi.fn().mockRejectedValueOnce(new TypeError("Offline"))
    .mockResolvedValue(new Response(JSON.stringify({ issue_id: id, items: [], next_cursor: null })));
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  const status = vi.fn();
  renderWithI18n(<QueryClientProvider client={client}><CollaborationActivity scope={collaborationScope(id)}
    destination={{ view: "participating", issueId: id, commentId: null }} onStatusChange={status} /></QueryClientProvider>);
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not load collaboration. Try again.");
  await waitFor(() => expect(status).toHaveBeenLastCalledWith({ attention: true }));
  await userEvent.click(screen.getByRole("button", { name: "Refresh" }));
  await waitFor(() => expect(status).toHaveBeenLastCalledWith({ attention: false }));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(2);
});

it.each([
  [{ view: "participating", issueId: id, commentId: null, runId: id }, `/account?view=participating&issue=${id}#comment-${id}`],
  [{ view: "notifications", notificationView: "archived", notificationId: id, issueId: id, commentId: null, runId: id }, `/account?view=notifications&filter=archived&notification=${id}&issue=${id}#comment-${id}`],
  [{ view: "notifications", notificationView: "all", notificationId: id, issueId: id, commentId: null, informationHandoffId: id }, `/account?view=notifications&filter=all&notification=${id}&issue=${id}#comment-${id}`],
] satisfies [AccountDestination, string][])("keeps the originating page when opening a linked activity comment", async (destination, href) => {
  setApiInstance(new ApiClient("https://server.example"));
  vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn(async () => new Response(JSON.stringify({ issue_id: id, next_cursor: null, items: [{
    id, issue_id: id, event_seq: "1", kind: "comment_created", actor: null, created_at: "2026-11-21T10:00:00Z",
    details_available: true, target: null, handoff: null, comment_id: id, changes: [],
  }] })))));
  renderWithI18n(<QueryClientProvider client={client}><NavigationProvider value={{ pathname: "/account", searchParams: new URLSearchParams(), hash: "", push: vi.fn(), replace: vi.fn(), back: vi.fn(), getShareableUrl: path => path }}>
    <CollaborationActivity scope={collaborationScope(id)} destination={destination} />
  </NavigationProvider></QueryClientProvider>);
  expect(await screen.findByRole("link", { name: "Open comment" })).toHaveAttribute("href", href);
});
