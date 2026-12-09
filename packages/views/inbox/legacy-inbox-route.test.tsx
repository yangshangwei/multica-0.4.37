import { StrictMode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { WorkspaceSlugProvider } from "@multica/core/paths";
import { workspaceKeys } from "@multica/core/workspace/queries";
import { inboxKeys } from "@multica/core/inbox/queries";
import { issueKeys } from "@multica/core/issues/queries";
import { api, ApiError } from "@multica/core/api";
import { AppLink, NavigationProvider, type NavigationAdapter } from "../navigation";
import enInbox from "../locales/en/inbox.json";
import { LegacyInboxRoute } from "./legacy-inbox-route";

const session = vi.hoisted(() => ({ api: { getSessionScope: () => session.scope }, scope: "session-1", userId: "viewer-1" }));
vi.mock("../i18n", () => ({ useT: () => ({ t: (select: (dictionary: typeof enInbox) => string) => select(enInbox) }) }));
vi.mock("@multica/core/api", async (importOriginal) => ({
  ...await importOriginal<typeof import("@multica/core/api")>(),
  api: { getIssue: vi.fn(), listWorkspaces: vi.fn() },
  getApi: () => session.api,
}));
vi.mock("@multica/core/auth", () => ({ useAuthStore: Object.assign(vi.fn(), { getState: () => ({ user: { id: session.userId } }) }) }));
beforeEach(() => { session.scope = "session-1"; session.userId = "viewer-1"; session.api = { getSessionScope: () => session.scope }; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const ws = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const issue = "33333333-3333-4333-8333-333333333333";
const item = "44444444-4444-4444-8444-444444444444";
const comment = "55555555-5555-4555-8555-555555555555";

function setup(query = "", hash = "", seed?: (client: QueryClient) => void) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  client.setQueryData(workspaceKeys.list(), [{ id: ws, slug: "original" }, { id: other, slug: "active-elsewhere" }]);
  client.setQueryData(inboxKeys.list(ws), []);
  client.setQueryData(inboxKeys.archived(ws), []);
  client.setQueryData(inboxKeys.snoozed(ws), []);
  seed?.(client);
  const navigation: NavigationAdapter = { pathname: "/original/inbox", searchParams: new URLSearchParams(query), hash, replace: vi.fn(), push: vi.fn(), back: vi.fn(), getShareableUrl: (path) => path };
  render(<StrictMode><QueryClientProvider client={client}><WorkspaceSlugProvider slug="original"><NavigationProvider value={navigation}><AppLink href="/account?view=current">Open another section</AppLink><LegacyInboxRoute /></NavigationProvider></WorkspaceSlugProvider></QueryClientProvider></StrictMode>);
  return { client, navigation };
}

it("replaces a legacy fresh entry once with its actual workspace and no selected source", () => {
  const { navigation } = setup();
  expect(navigation.replace).toHaveBeenCalledExactlyOnceWith(`/account?view=inbox&workspace=${ws}`);
});

it.each(["archived", "snoozed"])("preserves the %s selection and comment after resolving the original workspace", (view) => {
  const { navigation } = setup(`view=${view}&issue=${issue}`, `#comment-${comment}`, (client) => {
    client.setQueryData(view === "archived" ? inboxKeys.archived(ws) : inboxKeys.snoozed(ws), [{ id: item, issue_id: issue, read: true, archived: view === "archived", snoozed_until: view === "snoozed" ? "2099-12-08T01:00:00Z" : null, created_at: "2026-12-08T01:00:00.000001Z" }]);
  });
  expect(navigation.replace).toHaveBeenCalledExactlyOnceWith(`/account?view=inbox&source=workspace&workspace=${ws}&filter=${view}&item=${item}&issue=${issue}#comment-${comment}`);
});

it("resolves a legacy human issue identifier using only its source workspace query", () => {
  const { navigation } = setup("issue=SRC-17", "#description", (client) => {
    client.setQueryData(issueKeys.detail(ws, "SRC-17"), { id: issue });
    client.setQueryData(issueKeys.detail(other, "SRC-17"), { id: other });
  });
  expect(navigation.replace).toHaveBeenCalledExactlyOnceWith(`/account?view=inbox&source=workspace&workspace=${ws}&filter=all&issue=${issue}#description`);
});

it("retains a standalone message identity without fetching an issue", () => {
  const { navigation, client } = setup(`issue=${item}`, "", (cache) => {
    cache.setQueryData(inboxKeys.list(ws), [{ id: item, issue_id: null, read: false, created_at: "2026-12-08T01:00:00.000001Z" }]);
  });
  expect(navigation.replace).toHaveBeenCalledExactlyOnceWith(`/account?view=inbox&source=workspace&workspace=${ws}&filter=all&item=${item}`);
  expect(client.getQueryState(issueKeys.detail(ws, item))?.fetchStatus).toBe("idle");
});

it("leaves an invalid view recoverable without opening a fresh unread target", () => {
  const { navigation } = setup("view=invalid");
  expect(screen.getByRole("alert")).toHaveTextContent("This inbox link is invalid");
  expect(navigation.replace).not.toHaveBeenCalled();
});

it("resolves an older message id to the precise current group representative", () => {
  const { navigation } = setup(`issue=${comment}`, "", (client) => {
    client.setQueryData(inboxKeys.list(ws), [
      { id: comment, issue_id: issue, read: false, created_at: "2026-12-08T01:00:00.000001Z" },
      { id: item, issue_id: issue, read: false, created_at: "2026-12-08T01:00:00.000002Z" },
    ]);
  });
  expect(navigation.replace).toHaveBeenCalledExactlyOnceWith(`/account?view=inbox&source=workspace&workspace=${ws}&filter=all&item=${item}&issue=${issue}`);
});

it("preserves a cold notification's exact item while its issue resolves outside the active inbox", () => {
  const { navigation } = setup(`issue=${issue}&item=${item}`, "", (client) => {
    client.setQueryData(issueKeys.detail(ws, issue), { id: issue });
  });
  expect(navigation.replace).toHaveBeenCalledExactlyOnceWith(`/account?view=inbox&source=workspace&workspace=${ws}&filter=all&item=${item}&issue=${issue}`);
});

it("preserves an explicit notification item instead of replacing it with the current group representative", () => {
  const { navigation } = setup(`issue=${issue}&item=${comment}`, "", (client) => {
    client.setQueryData(inboxKeys.list(ws), [{ id: item, issue_id: issue, read: false, created_at: "2026-12-08T01:00:00.000002Z" }]);
  });
  expect(navigation.replace).toHaveBeenCalledExactlyOnceWith(`/account?view=inbox&source=workspace&workspace=${ws}&filter=all&item=${comment}&issue=${issue}`);
});

it("preserves a cold standalone notification after it has left the active inbox", async () => {
  vi.mocked(api.getIssue).mockRejectedValue(new ApiError("not found", 404, "Not Found"));
  const { navigation } = setup(`issue=${item}&item=${item}`);
  await waitFor(() => expect(navigation.replace).toHaveBeenCalledExactlyOnceWith(`/account?view=inbox&source=workspace&workspace=${ws}&filter=all&item=${item}`));
});

it.each(["invalid", `${item}&item=${comment}`])("refuses a malformed or repeated explicit item %s", (value) => {
  const { navigation } = setup(`issue=${issue}&item=${value}`, "", (client) => client.setQueryData(issueKeys.detail(ws, issue), { id: issue }));
  expect(screen.getByRole("alert")).toBeVisible();
  expect(navigation.replace).not.toHaveBeenCalled();
});

it.each([new Error("offline"), new ApiError("forbidden", 403, "Forbidden")])("keeps a failed UUID target lookup recoverable", async (error) => {
  vi.mocked(api.getIssue).mockRejectedValue(error);
  const { navigation } = setup(`issue=${item}`);
  expect(await screen.findByRole("alert")).toBeVisible();
  expect(navigation.replace).not.toHaveBeenCalled();
});

it.each(["workspace", "issue"])("yields to manual navigation before a legacy %s lookup completes", async (pending) => {
  vi.mocked(api.listWorkspaces).mockImplementation(() => new Promise(() => {}));
  vi.mocked(api.getIssue).mockImplementation(() => new Promise(() => {}));
  const { client, navigation } = setup(`issue=${issue}`, "", (cache) => {
    if (pending === "workspace") cache.removeQueries({ queryKey: workspaceKeys.list() });
  });
  fireEvent.click(screen.getByRole("link", { name: "Open another section" }));
  expect(navigation.push).toHaveBeenCalledWith("/account?view=current");
  await act(async () => {
    client.setQueryData(issueKeys.detail(ws, issue), { id: issue });
    client.setQueryData(workspaceKeys.list(), [{ id: ws, slug: "original" }]);
  });
  await waitFor(() => expect(client.getQueryState(issueKeys.detail(ws, issue))?.status).toBe("success"));
  expect(navigation.replace).not.toHaveBeenCalled();
  client.clear();
});

it.each(["viewer", "session", "api"])("does not replace the destination after the %s changes during legacy resolution", async (change) => {
  vi.mocked(api.listWorkspaces).mockImplementation(() => new Promise(() => {}));
  vi.mocked(api.getIssue).mockImplementation(() => new Promise(() => {}));
  const { client, navigation } = setup(`issue=${issue}`, "", (cache) => cache.removeQueries({ queryKey: workspaceKeys.list() }));
  if (change === "viewer") session.userId = "viewer-2";
  else if (change === "session") session.scope = "session-2";
  else session.api = { getSessionScope: () => session.scope };
  await act(async () => {
    client.setQueryData(issueKeys.detail(ws, issue), { id: issue });
    client.setQueryData(workspaceKeys.list(), [{ id: ws, slug: "original" }]);
  });
  await waitFor(() => expect(client.getQueryState(issueKeys.detail(ws, issue))?.status).toBe("success"));
  expect(navigation.replace).not.toHaveBeenCalled();
  client.clear();
});
