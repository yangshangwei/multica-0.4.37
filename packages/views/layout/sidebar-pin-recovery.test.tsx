import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ApiError } from "@multica/core/api";
import { SidebarProvider } from "@multica/ui/components/ui/sidebar";
import type { PinnedItem } from "@multica/core/types";
import { NavigationProvider } from "../navigation";
import { renderWithI18n } from "../test/i18n";
import { PinRow } from "./app-sidebar";
import { useLayoutEffect } from "react";

const { read } = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("@multica/core/issues/queries", () => ({ issueDetailOptions: () => ({ queryKey: ["pin-detail"], queryFn: read }) }));
vi.mock("@multica/core/projects/queries", () => ({ projectDetailOptions: () => ({ queryKey: ["project"], queryFn: read }) }));
vi.mock("@multica/core/issue-views/queries", () => ({ issueViewDetailOptions: () => ({ queryKey: ["view"], queryFn: read }) }));
vi.mock("@multica/core/paths", async (original) => ({ ...(await original<typeof import("@multica/core/paths")>()), useWorkspacePaths: () => ({}) }));
vi.mock("../issues/components/status-icon", () => ({ StatusIcon: () => <span aria-hidden /> }));

const pin: PinnedItem = { id: "one", workspace_id: "w", user_id: "viewer", item_type: "issue", item_id: "issue", position: 0, created_at: "2026-11-30" };
const cached = { id: "issue", title: "Private pin", status: "todo" };
let client: QueryClient;
beforeEach(() => { read.mockReset(); client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } }); });
afterEach(() => client.clear());
function mount({ replaceDenied = false }: { replaceDenied?: boolean } = {}) {
  function Replacement() {
    useLayoutEffect(() => {
      if (!replaceDenied) return;
      const entry = client.getQueryCache().find({ queryKey: ["pin-detail"], exact: true });
      if (!entry) return;
      client.getQueryCache().remove(entry);
      client.setQueryData(["pin-detail"], { ...cached, title: "New query pin" });
    }, []);
    return null;
  }
  return renderWithI18n(<QueryClientProvider client={client}>
    <NavigationProvider value={{ pathname: "/acme/issues", searchParams: new URLSearchParams(), hash: "", push: vi.fn(), replace: vi.fn(), back: vi.fn(), getShareableUrl: (path) => path }}>
      <SidebarProvider><ul><PinRow pin={pin} href="/acme/issues/issue" wsId="w" pathname="/acme/issues"
        onUnpin={vi.fn()} moveActions={{ onMove: vi.fn(), canMoveUp: false, canMoveDown: false }} /></ul><Replacement /></SidebarProvider>
    </NavigationProvider>
  </QueryClientProvider>);
}

it("erases denied cached data and does not resurrect it after a retry fails transiently", async () => {
  client.setQueryData(["pin-detail"], cached);
  mount();
  expect(screen.getByRole("link", { name: "Private pin" })).toBeInTheDocument();
  read.mockRejectedValueOnce(new ApiError("denied", 403, "Forbidden"));
  await act(() => client.invalidateQueries({ queryKey: ["pin-detail"] }));
  await waitFor(() => expect(client.getQueryData(["pin-detail"])).toBeUndefined());
  expect(screen.queryByText("Private pin")).not.toBeInTheDocument();
  read.mockRejectedValueOnce(new ApiError("offline", 503, "Unavailable"));
  fireEvent.click(screen.getByRole("button", { name: "Retry loading pinned item" }));
  await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(client.isFetching()).toBe(0));
  expect(client.getQueryData(["pin-detail"])).toBeUndefined();
  expect(screen.queryByText("Private pin")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Retry loading pinned item" })).toBeInTheDocument();
});

it("does not clear a replacement query installed after the denied render", () => {
  client.setQueryData(["pin-detail"], cached);
  const entry = client.getQueryCache().find({ queryKey: ["pin-detail"], exact: true })!;
  entry.setState({ error: new ApiError("denied", 403, "Forbidden"), status: "error" });
  mount({ replaceDenied: true });
  expect(client.getQueryData(["pin-detail"])).toMatchObject({ title: "New query pin" });
});

it("cannot restore denied data when an in-flight retry is cancelled", async () => {
  client.setQueryData(["pin-detail"], cached);
  mount();
  read.mockRejectedValueOnce(new ApiError("denied", 403, "Forbidden"));
  await act(() => client.invalidateQueries({ queryKey: ["pin-detail"] }));
  await waitFor(() => expect(client.getQueryData(["pin-detail"])).toBeUndefined());
  read.mockImplementationOnce(() => new Promise(() => {}));
  fireEvent.click(screen.getByRole("button", { name: "Retry loading pinned item" }));
  await waitFor(() => expect(client.isFetching()).toBe(1));
  await act(() => client.cancelQueries({ queryKey: ["pin-detail"] }));
  expect(client.getQueryData(["pin-detail"])).toBeUndefined();
  expect(screen.queryByText("Private pin")).not.toBeInTheDocument();
});

it.each([true, false])("keeps the retry mounted and restores only owned focus (%s)", async (keepFocus) => {
  read.mockRejectedValueOnce(new ApiError("offline", 503, "Unavailable"));
  mount();
  const retry = await screen.findByRole("button", { name: "Retry loading pinned item" });
  let resolve!: (value: typeof cached) => void;
  read.mockImplementationOnce(() => new Promise<typeof cached>((done) => { resolve = done; }));
  retry.focus();
  fireEvent.click(retry);
  await waitFor(() => expect(retry).toHaveAttribute("aria-disabled", "true"));
  expect(retry).toHaveFocus();
  const elsewhere = document.createElement("button");
  document.body.append(elsewhere);
  if (!keepFocus) elsewhere.focus();
  await act(async () => { resolve(cached); });
  const link = await screen.findByRole("link", { name: "Private pin" });
  if (keepFocus) expect(link).toHaveFocus();
  else expect(elsewhere).toHaveFocus();
  elsewhere.remove();
});
