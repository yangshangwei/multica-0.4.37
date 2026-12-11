import { beforeEach, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { AccountDestination } from "@multica/core/paths";
import { AccountWorkbenchRoute } from "./account-workbench-route";

const state = vi.hoisted(() => ({
  navigation: { pathname: "/account", searchParams: new URLSearchParams(), hash: "", replace: vi.fn() },
  page: vi.fn(),
}));
vi.mock("@multica/views/navigation", async (original) => ({ ...await original<typeof import("@multica/views/navigation")>(), useNavigation: () => state.navigation }));
vi.mock("@multica/views/i18n", () => ({ useT: (namespace: string) => ({ t: (selector: (value: unknown) => string) => selector({ title: namespace === "docs" ? "Docs" : "Changelog", page: { title: namespace === "inbox" ? "Inbox" : "Collaboration" }, notifications: { title: "Collaboration notifications" } }) }) }));
vi.mock("@multica/views/inbox", () => ({ InvalidInboxDestination: () => <p>Invalid inbox link</p> }));
vi.mock("@multica/views/docs", () => ({ DocsPage: ({ slug }: { slug?: string }) => <p>Docs content {slug ?? "index"}</p> }));
vi.mock("@multica/views/changelog", () => ({ ChangelogPage: () => <p>Changelog content</p> }));
vi.mock("@multica/views/collaboration", () => ({ AccountWorkbenchPage: (props: { destination: AccountDestination; administrationHref: string; navigationInSidebar: boolean }) => {
  state.page(props);
  return <p>Workbench content</p>;
} }));

beforeEach(() => {
  state.navigation.searchParams = new URLSearchParams();
  state.navigation.hash = "";
  state.navigation.replace.mockClear();
  state.page.mockClear();
});

it("keeps explicit account view and anchored issue selection while the sidebar owns navigation", () => {
  const issueId = "00000000-0000-4000-8000-000000000001";
  const runId = "00000000-0000-4000-8000-000000000002";
  state.navigation.searchParams = new URLSearchParams({ view: "participating", issue: issueId });
  state.navigation.hash = `#run-${runId}`;
  const view = render(<AccountWorkbenchRoute />);
  expect(state.page).toHaveBeenLastCalledWith({
    destination: { view: "participating", issueId, commentId: null, runId },
    administrationHref: "/admin/collaboration", navigationInSidebar: true,
  });
  state.navigation.searchParams = new URLSearchParams({ view: "current" });
  state.navigation.hash = "";
  view.rerender(<AccountWorkbenchRoute />);
  expect(state.page).toHaveBeenLastCalledWith({
    destination: { view: "current", issueId: null, commentId: null },
    administrationHref: "/admin/collaboration", navigationInSidebar: true,
  });
  expect(state.navigation.replace).not.toHaveBeenCalled();
});

it("opens deployment docs and changelog in the account scope", () => {
  state.navigation.searchParams = new URLSearchParams({ view: "current", help: "docs", page: "developers/contributing" });
  const view = render(<AccountWorkbenchRoute />);
  expect(screen.getByText("Docs content developers/contributing")).toBeInTheDocument();
  expect(state.page).not.toHaveBeenCalled();
  expect(state.navigation.replace).not.toHaveBeenCalled();
  expect(document.title).toBe("Docs | Multica");

  state.navigation.searchParams = new URLSearchParams({ view: "current", help: "changelog" });
  view.rerender(<AccountWorkbenchRoute />);
  expect(screen.getByText("Changelog content")).toBeInTheDocument();
  expect(document.title).toBe("Changelog | Multica");
});

it("normalizes an invalid account destination without mounting private content", () => {
  state.navigation.searchParams = new URLSearchParams({ view: "invalid" });
  render(<AccountWorkbenchRoute />);
  expect(screen.queryByText("Workbench content")).toBeNull();
  expect(state.navigation.replace).toHaveBeenCalledWith("/account?view=current");
});

it("dispatches notification filter and exact selection while updating the document title", () => {
  const issueId = "00000000-0000-4000-8000-000000000001";
  const notificationId = "00000000-0000-4000-8000-000000000002";
  state.navigation.searchParams = new URLSearchParams({ view: "notifications", filter: "archived", notification: notificationId, issue: issueId });
  state.navigation.hash = "#description";
  const view = render(<AccountWorkbenchRoute />);
  expect(state.page).not.toHaveBeenCalled();
  expect(state.navigation.replace).toHaveBeenCalledExactlyOnceWith(`/account?view=inbox&source=collaboration&filter=archived&notification=${notificationId}&issue=${issueId}#description`);
  expect(document.title).toBe("Inbox | Multica");
  state.navigation.searchParams = new URLSearchParams({ view: "participating" });
  state.navigation.hash = "";
  view.rerender(<AccountWorkbenchRoute />);
  expect(document.title).toBe("Collaboration | Multica");
  expect(state.navigation.replace).toHaveBeenCalledTimes(1);
});

it("keeps malformed inbox links recoverable without guessing another destination", () => {
  state.navigation.searchParams = new URLSearchParams({ view: "inbox", source: "workspace", workspace: "invalid" });
  render(<AccountWorkbenchRoute />);
  expect(screen.getByText("Invalid inbox link")).toBeInTheDocument();
  expect(state.page).not.toHaveBeenCalled();
  expect(state.navigation.replace).not.toHaveBeenCalled();
});
