import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, render } from "@testing-library/react";
import { useEffect } from "react";

// MUL-4741: the adapter mutates tab sessions in the REAL store (no router,
// no mocks needed for it anymore) — the Coordinator, not tested here, is
// what projects sessions into the single router. Overlay and auth stay
// mocked so we can spy on their entry points.

const overlay = vi.hoisted(() => ({
  overlay: null as null | { type: string },
  open: vi.fn(),
  close: vi.fn(),
}));

vi.mock("@/stores/window-overlay-store", () => ({
  useWindowOverlayStore: Object.assign(() => null, {
    getState: () => overlay,
  }),
}));

const auth = vi.hoisted(() => ({ logout: vi.fn() }));

vi.mock("@multica/core/auth", () => ({
  useAuthStore: Object.assign(() => null, {
    getState: () => auth,
  }),
}));

import { DesktopNavigationProvider, resumeDesktopScope, routeContentLinkPath } from "./navigation";
import { currentPath, useNavigation } from "@multica/views/navigation";
import { useTabStore, getActiveTab } from "@/stores/tab-store";
import { getCurrentSlug, setCurrentWorkspace } from "@multica/core/platform";
import { configStore } from "@multica/core/config";

beforeEach(() => {
  overlay.open.mockReset();
  overlay.close.mockReset();
  overlay.overlay = null;
  auth.logout.mockReset();
  configStore.getState().setDaemonConfig({});
  useTabStore.getState().reset();
  useTabStore.getState().switchWorkspace("acme"); // default tab /acme/issues
  Object.defineProperty(window, "desktopAPI", {
    configurable: true,
    value: {
      runtimeConfig: { ok: true, config: { appUrl: "https://app.example" } },
    },
  });
});

function captureAdapter(onAdapter: (adapter: ReturnType<typeof useNavigation>) => void) {
  function Probe() {
    const nav = useNavigation();
    useEffect(() => {
      onAdapter(nav);
    }, [nav]);
    return null;
  }
  return Probe;
}

function renderProvider() {
  let adapter: ReturnType<typeof useNavigation> | null = null;
  const Probe = captureAdapter((a) => {
    adapter = a;
  });
  render(
    <DesktopNavigationProvider>
      <Probe />
    </DesktopNavigationProvider>,
  );
  return () => adapter!;
}

function acmeGroup() {
  return useTabStore.getState().byWorkspace.acme;
}

describe("view instance identity", () => {
  it("invalidates pending work synchronously for direct tab navigation but keeps background opens valid", () => {
    const getAdapter = renderProvider();
    const adapter = getAdapter();
    const original = adapter.getNavigationAttemptKey?.();
    act(() => {
      useTabStore.getState().openTab("/acme/agents", "Agents", { activate: false });
      expect(adapter.getNavigationAttemptKey?.()).toBe(original);
      useTabStore.getState().openTab("/acme/agents", "Agents", { activate: true });
      expect(adapter.getNavigationAttemptKey?.()).not.toBe(original);
    });
    const active = adapter.getNavigationAttemptKey?.();
    act(() => {
      useTabStore.getState().reloadActiveTab();
      expect(adapter.getNavigationAttemptKey?.()).not.toBe(active);
    });
  });
  it("changes for same-URL tab activation and active-tab close without changing route identity", () => {
    const getAdapter = renderProvider();
    const originalKey = getAdapter().viewInstanceKey;
    const originalPath = getAdapter().pathname;
    let secondId = "";
    act(() => {
      secondId = useTabStore.getState().addTab("/acme/issues", "Issues");
      useTabStore.getState().setActiveTab(secondId);
    });
    const secondKey = getAdapter().viewInstanceKey;
    expect(secondKey).not.toBe(originalKey);
    expect(getAdapter().pathname).toBe(originalPath);

    const navigationKey = getAdapter().navigationKey;
    act(() => useTabStore.getState().closeTab(secondId));
    expect(getAdapter().viewInstanceKey).toBe(originalKey);
    expect(getAdapter().navigationKey).toBe(navigationKey);
    expect(getAdapter().pathname).toBe(originalPath);
  });

  it("changes when the final tab is reseeded or the active view is reloaded", () => {
    const getAdapter = renderProvider();
    const originalKey = getAdapter().viewInstanceKey;
    act(() => useTabStore.getState().closeTab(acmeGroup().activeTabId));
    const reseededKey = getAdapter().viewInstanceKey;
    expect(reseededKey).not.toBe(originalKey);
    expect(getAdapter().pathname).toBe("/acme/issues");
    act(() => useTabStore.getState().reloadActiveTab());
    expect(getAdapter().viewInstanceKey).not.toBe(reseededKey);
    expect(getAdapter().pathname).toBe("/acme/issues");
  });

  it("changes when openTab activates an existing session without a navigation-key increment", () => {
    const getAdapter = renderProvider();
    act(() => useTabStore.getState().openTab("/acme/agents", "Agents", { activate: true }));
    const agentKey = getAdapter().viewInstanceKey;
    const navigationKey = getAdapter().navigationKey;
    act(() => useTabStore.getState().openTab("/acme/issues", "Issues"));
    expect(getAdapter().viewInstanceKey).not.toBe(agentKey);
    expect(getAdapter().navigationKey).toBe(navigationKey);
    expect(getAdapter().pathname).toBe("/acme/issues");
  });
});

describe("openInNewTab", () => {
  it("opens a background tab (active tab unchanged) for a same-workspace path", () => {
    const getAdapter = renderProvider();
    const activeBefore = acmeGroup().activeTabId;

    getAdapter().openInNewTab!("/acme/agents", "Agents");

    const group = acmeGroup();
    expect(group.tabs.map((t) => t.url)).toEqual(["/acme/issues", "/acme/agents"]);
    expect(group.activeTabId).toBe(activeBefore);
  });

  it("activates the new tab when opts.activate is true (foreground)", () => {
    const getAdapter = renderProvider();

    getAdapter().openInNewTab!("/acme/agents", "Agents", { activate: true });

    const group = acmeGroup();
    const agents = group.tabs.find((t) => t.url === "/acme/agents")!;
    expect(group.activeTabId).toBe(agents.id);
  });

  it("delegates to switchWorkspace for a cross-workspace path", () => {
    const getAdapter = renderProvider();

    getAdapter().openInNewTab!("/butter/inbox");

    const s = useTabStore.getState();
    expect(s.activeWorkspaceSlug).toBe("butter");
    expect(getActiveTab(s)?.url).toBe("/butter/inbox");
    // acme's group is untouched.
    expect(s.byWorkspace.acme.tabs).toHaveLength(1);
  });
});

describe("push", () => {
  it("navigates the active session in-tab (url + virtual history)", () => {
    const getAdapter = renderProvider();

    getAdapter().push("/acme/projects?sort=name");

    const active = getActiveTab(useTabStore.getState())!;
    expect(active.url).toBe("/acme/projects?sort=name");
    expect(active.history).toEqual({
      stack: ["/acme/issues", "/acme/projects?sort=name"],
      index: 1,
    });
  });

  it("is a no-op when the target exactly matches the active session url", () => {
    const getAdapter = renderProvider();
    const before = acmeGroup();

    getAdapter().push("/acme/issues");

    expect(acmeGroup()).toBe(before);
  });

  it("switches workspace for a cross-workspace path", () => {
    const getAdapter = renderProvider();

    getAdapter().push("/butter/inbox");

    const s = useTabStore.getState();
    expect(s.activeWorkspaceSlug).toBe("butter");
    expect(getActiveTab(s)?.url).toBe("/butter/inbox");
  });

  it("logs out instead of navigating for /login", () => {
    const getAdapter = renderProvider();

    getAdapter().push("/login");

    expect(auth.logout).toHaveBeenCalledOnce();
    expect(getActiveTab(useTabStore.getState())?.url).toBe("/acme/issues");
  });

  it("routes transition paths to the window overlay without touching sessions", () => {
    const getAdapter = renderProvider();
    const before = acmeGroup();

    getAdapter().push("/workspaces/new");

    expect(overlay.open).toHaveBeenCalledWith({ type: "new-workspace" });
    expect(acmeGroup()).toBe(before);
  });
});

describe("push with pinned active tab", () => {
  function pinActive() {
    const store = useTabStore.getState();
    store.togglePin(acmeGroup().activeTabId);
  }

  it("redirects push to a new foreground tab when pathname differs", () => {
    pinActive();
    const getAdapter = renderProvider();
    const pinnedId = acmeGroup().activeTabId;

    getAdapter().push("/acme/projects");

    const group = acmeGroup();
    const pinned = group.tabs.find((t) => t.id === pinnedId)!;
    const projects = group.tabs.find((t) => t.url === "/acme/projects")!;
    // The pinned tab stays parked on its url; focus follows the new tab.
    expect(pinned.url).toBe("/acme/issues");
    expect(group.activeTabId).toBe(projects.id);
  });

  it("allows in-tab navigation when only search/hash changes (RFC §3 D2b)", () => {
    pinActive();
    const getAdapter = renderProvider();

    getAdapter().push("/acme/issues?filter=open");

    const group = acmeGroup();
    expect(group.tabs).toHaveLength(1); // no new tab
    expect(group.tabs[0].url).toBe("/acme/issues?filter=open");
  });

  it("leaves cross-workspace push to the workspace switcher (not pin)", () => {
    pinActive();
    const getAdapter = renderProvider();

    getAdapter().push("/butter/inbox");

    expect(useTabStore.getState().activeWorkspaceSlug).toBe("butter");
    // No extra tab was opened in acme by the pin interception.
    expect(useTabStore.getState().byWorkspace.acme.tabs).toHaveLength(1);
  });
});

describe("back", () => {
  it("moves the session's virtual history backwards", () => {
    const getAdapter = renderProvider();
    getAdapter().push("/acme/projects");

    getAdapter().back!();

    const active = getActiveTab(useTabStore.getState())!;
    expect(active.url).toBe("/acme/issues");
    expect(active.history.index).toBe(0);
  });
});

// Consumed by `useBackOrReplace` — a page whose subject was deleted steps back
// only when this says there is somewhere to step back to.
describe("canGoBack", () => {
  it("is false on a tab sitting at the start of its history", () => {
    const getAdapter = renderProvider();

    expect(getActiveTab(useTabStore.getState())!.history.index).toBe(0);
    expect(getAdapter().canGoBack!()).toBe(false);
  });

  it("is true once the tab has navigated in place", () => {
    const getAdapter = renderProvider();

    getAdapter().push("/acme/projects");

    expect(getActiveTab(useTabStore.getState())!.history.index).toBe(1);
    expect(getAdapter().canGoBack!()).toBe(true);
  });

  it("is false again after stepping back to the start", () => {
    const getAdapter = renderProvider();
    getAdapter().push("/acme/projects");

    getAdapter().back!();

    expect(getAdapter().canGoBack!()).toBe(false);
  });

  it("is false for a freshly opened tab, which starts its own history", () => {
    const getAdapter = renderProvider();
    getAdapter().push("/acme/projects");

    getAdapter().openInNewTab!("/acme/agents", "Agents", { activate: true });

    expect(getAdapter().canGoBack!()).toBe(false);
  });
});

// MUL-6784: the tab URL is the only place the fragment survives on desktop —
// the renderer's own `window.location` is the packaged file:// page — so a
// share or feedback link built from this adapter depends on `hash` being here.
describe("current location", () => {
  it("splits the active tab URL into pathname, search and fragment", () => {
    const getAdapter = renderProvider();

    act(() => getAdapter().push("/acme/issues/MUL-1?tab=activity#comment-c1"));

    expect(getAdapter().pathname).toBe("/acme/issues/MUL-1");
    expect(getAdapter().searchParams.get("tab")).toBe("activity");
    expect(getAdapter().hash).toBe("#comment-c1");
  });

  it('reports "" for a tab URL that carries no fragment', () => {
    const getAdapter = renderProvider();

    act(() => getAdapter().push("/acme/issues/MUL-1?tab=activity"));

    expect(getAdapter().hash).toBe("");
  });

  it("rebuilds the current page as a web URL that keeps the fragment", () => {
    const getAdapter = renderProvider();

    act(() => getAdapter().push("/acme/issues/MUL-1#comment-c1"));

    const adapter = getAdapter();
    expect(adapter.getShareableUrl(currentPath(adapter))).toBe(
      "https://app.example/acme/issues/MUL-1#comment-c1",
    );
  });

  // Wiring only; the precedence matrix is in shared/runtime-config.test.ts.
  it("builds share links on the web origin the server publishes", () => {
    // What an installed desktop holds after the user enters the API address:
    // appUrl is a guess equal to the API origin, where /join answers 404.
    Object.defineProperty(window, "desktopAPI", {
      configurable: true,
      value: {
        runtimeConfig: {
          ok: true,
          source: "configured",
          config: {
            apiUrl: "http://10.10.10.30:8080",
            appUrl: "http://10.10.10.30:8080",
          },
        },
      },
    });
    configStore.getState().setDaemonConfig({ daemonAppUrl: "http://10.10.10.30:3000" });
    const getAdapter = renderProvider();

    expect(getAdapter().getShareableUrl("/join?code=abc")).toBe(
      "http://10.10.10.30:3000/join?code=abc",
    );
  });
});

describe("routeContentLinkPath (links inside content — MUL-5208)", () => {
  it("opens a same-workspace path in a foreground tab of its own", () => {
    routeContentLinkPath("/acme/issues/MUL-1");

    const group = useTabStore.getState().byWorkspace.acme;
    const opened = group.tabs.find((t) => t.url === "/acme/issues/MUL-1")!;
    expect(opened).toBeDefined();
    expect(group.activeTabId).toBe(opened.id);
  });

  it("switches workspace instead of opening the path under the active group", () => {
    routeContentLinkPath("/butter/issues/BUT-1");

    const state = useTabStore.getState();
    expect(state.activeWorkspaceSlug).toBe("butter");
    expect(
      state.byWorkspace.acme.tabs.some((t) => t.url === "/butter/issues/BUT-1"),
    ).toBe(false);
  });
});

describe("account destinations", () => {
  const a = "/account?view=current&issue=11111111-1111-4111-8111-111111111111";
  const b = "/account?view=participating&issue=22222222-2222-4222-8222-222222222222";
  it("distinguishes committed notification history from explicit navigation and scope resume", () => {
    const nav = renderProvider();
    const first = "/account?view=notifications&filter=all&notification=33333333-3333-4333-8333-333333333333&issue=11111111-1111-4111-8111-111111111111#description";
    const second = first.replace("notification=33333333-3333-4333-8333-333333333333", "notification=44444444-4444-4444-8444-444444444444");
    act(() => nav().push(first));
    expect(nav().isHistoryTraversal).toBe(false);
    act(() => nav().push(second));
    const explicitKey = nav().navigationKey;
    act(() => nav().back());
    expect(currentPath(nav())).toBe(first);
    expect(nav().isHistoryTraversal).toBe(true);
    expect(nav().isScopeResume).toBe(false);
    expect(nav().navigationKey).not.toBe(explicitKey);
    act(() => nav().forward?.());
    expect(currentPath(nav())).toBe(second);
    expect(nav().isHistoryTraversal).toBe(true);
    act(() => nav().push(second));
    expect(nav().isHistoryTraversal).toBe(false);
    act(() => nav().back());
    act(() => nav().replace(first));
    expect(nav().isHistoryTraversal).toBe(false);
    act(() => nav().push(second));
    act(() => nav().back());
    act(() => nav().push("/acme/issues"));
    expect(nav().isHistoryTraversal).toBe(false);
    act(() => resumeDesktopScope("account"));
    expect(nav().isHistoryTraversal).toBe(false);
    expect(nav().isScopeResume).toBe(true);
  });
  it("resumes both scopes in one action while explicit same-anchor links request fresh focus", () => {
    const nav = renderProvider();
    const linked = `${b}#description`;
    act(() => nav().push("/butter/projects/project-b?tab=overview"));
    const workspace = getActiveTab(useTabStore.getState())!;
    setCurrentWorkspace("butter", "workspace-b");
    act(() => nav().push(linked));
    const account = getActiveTab(useTabStore.getState())!;
    act(() => { expect(resumeDesktopScope("workspace", ["acme", "butter"])).toBe(true); });
    expect(getActiveTab(useTabStore.getState())).toBe(workspace);
    setCurrentWorkspace("butter", "workspace-b");
    act(() => { expect(resumeDesktopScope("account")).toBe(true); });
    expect(getCurrentSlug()).toBeNull();
    expect(getActiveTab(useTabStore.getState())).toBe(account);
    expect(nav().isScopeResume).toBe(true);
    const resumedKey = nav().navigationKey!;
    const state = useTabStore.getState();
    act(() => resumeDesktopScope("account"));
    expect(useTabStore.getState()).toBe(state);
    act(() => nav().push(linked));
    expect(nav().isScopeResume).toBe(false);
    expect(nav().navigationKey).toBeGreaterThan(resumedKey);
    const firstFocusKey = nav().navigationKey!;
    act(() => nav().push(linked));
    expect(nav().navigationKey).toBeGreaterThan(firstFocusKey);
    expect(getActiveTab(useTabStore.getState())?.history.stack).toEqual([linked]);
  });

  it("uses authoritative workspace fallback and preserves unresolved discovery", () => {
    useTabStore.getState().switchWorkspace("butter", "/butter/projects");
    useTabStore.getState().switchAccount(a);
    expect(resumeDesktopScope("workspace", ["acme"])).toBe(true);
    expect(useTabStore.getState().activeWorkspaceSlug).toBe("acme");
    useTabStore.getState().reset();
    useTabStore.getState().switchAccount(a);
    expect(resumeDesktopScope("workspace")).toBe(false);
    expect(getActiveTab(useTabStore.getState())?.url).toBe(a);
    expect(overlay.open).not.toHaveBeenCalled();
    expect(resumeDesktopScope("workspace", [])).toBe(true);
    expect(overlay.open).toHaveBeenCalledWith({ type: "new-workspace" });
    expect(getActiveTab(useTabStore.getState())?.url).toBe(a);
  });

  it.each(["push", "replace", "content", "new-tab"])("clears workspace headers before %s publishes an account tab", (entry) => {
    const nav = renderProvider();
    setCurrentWorkspace("acme", "workspace-a");
    const observed: (string | null)[] = [];
    const unsubscribe = useTabStore.subscribe((state) => {
      if (state.activeScope === "account") observed.push(getCurrentSlug());
    });
    try {
      act(() => {
        if (entry === "push") nav().push(a);
        else if (entry === "replace") nav().replace(a);
        else if (entry === "content") routeContentLinkPath(a);
        else nav().openInNewTab!(a);
      });
      expect(observed.length).toBeGreaterThan(0);
      expect(observed.every((slug) => slug === null)).toBe(true);
    } finally {
      unsubscribe();
      setCurrentWorkspace(null, null);
    }
  });

  it("push/replace/content/new-tab entry paths reuse the account group and retain workspace tabs", () => {
    const nav = renderProvider();
    const workspace = acmeGroup();
    act(() => nav().push(a));
    const id = getActiveTab(useTabStore.getState())!.id;
    act(() => nav().replace(b));
    expect(getActiveTab(useTabStore.getState())).toMatchObject({ id, url: b, history: { stack: [b], index: 0 } });
    act(() => routeContentLinkPath(a, "foreground-tab"));
    act(() => nav().openInNewTab!(b));
    expect(useTabStore.getState().accountGroup?.tabs).toHaveLength(1);
    expect(getActiveTab(useTabStore.getState())?.url).toBe(b);
    expect(acmeGroup()).toBe(workspace);
    act(() => nav().push("/butter/issues"));
    expect(getActiveTab(useTabStore.getState())?.url).toBe("/butter/issues");
    expect(useTabStore.getState().accountGroup?.tabs[0].url).toBe(b);
  });
});
