import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { SystemNotificationPayload } from "@multica/core/platform";
import type { Workspace } from "@multica/core/types";
import { workspaceListOptions } from "@multica/core/workspace/queries";
import { NavigationProvider, useNavigation, type NavigationAdapter } from "@multica/views/navigation";
import { WebProviders } from "./web-providers";

// Core notification-path.test.ts owns the path matrix. These tests exercise
// the registered bridge and its authenticated provider lifetime across scopes.
const state = vi.hoisted(() => ({
  click: null as ((payload: SystemNotificationPayload) => void) | null,
  push: vi.fn(),
  pathname: "/current/issues",
  status: "authenticated",
  user: { id: "viewer", requires_account_setup: false, requires_password_change: false },
}));
let client: QueryClient;
let navigation: NavigationAdapter;
const workspaceId = "11111111-1111-4111-8111-111111111111";
const itemId = "22222222-2222-4222-8222-222222222222";
const issueId = "33333333-3333-4333-8333-333333333333";
const payload: SystemNotificationPayload = { slug: "original", itemId, issueKey: issueId, title: "Message", body: "" };
const workspace: Workspace = {
  id: workspaceId,
  name: "Original workspace",
  slug: "original",
  description: null,
  context: null,
  settings: {},
  repos: [],
  issue_prefix: "SRC",
  avatar_url: null,
  created_at: "2026-12-09T00:00:00Z",
  updated_at: "2026-12-09T00:00:00Z",
};

vi.mock("@multica/core/auth", () => ({ useAuthStore: (selector: (value: typeof state) => unknown) => selector(state) }));
vi.mock("@multica/core/platform", async (importOriginal) => ({
  ...await importOriginal<typeof import("@multica/core/platform")>(),
  CoreProvider: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  registerSystemNotificationClickHandler: (click: typeof state.click) => { state.click = click; },
}));
vi.mock("@multica/views/auth", () => ({ PasswordForm: () => <p>Password required</p> }));
vi.mock("@/platform/admin-session-boundary", () => ({ AdminSessionBoundary: () => null }));
vi.mock("@/platform/navigation", () => ({
  WebNavigationProvider: ({ children }: { children: ReactNode }) => <NavigationProvider value={{
    pathname: state.pathname, searchParams: new URLSearchParams(), hash: "", push: state.push,
    replace: vi.fn(), back: vi.fn(), getShareableUrl: (path) => path,
  }}>{children}</NavigationProvider>,
}));
vi.mock("@/platform/scroll-restoration", () => ({ WebScrollRestorationProvider: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/platform/scope-shell", () => ({ WebScopeShell: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/features/auth/device-identity", () => ({ loadOrCreateWebDeviceIdentity: () => undefined }));

function Probe() { navigation = useNavigation(); return null; }
function tree() { return <WebProviders locale="en" resources={{}}><Probe /></WebProviders>; }
beforeEach(() => {
  state.click = null; state.push.mockClear(); state.pathname = "/current/issues"; state.status = "authenticated";
  state.user = { id: "viewer", requires_account_setup: false, requires_password_change: false };
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
});
afterEach(() => { cleanup(); client.clear(); vi.restoreAllMocks(); });

it("navigates a cold notification synchronously and cannot overwrite a later manual navigation", async () => {
  const fetch = vi.spyOn(client, "fetchQuery");
  render(tree());
  const before = navigation.getNavigationAttemptKey?.();
  act(() => {
    state.click?.(payload);
    expect(state.push).toHaveBeenCalledExactlyOnceWith(`/original/inbox?issue=${issueId}&item=${itemId}`);
    expect(navigation.getNavigationAttemptKey?.()).not.toBe(before);
    navigation.push("/account?view=participating");
  });
  await act(async () => { client.setQueryData(workspaceListOptions().queryKey, [workspace]); });
  expect(state.push.mock.calls.map(([path]) => path)).toEqual([`/original/inbox?issue=${issueId}&item=${itemId}`, "/account?view=participating"]);
  expect(fetch).not.toHaveBeenCalled();
});

it("keeps the handler mounted on account entry and processes consecutive clicks with the cached source", () => {
  const view = render(tree());
  const handler = state.click;
  state.pathname = "/account";
  view.rerender(tree());
  expect(state.click).toBe(handler);
  client.setQueryData(workspaceListOptions().queryKey, [workspace]);
  act(() => { state.click?.(payload); state.click?.({ ...payload, slug: "another" }); });
  expect(state.push.mock.calls.map(([path]) => path)).toEqual([
    `/account?view=inbox&source=workspace&workspace=${workspaceId}&filter=all&item=${itemId}&issue=${issueId}`,
    `/another/inbox?issue=${issueId}&item=${itemId}`,
  ]);
});

it("registers only after authentication, ignores unresolved sources and retires on logout", () => {
  state.status = "unauthenticated";
  const view = render(tree());
  expect(state.click).toBeNull();
  state.status = "authenticated";
  view.rerender(tree());
  expect(state.click).toBeTypeOf("function");
  act(() => state.click?.({ ...payload, slug: "" }));
  expect(state.push).not.toHaveBeenCalled();
  state.status = "unauthenticated";
  view.rerender(tree());
  expect(state.click).toBeNull();
});

it.each(["requires_account_setup", "requires_password_change"] as const)("defers registration while %s blocks account entry", (flag) => {
  state.user[flag] = true;
  render(tree());
  expect(state.click).toBeNull();
});
