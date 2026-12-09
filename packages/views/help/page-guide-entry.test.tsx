import { useRef, useState } from "react";
import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useModalStore } from "@multica/core/modals";
import { WorkspaceSlugProvider } from "@multica/core/paths";
import { createShortcutChord, useShortcutStore } from "@multica/core/shortcuts";
import { renderWithI18n } from "../test/i18n";
import { NavigationProvider, type NavigationAdapter } from "../navigation";
import { PageGuideEntry, PageGuideHost, usePageGuideController } from "./page-guide-entry";
import { PageGuideSheet } from "./page-guide-sheet";
import type { PageGuideContext } from "./page-guide-catalog";

const mocks = vi.hoisted(() => ({ session: "credential-1", bodyFails: false }));
vi.mock("@multica/core/api", async (original) => {
  const client = { getSessionScope: () => mocks.session };
  return { ...await original<typeof import("@multica/core/api")>(), getApi: () => client };
});
vi.mock("@multica/core/auth", async () => {
  const { create } = await import("zustand");
  return { useAuthStore: create(() => ({ user: { id: "viewer" }, status: "authenticated" })) };
});
// The content suite owns actual domain examples; this suite owns one lazy reader.
vi.mock("./content-body", () => ({ default: ({ context }: { context: PageGuideContext }) => {
  if (mocks.bodyFails) throw new Error("Chunk unavailable");
  return <p>Read-only example for {context.id}</p>;
} }));

const guide: PageGuideContext = { id: "mcp", docsHref: "/acme/docs/mcp" };
const navigation = (changes: Partial<NavigationAdapter> = {}): NavigationAdapter => ({
  pathname: "/acme/mcp", searchParams: new URLSearchParams(), hash: "", navigationKey: 1, viewInstanceKey: "tab-1:0",
  push: vi.fn(), replace: vi.fn(), back: vi.fn(), getShareableUrl: (path) => path, ...changes,
});
function Shell({ nav, context = guide, external = false }: { nav: NavigationAdapter; context?: PageGuideContext; external?: boolean }) {
  return <WorkspaceSlugProvider slug={nav.pathname.startsWith("/account") ? null : "acme"}><NavigationProvider value={nav}>
    <input aria-label="Task draft" defaultValue="Keep my draft" />
    <button>Unrelated control</button>
    {external ? <Backup context={context} /> : <PageGuideEntry context={context} />}
  </NavigationProvider></WorkspaceSlugProvider>;
}
function Backup({ context }: { context: PageGuideContext }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  return <><button ref={ref} onClick={() => setOpen(true)}>Backup entry</button><PageGuideSheet context={context} open={open} onClose={() => setOpen(false)} finalFocus={ref} /></>;
}

beforeEach(() => {
  mocks.session = "credential-1";
  mocks.bodyFails = false;
  useModalStore.getState().close();
  useShortcutStore.setState({ overrides: {} });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

async function openFull() {
  await userEvent.click(screen.getByRole("button", { name: "About MCP" }));
  await userEvent.click(await screen.findByRole("button", { name: "View full introduction" }));
  return screen.findByRole("dialog", { name: "MCP · Introduction" });
}

describe("page introduction reading flow", () => {
  it("opens summary and full reader without replacing the draft or business state, then returns focus", async () => {
    const nav = navigation();
    renderWithI18n(<Shell nav={nav} />);
    const draft = screen.getByRole("textbox", { name: "Task draft" });
    fireEvent.change(draft, { target: { value: "Unsent final edit" } });
    await userEvent.click(screen.getByRole("button", { name: "About MCP" }));
    expect(await screen.findByRole("heading", { name: "MCP" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Read full documentation" })).toHaveAttribute("href", "/acme/docs/mcp");
    await userEvent.click(screen.getByRole("button", { name: "View full introduction" }));
    expect(await screen.findByRole("dialog", { name: "MCP · Introduction" })).toBeVisible();
    expect(await screen.findByText("Read-only example for mcp")).toBeVisible();
    expect(document.contains(draft)).toBe(true);
    expect(draft).toHaveValue("Unsent final edit");
    expect(useModalStore.getState().modal).toBeNull();
    expect(nav.push).not.toHaveBeenCalled();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "MCP · Introduction" })).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("button", { name: "About MCP" })).toHaveFocus());
  });

  it("keeps a page-owned reader open when realtime data replaces its header", async () => {
    function ChangingPage({ populated }: { populated: boolean }) {
      const controller = usePageGuideController();
      return <><section key={populated ? "list" : "welcome"}><PageGuideEntry context={guide} controller={controller} /><p>{populated ? "Saved services" : "First-use welcome"}</p></section><PageGuideHost context={guide} controller={controller} /></>;
    }
    const nav = navigation();
    const shell = (populated: boolean) => <WorkspaceSlugProvider slug="acme"><NavigationProvider value={nav}><ChangingPage populated={populated} /></NavigationProvider></WorkspaceSlugProvider>;
    const view = renderWithI18n(shell(false));
    await openFull();
    view.rerender(shell(true));
    expect(screen.getByRole("dialog", { name: "MCP · Introduction" })).toBeVisible();
    expect(screen.getByText("Saved services")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Back to work" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "About MCP" })).toHaveFocus());
  });

  it("closes a summary on outside click and keeps ordinary page rerenders open", async () => {
    const nav = navigation();
    const view = renderWithI18n(<Shell nav={nav} />);
    await userEvent.click(screen.getByRole("button", { name: "About MCP" }));
    view.rerender(<Shell nav={nav} context={{ ...guide }} />);
    expect(screen.getByRole("button", { name: "View full introduction" })).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Unrelated control" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "View full introduction" })).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Unrelated control" })).toHaveFocus();
  });

  it("retires an open reader after same-URL desktop instance replacement without stealing focus", async () => {
    const nav = navigation();
    const view = renderWithI18n(<Shell nav={nav} external />);
    await userEvent.click(screen.getByRole("button", { name: "Backup entry" }));
    expect(await screen.findByRole("dialog", { name: "MCP · Introduction" })).toBeVisible();
    await waitFor(() => expect(screen.getByRole("button", { name: "Close introduction" })).toHaveFocus());
    const opener = screen.getByRole("button", { name: "Backup entry", hidden: true });
    const restoreFocus = vi.spyOn(opener, "focus");
    view.rerender(<Shell nav={navigation({ viewInstanceKey: "tab-2:0" })} external />);
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "MCP · Introduction" })).not.toBeInTheDocument());
    expect(restoreFocus).not.toHaveBeenCalled();
    expect(opener).not.toHaveFocus();
  });

  it("retires summaries on context change and readers on credential change", async () => {
    const nav = navigation();
    const view = renderWithI18n(<Shell nav={nav} context={{ id: "inbox", variant: "inbox" }} />);
    await userEvent.click(screen.getByRole("button", { name: "About Inbox" }));
    view.rerender(<Shell nav={nav} context={{ id: "inbox", variant: "snoozed" }} />);
    await waitFor(() => expect(screen.queryByRole("button", { name: "View full introduction" })).not.toBeInTheDocument());
    view.rerender(<Shell nav={nav} />);
    await openFull();
    mocks.session = "credential-2";
    view.rerender(<Shell nav={nav} />);
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "MCP · Introduction" })).not.toBeInTheDocument());
  });

  it("leaves the existing business modal in control when it opens programmatically", async () => {
    renderWithI18n(<Shell nav={navigation()} />);
    await openFull();
    act(() => useModalStore.getState().open("feedback"));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "MCP · Introduction" })).not.toBeInTheDocument());
    expect(useModalStore.getState().modal).toBe("feedback");
    expect(screen.getByRole("button", { name: "About MCP" })).not.toHaveFocus();
  });

  it("contains customized application shortcuts but leaves browser keys untouched", async () => {
    useShortcutStore.setState({ overrides: { createIssue: createShortcutChord("Q") } });
    renderWithI18n(<Shell nav={navigation()} />);
    const dialog = await openFull();
    const appKey = new KeyboardEvent("keydown", { key: "q", bubbles: true, cancelable: true });
    const browserKey = new KeyboardEvent("keydown", { key: "l", metaKey: true, bubbles: true, cancelable: true });
    act(() => { dialog.dispatchEvent(appKey); dialog.dispatchEvent(browserKey); });
    expect(appKey.defaultPrevented).toBe(true);
    expect(browserKey.defaultPrevented).toBe(false);
  });

  it("has account-safe full reading with no workspace docs link", async () => {
    renderWithI18n(<Shell nav={navigation({ pathname: "/account", searchParams: new URLSearchParams("view=participating") })} context={{ id: "collaboration", variant: "participating" }} external />);
    await userEvent.click(screen.getByRole("button", { name: "Backup entry" }));
    expect(await screen.findByText("Read-only example for collaboration")).toBeVisible();
    expect(screen.queryByRole("link", { name: "Read full documentation" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Back to work" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Backup entry" })).toHaveFocus());
  });

  it("keeps close controls available after a lazy reader failure and retries explicitly", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.bodyFails = true;
    renderWithI18n(<Shell nav={navigation()} />);
    await openFull();
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load the introduction.");
    expect(screen.getByRole("button", { name: "Close introduction" })).toBeVisible();
    mocks.bodyFails = false;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Read-only example for mcp")).toBeVisible();
    error.mockRestore();
  });
});
