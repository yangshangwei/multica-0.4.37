import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import {
  describe,
  it,
  expect,
  beforeAll,
  beforeEach,
  afterAll,
  afterEach,
  vi,
} from "vitest";
import { render, screen, act, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nProvider } from "@multica/core/i18n/react";
import enCommon from "../../locales/en/common.json";
import enAuth from "../../locales/en/auth.json";
import enLayout from "../../locales/en/layout.json";
import enSettings from "../../locales/en/settings.json";

const mockPersist = vi.hoisted(() => vi.fn());
const mockUpdateMe = vi.hoisted(() => vi.fn());
const mockReload = vi.hoisted(() => vi.fn());
const mockToastWarning = vi.hoisted(() => vi.fn());
const mockToastError = vi.hoisted(() => vi.fn());
const mockToastSuccess = vi.hoisted(() => vi.fn());
const mockSetTheme = vi.hoisted(() => vi.fn());
const mockSetUser = vi.hoisted(() => vi.fn());
const userRef = vi.hoisted(() => ({
  current: null as { id: string; timezone?: string | null } | null,
}));

vi.mock("@multica/core/paths", async () => ({
  ...await vi.importActual<typeof import("@multica/core/paths")>("@multica/core/paths"),
  useCurrentWorkspace: () => ({ id: "workspace-1", slug: "acme" }),
}));
vi.mock("../../layout/use-sidebar-navigation-preferences", async () => {
  const { useSidebarPreferences, DEFAULT_SIDEBAR_NAVIGATION } = await import("@multica/core/navigation");
  return { useSidebarNavigationPreferences: () => {
    const owner = "test-owner";
    const value = useSidebarPreferences((state) => state.navigationByOwner[owner] ?? DEFAULT_SIDEBAR_NAVIGATION);
    return { ...value, owner, ready: true,
      setMode: (mode: "simple" | "full") => useSidebarPreferences.getState().setNavigationMode(owner, mode),
      setPinnedEntryIds: (ids: import("@multica/core/navigation").SidebarEntryId[]) => useSidebarPreferences.getState().setPinnedNavigation(owner, ids),
      resetPinnedEntryIds: () => useSidebarPreferences.getState().resetPinnedNavigation(owner),
    };
  } };
});

vi.mock("@multica/ui/components/common/theme-provider", () => ({
  useTheme: () => ({ theme: "light", setTheme: mockSetTheme }),
}));

vi.mock("@multica/core/i18n/react", async () => {
  const actual =
    await vi.importActual<typeof import("@multica/core/i18n/react")>(
      "@multica/core/i18n/react",
    );
  return {
    ...actual,
    useLocaleAdapter: () => ({
      persist: mockPersist,
      getUserChoice: () => null,
      getSystemPreferences: () => [],
    }),
  };
});

vi.mock("@multica/core/api", () => ({
  api: { updateMe: mockUpdateMe },
}));

// Callable-store mock (CLAUDE.md pattern) — the real useChatStore is a
// Proxy singleton that throws until registerChatStore() runs at app boot.
const chatState = vi.hoisted(() => ({
  floatingChatEnabled: false,
  setFloatingChatEnabled: (v: boolean) => {
    chatState.floatingChatEnabled = v;
  },
}));
vi.mock("@multica/core/chat", () => ({
  useChatStore: Object.assign(
    (selector?: (s: typeof chatState) => unknown) =>
      selector ? selector(chatState) : chatState,
    { getState: () => chatState },
  ),
}));

vi.mock("sonner", () => ({
  toast: {
    warning: mockToastWarning,
    error: mockToastError,
    success: mockToastSuccess,
  },
}));

vi.mock("@multica/core/auth", async () => {
  const actual =
    await vi.importActual<typeof import("@multica/core/auth")>(
      "@multica/core/auth",
    );
  type AuthState = {
    user: typeof userRef.current;
    setUser: typeof mockSetUser;
  };
  const state = (): AuthState => ({
    user: userRef.current,
    setUser: mockSetUser,
  });
  const useAuthStore = Object.assign(
    (sel?: (s: AuthState) => unknown) =>
      sel ? sel(state()) : state(),
    { getState: state },
  );
  return { ...actual, useAuthStore };
});

import { PreferencesTab } from "./preferences-tab";
import { useCommentComposerStore } from "@multica/core/issues/stores";
import {
  DEFAULT_MANUAL_CREATE_FIELDS,
  DEFAULT_QUICK_CREATE_FIELDS,
  useIssueCreateSettingsStore,
} from "@multica/core/issues/stores/issue-create-settings-store";

const TEST_RESOURCES = {
  en: { common: enCommon, auth: enAuth, settings: enSettings, layout: enLayout },
};

const navigationQueryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
function I18nWrapper({ children }: { children: ReactNode }) {
  return (
    <I18nProvider locale="en" resources={TEST_RESOURCES}>
      <QueryClientProvider client={navigationQueryClient}>{children}</QueryClientProvider>
    </I18nProvider>
  );
}

describe("PreferencesTab — Language switcher", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    userRef.current = null;
    vi.useFakeTimers({ shouldAdvanceTime: true });
    Object.defineProperty(window, "location", {
      writable: true,
      configurable: true,
      value: { reload: mockReload },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function pickLanguage(
    user: ReturnType<typeof userEvent.setup>,
    name: string,
  ) {
    await user.click(screen.getByRole("combobox", { name: "Language" }));
    await user.click(await screen.findByRole("option", { name }));
  }

  it("does nothing when clicking the current locale", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<PreferencesTab />, { wrapper: I18nWrapper });

    await pickLanguage(user, "English");

    expect(mockPersist).not.toHaveBeenCalled();
    expect(mockUpdateMe).not.toHaveBeenCalled();
    expect(mockReload).not.toHaveBeenCalled();
  });

  it("shows a confirmation toast when the theme is saved locally", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<PreferencesTab />, { wrapper: I18nWrapper });

    await user.click(screen.getByRole("combobox", { name: "Theme" }));
    await user.click(await screen.findByRole("option", { name: "Dark" }));

    expect(mockSetTheme).toHaveBeenCalledWith("dark");
    expect(mockToastSuccess).toHaveBeenCalledTimes(1);
  });

  it("waits for native theme persistence and does not announce a failed save", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    let settle: (saved: boolean) => void = () => {};
    mockSetTheme.mockReturnValueOnce(new Promise<boolean>((resolve) => { settle = resolve; }));
    render(<PreferencesTab />, { wrapper: I18nWrapper });
    await user.click(screen.getByRole("combobox", { name: "Theme" }));
    await user.click(await screen.findByRole("option", { name: "Dark" }));
    expect(mockToastSuccess).not.toHaveBeenCalled();
    await act(async () => { settle(false); });
    expect(mockToastSuccess).not.toHaveBeenCalled();
  });

  it("when not logged in: persists + reloads, no PATCH", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<PreferencesTab />, { wrapper: I18nWrapper });

    await pickLanguage(user, "中文");

    expect(mockPersist).toHaveBeenCalledWith("zh-Hans");
    expect(mockUpdateMe).not.toHaveBeenCalled();
    expect(mockToastSuccess).toHaveBeenCalledTimes(1);
    expect(mockReload).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(900));
    expect(mockReload).toHaveBeenCalledTimes(1);
    expect(mockToastWarning).not.toHaveBeenCalled();
  });

  it("offers exactly Chinese and English", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<PreferencesTab />, { wrapper: I18nWrapper });
    await user.click(screen.getByRole("combobox", { name: "Language" }));
    const options = await screen.findAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual(["English", "中文"]);
  });

  it("when logged in + PATCH success: confirms the save before reloading", async () => {
    userRef.current = { id: "user-1" };
    mockUpdateMe.mockResolvedValueOnce({});
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<PreferencesTab />, { wrapper: I18nWrapper });

    await pickLanguage(user, "中文");

    expect(mockPersist).toHaveBeenCalledWith("zh-Hans");
    expect(mockUpdateMe).toHaveBeenCalledWith({ language: "zh-Hans" });
    expect(mockToastWarning).not.toHaveBeenCalled();
    expect(mockToastSuccess).toHaveBeenCalledTimes(1);
    expect(mockReload).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(900));
    expect(mockReload).toHaveBeenCalledTimes(1);
  });

  it("when logged in + PATCH fails: shows toast and delays reload by 2.5s", async () => {
    userRef.current = { id: "user-1" };
    mockUpdateMe.mockRejectedValueOnce(new Error("network"));
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<PreferencesTab />, { wrapper: I18nWrapper });

    await pickLanguage(user, "中文");

    // Local persist still happened so the reload below sees the new locale.
    expect(mockPersist).toHaveBeenCalledWith("zh-Hans");
    expect(mockUpdateMe).toHaveBeenCalledWith({ language: "zh-Hans" });
    // Toast surfaced the sync failure.
    expect(mockToastWarning).toHaveBeenCalledTimes(1);
    // Reload deferred so the toast is visible.
    expect(mockReload).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(mockReload).toHaveBeenCalledTimes(1);
  });
});

describe("PreferencesTab — Timezone section", () => {
  // Shrink the picker to the curated COMMON_TIMEZONES fallback. With the
  // real Intl.supportedValuesOf the popup renders ~600 options, and
  // userEvent traversal of that list blew past the per-test timeout on
  // slow CI runners (MUL-4427). Everything these tests pick — Asia/Tokyo
  // and the "(browser)" sentinel — exists in the fallback list too.
  const intlWithValues = Intl as typeof Intl & {
    supportedValuesOf?: (key: "timeZone") => string[];
  };
  const realSupportedValuesOf = intlWithValues.supportedValuesOf;
  beforeAll(() => {
    intlWithValues.supportedValuesOf = () => [];
  });
  afterAll(() => {
    intlWithValues.supportedValuesOf = realSupportedValuesOf;
  });

  beforeEach(() => {
    vi.clearAllMocks();
    userRef.current = null;
    mockSetUser.mockReset();
  });

  // Base UI Select portals its popup onto document.body; unmount each
  // render fully between tests so a prior test's trigger/popup can't
  // shadow the next one's.
  afterEach(() => {
    cleanup();
  });

  // Opens the Select popup and clicks the option whose accessible name
  // matches. Re-queries the trigger each call so it operates on the
  // current render, never a stale node.
  async function pickTimezone(
    user: ReturnType<typeof userEvent.setup>,
    name: RegExp | string,
  ) {
    await user.click(screen.getByRole("combobox", { name: "Viewing Timezone" }));
    await user.click(await screen.findByRole("option", { name }));
  }

  it("renders the stored timezone in the trigger", () => {
    userRef.current = { id: "user-1", timezone: "Asia/Shanghai" };
    render(<PreferencesTab />, { wrapper: I18nWrapper });

    expect(
      screen.getByRole("combobox", { name: "Viewing Timezone" }).textContent,
    ).toContain("Asia/Shanghai");
  });

  // handleChange PATCHes then updates the store asynchronously, so the
  // post-pick assertions must waitFor it to settle.
  it("saving a new timezone PATCHes /api/me and updates the auth store", async () => {
    userRef.current = { id: "user-1", timezone: "Asia/Shanghai" };
    const updatedUser = { id: "user-1", timezone: "Asia/Tokyo" };
    mockUpdateMe.mockResolvedValueOnce(updatedUser);
    const user = userEvent.setup();
    render(<PreferencesTab />, { wrapper: I18nWrapper });

    await pickTimezone(user, "Asia/Tokyo");

    await waitFor(() => {
      expect(mockUpdateMe).toHaveBeenCalledWith({ timezone: "Asia/Tokyo" });
      expect(mockSetUser).toHaveBeenCalledWith(updatedUser);
      expect(mockToastSuccess).toHaveBeenCalledTimes(1);
    });
  });

  it("surfaces a toast when the PATCH fails", async () => {
    userRef.current = { id: "user-1", timezone: "Asia/Shanghai" };
    mockUpdateMe.mockRejectedValueOnce(new Error("network down"));
    const user = userEvent.setup();
    render(<PreferencesTab />, { wrapper: I18nWrapper });

    await pickTimezone(user, "Asia/Tokyo");

    await waitFor(() => {
      expect(mockUpdateMe).toHaveBeenCalledWith({ timezone: "Asia/Tokyo" });
      expect(mockToastError).toHaveBeenCalledTimes(1);
    });
    expect(mockSetUser).not.toHaveBeenCalled();
  });

  it("blocks a second timezone choice until the accepted write settles", async () => {
    userRef.current = { id: "user-1", timezone: "Asia/Shanghai" };
    let finishFirst!: (value: { id: string; timezone: string }) => void;
    mockUpdateMe.mockReturnValueOnce(new Promise((resolve) => { finishFirst = resolve; }));
    mockSetUser.mockImplementation((value) => { userRef.current = value; });
    const user = userEvent.setup();
    render(<PreferencesTab />, { wrapper: I18nWrapper });

    await pickTimezone(user, "Asia/Tokyo");
    const trigger = screen.getByRole("combobox", { name: "Viewing Timezone" });
    expect(trigger).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Saving");
    await user.click(trigger);
    await user.keyboard("{ArrowDown}{Enter}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(mockUpdateMe).toHaveBeenCalledTimes(1);
    expect(mockSetUser).not.toHaveBeenCalled();

    await act(async () => finishFirst({ id: "user-1", timezone: "Asia/Tokyo" }));
    await waitFor(() => expect(trigger).toBeEnabled());
    expect(trigger).toHaveTextContent("Asia/Tokyo");
    mockUpdateMe.mockResolvedValueOnce({ id: "user-1", timezone: "Europe/Paris" });
    await pickTimezone(user, "Europe/Paris");
    await waitFor(() => expect(trigger).toHaveTextContent("Europe/Paris"));
    expect(mockUpdateMe).toHaveBeenCalledTimes(2);
    expect(mockSetUser).toHaveBeenLastCalledWith({ id: "user-1", timezone: "Europe/Paris" });
  });

  it("unlocks the stored timezone after a delayed failure and accepts a retry", async () => {
    userRef.current = { id: "user-1", timezone: "Asia/Shanghai" };
    let rejectFirst!: (error: Error) => void;
    mockUpdateMe.mockReturnValueOnce(new Promise((_resolve, reject) => { rejectFirst = reject; }));
    mockSetUser.mockImplementation((value) => { userRef.current = value; });
    const user = userEvent.setup();
    render(<PreferencesTab />, { wrapper: I18nWrapper });
    await pickTimezone(user, "Asia/Tokyo");
    const trigger = screen.getByRole("combobox", { name: "Viewing Timezone" });
    expect(trigger).toBeDisabled();

    await act(async () => rejectFirst(new Error("offline")));
    await waitFor(() => expect(trigger).toBeEnabled());
    expect(trigger).toHaveTextContent("Asia/Shanghai");
    expect(mockToastSuccess).not.toHaveBeenCalled();
    mockUpdateMe.mockResolvedValueOnce({ id: "user-1", timezone: "Asia/Tokyo" });
    await pickTimezone(user, "Asia/Tokyo");
    await waitFor(() => expect(trigger).toHaveTextContent("Asia/Tokyo"));
    expect(mockUpdateMe).toHaveBeenCalledTimes(2);
  });

  it("clearing the preference sends an empty-string timezone", async () => {
    userRef.current = { id: "user-1", timezone: "Asia/Shanghai" };
    const clearedUser = { id: "user-1", timezone: null };
    mockUpdateMe.mockResolvedValueOnce(clearedUser);
    const user = userEvent.setup();
    render(<PreferencesTab />, { wrapper: I18nWrapper });

    // The "(browser)" sentinel option resets the preference to NULL; the
    // wire payload is an empty string the backend translates to NULL.
    await pickTimezone(user, /browser/i);

    await waitFor(() => {
      expect(mockUpdateMe).toHaveBeenCalledWith({ timezone: "" });
      // The PATCH response (timezone: null) is pushed into the auth store
      // so the picker switches back to "(browser)" without a refetch.
      expect(mockSetUser).toHaveBeenCalledWith(clearedUser);
    });
  });
});

describe("PreferencesTab — Sticky comment bar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    userRef.current = null;
    useCommentComposerStore.setState({ sticky: true });
  });

  afterEach(() => {
    cleanup();
  });

  it("renders on by default and toggles the preference off with a saved toast", async () => {
    const user = userEvent.setup();
    render(<PreferencesTab />, { wrapper: I18nWrapper });

    const toggle = screen.getByRole("switch", { name: "Sticky comment bar" });
    expect(toggle).toHaveAttribute("aria-checked", "true");

    await user.click(toggle);

    expect(useCommentComposerStore.getState().sticky).toBe(false);
    expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(mockToastSuccess).toHaveBeenCalledTimes(1);
  });
});

describe("PreferencesTab — Create-issue field visibility", () => {
  // Migrated from the standalone IssueTab suite when the tab merged into
  // Preferences. Named queries instead of positional indexing: the merged
  // page also renders the sticky-comment-bar and floating-chat switches, so
  // index-based lookup across all switches would be brittle.
  beforeEach(() => {
    vi.clearAllMocks();
    userRef.current = null;
    useIssueCreateSettingsStore.setState({
      quickCreateFields: DEFAULT_QUICK_CREATE_FIELDS,
      manualCreateFields: DEFAULT_MANUAL_CREATE_FIELDS,
    });
  });

  afterEach(() => {
    cleanup();
    useIssueCreateSettingsStore.setState({
      quickCreateFields: DEFAULT_QUICK_CREATE_FIELDS,
      manualCreateFields: DEFAULT_MANUAL_CREATE_FIELDS,
    });
  });

  it("renders a switch per create-mode field with the persisted selection", () => {
    render(<PreferencesTab />, { wrapper: I18nWrapper });

    // Quick create (agent mode): project on, priority/due date off.
    expect(screen.getAllByRole("switch", { name: "Project" })[0]).toBeChecked();
    expect(screen.getAllByRole("switch", { name: "Priority" })[0]).not.toBeChecked();
    expect(screen.getAllByRole("switch", { name: "Due date" })[0]).not.toBeChecked();

    // Manual create keeps the classic toolbar; dates start hidden. Index [1]
    // picks the manual row of a name that both sections carry.
    expect(screen.getAllByRole("switch", { name: "Status" })[0]).toBeChecked();
    expect(screen.getAllByRole("switch", { name: "Priority" })[1]).toBeChecked();
    expect(screen.getAllByRole("switch", { name: "Assignee" })[0]).toBeChecked();
    expect(screen.getAllByRole("switch", { name: "Project" })[1]).toBeChecked();
    expect(screen.getAllByRole("switch", { name: "Labels" })[0]).toBeChecked();
    expect(screen.getAllByRole("switch", { name: "Start date" })[0]).not.toBeChecked();
    expect(screen.getAllByRole("switch", { name: "Due date" })[1]).not.toBeChecked();
  });

  it("persists enabling a quick create field", async () => {
    const user = userEvent.setup();
    render(<PreferencesTab />, { wrapper: I18nWrapper });

    await user.click(screen.getAllByRole("switch", { name: "Priority" })[0]!);

    expect(useIssueCreateSettingsStore.getState().quickCreateFields).toEqual([
      "project",
      "priority",
    ]);
  });

  it("persists hiding a manual create field without touching quick create", async () => {
    const user = userEvent.setup();
    render(<PreferencesTab />, { wrapper: I18nWrapper });

    await user.click(screen.getAllByRole("switch", { name: "Labels" })[0]!);

    expect(useIssueCreateSettingsStore.getState().manualCreateFields).toEqual([
      "status",
      "priority",
      "assignee",
      "project",
    ]);
    expect(useIssueCreateSettingsStore.getState().quickCreateFields).toEqual([
      "project",
    ]);
  });
});

describe("PreferencesTab — Floating chat", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    userRef.current = null;
    chatState.floatingChatEnabled = false;
  });

  afterEach(() => {
    cleanup();
    chatState.floatingChatEnabled = false;
  });

  it("toggles the floating window and confirms with a saved toast", async () => {
    const user = userEvent.setup();
    render(<PreferencesTab />, { wrapper: I18nWrapper });

    const toggle = screen.getByRole("switch", { name: "Floating chat window" });
    expect(toggle).toHaveAttribute("aria-checked", "false");

    await user.click(toggle);

    expect(chatState.floatingChatEnabled).toBe(true);
    expect(mockToastSuccess).toHaveBeenCalledTimes(1);
  });
});


describe("PreferencesTab — Navigation", () => {
  afterEach(cleanup);
  it("shares mode and favorites with the sidebar store and resets favorites without changing mode", async () => {
    const { useSidebarPreferences } = await import("@multica/core/navigation");
    useSidebarPreferences.setState({ navigationByOwner: {} });
    const user = userEvent.setup();
    render(<PreferencesTab />, { wrapper: I18nWrapper });
    await user.click(screen.getByRole("button", { name: "Simple" }));
    expect(useSidebarPreferences.getState().navigationByOwner["test-owner"]?.mode).toBe("simple");
    await user.click(screen.getByRole("button", { name: "Customize navigation" }));
    await user.click(screen.getByRole("checkbox", { name: "AI Chat" }));
    expect(useSidebarPreferences.getState().navigationByOwner["test-owner"]?.pinnedEntryIds).not.toContain("chat");
    await user.click(screen.getByRole("button", { name: "Reset favorites" }));
    expect(useSidebarPreferences.getState().navigationByOwner["test-owner"]).toEqual({ mode: "simple", pinnedEntryIds: ["chat", "myIssues", "projects", "agents", "collaboration"] });
  });
});
