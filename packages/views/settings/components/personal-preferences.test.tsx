import type { ReactNode } from "react";
import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach, vi } from "vitest";
import { render, screen, act, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nProvider } from "@multica/core/i18n/react";
import enCommon from "../../locales/en/common.json";
import enSettings from "../../locales/en/settings.json";

const mockPersist = vi.hoisted(() => vi.fn());
const mockUpdateMe = vi.hoisted(() => vi.fn());
const sessionRef = vi.hoisted(() => ({ current: "session-1" }));
const apiRef = vi.hoisted(() => ({ current: { updateMe: mockUpdateMe, getSessionScope: () => sessionRef.current } }));
const mockReload = vi.hoisted(() => vi.fn());
const mockToastWarning = vi.hoisted(() => vi.fn());
const mockToastError = vi.hoisted(() => vi.fn());
const mockToastSuccess = vi.hoisted(() => vi.fn());
const mockSetTheme = vi.hoisted(() => vi.fn());
const mockSetUser = vi.hoisted(() => vi.fn());
const userRef = vi.hoisted(() => ({
  current: null as { id: string; timezone?: string | null } | null,
}));

vi.mock("@multica/ui/components/common/theme-provider", () => ({
  useTheme: () => ({ theme: "light", setTheme: mockSetTheme }),
}));
vi.mock("@multica/core/i18n/react", async () => ({
  ...await vi.importActual<typeof import("@multica/core/i18n/react")>("@multica/core/i18n/react"),
  useLocaleAdapter: () => ({ persist: mockPersist, getUserChoice: () => null, getSystemPreferences: () => [] }),
}));
vi.mock("@multica/core/api", () => ({
  getApi: () => apiRef.current,
}));
vi.mock("sonner", () => ({ toast: { warning: mockToastWarning, error: mockToastError, success: mockToastSuccess } }));
vi.mock("@multica/core/auth", () => {
  const state = () => ({
    user: userRef.current,
    status: userRef.current ? "authenticated" as const : "unauthenticated" as const,
    setUser: mockSetUser,
  });
  return { useAuthStore: Object.assign(
    (selector: (value: ReturnType<typeof state>) => unknown) => selector(state()),
    { getState: state },
  ) };
});

import { PersonalPreferences } from "./personal-preferences";
import { useCommentComposerStore } from "@multica/core/issues/stores";

function I18nWrapper({ children }: { children: ReactNode }) {
  return <I18nProvider locale="en" resources={{ en: { common: enCommon, settings: enSettings } }}>{children}</I18nProvider>;
}

// The extracted personal content deliberately receives no QueryClient or workspace provider.
// Workspace settings composition is covered in preferences-tab.test.tsx.
afterEach(cleanup);

describe("PersonalPreferences — Language switcher", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionRef.current = "session-1";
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
    render(<PersonalPreferences />, { wrapper: I18nWrapper });

    await pickLanguage(user, "English");

    expect(mockPersist).not.toHaveBeenCalled();
    expect(mockUpdateMe).not.toHaveBeenCalled();
    expect(mockReload).not.toHaveBeenCalled();
  });

  it("shows a confirmation toast when the theme is saved locally", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<PersonalPreferences />, { wrapper: I18nWrapper });

    await user.click(screen.getByRole("combobox", { name: "Theme" }));
    await user.click(await screen.findByRole("option", { name: "Dark" }));

    expect(mockSetTheme).toHaveBeenCalledWith("dark");
    expect(mockToastSuccess).toHaveBeenCalledTimes(1);
  });

  it("waits for native theme persistence and does not announce a failed save", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    let settle: (saved: boolean) => void = () => {};
    mockSetTheme.mockReturnValueOnce(new Promise<boolean>((resolve) => { settle = resolve; }));
    render(<PersonalPreferences />, { wrapper: I18nWrapper });
    await user.click(screen.getByRole("combobox", { name: "Theme" }));
    await user.click(await screen.findByRole("option", { name: "Dark" }));
    expect(mockToastSuccess).not.toHaveBeenCalled();
    await act(async () => { settle(false); });
    expect(mockToastSuccess).not.toHaveBeenCalled();
  });

  it("when not logged in: persists + reloads, no PATCH", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<PersonalPreferences />, { wrapper: I18nWrapper });

    await pickLanguage(user, "中文");

    expect(mockPersist).toHaveBeenCalledWith("zh-Hans");
    expect(mockUpdateMe).not.toHaveBeenCalled();
    expect(mockToastSuccess).toHaveBeenCalledTimes(1);
    expect(mockReload).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(900));
    expect(mockReload).toHaveBeenCalledTimes(1);
    expect(mockToastWarning).not.toHaveBeenCalled();
  });

  it("ignores a language response from a replaced session for the same user", async () => {
    userRef.current = { id: "user-1" };
    let finish!: (value: object) => void;
    mockUpdateMe.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<PersonalPreferences />, { wrapper: I18nWrapper });
    await pickLanguage(user, "中文");
    sessionRef.current = "session-2";
    await act(async () => finish({}));
    act(() => vi.advanceTimersByTime(3000));
    expect(mockToastSuccess).not.toHaveBeenCalled();
    expect(mockToastWarning).not.toHaveBeenCalled();
    expect(mockReload).not.toHaveBeenCalled();
  });

  it.each(["api", "session"])("does not refresh a replacement %s from a scheduled language timer", async (replacement) => {
    userRef.current = { id: "user-1" };
    mockUpdateMe.mockResolvedValueOnce({});
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<PersonalPreferences />, { wrapper: I18nWrapper });
    await pickLanguage(user, "中文");
    expect(mockToastSuccess).toHaveBeenCalledTimes(1);
    if (replacement === "api") {
      apiRef.current = { updateMe: mockUpdateMe, getSessionScope: () => sessionRef.current };
    } else {
      sessionRef.current = "session-2";
    }
    act(() => vi.advanceTimersByTime(3000));
    expect(mockReload).not.toHaveBeenCalled();
  });

  it("keeps the same-owner locale reload when the personal surface closes", async () => {
    userRef.current = { id: "user-1" };
    mockUpdateMe.mockResolvedValueOnce({});
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const view = render(<PersonalPreferences />, { wrapper: I18nWrapper });
    await pickLanguage(user, "中文");
    view.unmount();
    act(() => vi.advanceTimersByTime(900));
    expect(mockReload).toHaveBeenCalledTimes(1);
  });

  it("rejects a language choice from a popup belonging to an expired session", async () => {
    userRef.current = { id: "user-1" };
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<PersonalPreferences />, { wrapper: I18nWrapper });
    await user.click(screen.getByRole("combobox", { name: "Language" }));
    sessionRef.current = "session-2";
    await user.click(await screen.findByRole("option", { name: "中文" }));
    expect(mockPersist).not.toHaveBeenCalled();
    expect(mockUpdateMe).not.toHaveBeenCalled();
    expect(mockToastSuccess).not.toHaveBeenCalled();
  });

  it("offers exactly Chinese and English", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<PersonalPreferences />, { wrapper: I18nWrapper });
    await user.click(screen.getByRole("combobox", { name: "Language" }));
    const options = await screen.findAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual(["English", "中文"]);
  });

  it("when logged in + PATCH success: confirms the save before reloading", async () => {
    userRef.current = { id: "user-1" };
    mockUpdateMe.mockResolvedValueOnce({});
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<PersonalPreferences />, { wrapper: I18nWrapper });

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
    render(<PersonalPreferences />, { wrapper: I18nWrapper });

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

describe("PersonalPreferences — Timezone section", () => {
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
    sessionRef.current = "session-1";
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
    render(<PersonalPreferences />, { wrapper: I18nWrapper });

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
    render(<PersonalPreferences />, { wrapper: I18nWrapper });

    await pickTimezone(user, "Asia/Tokyo");

    await waitFor(() => {
      expect(mockUpdateMe).toHaveBeenCalledWith({ timezone: "Asia/Tokyo" });
      expect(mockSetUser).toHaveBeenCalledWith(updatedUser);
      expect(mockToastSuccess).toHaveBeenCalledTimes(1);
    });
  });

  it("does not publish a timezone response after same-user logout and login", async () => {
    userRef.current = { id: "user-1", timezone: "Asia/Shanghai" };
    let finish!: (value: object) => void;
    mockUpdateMe.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    const user = userEvent.setup();
    render(<PersonalPreferences />, { wrapper: I18nWrapper });
    await pickTimezone(user, "Asia/Tokyo");
    sessionRef.current = "session-2";
    await act(async () => finish({ id: "user-1", timezone: "Asia/Tokyo" }));
    expect(mockSetUser).not.toHaveBeenCalled();
    expect(mockToastSuccess).not.toHaveBeenCalled();
    expect(mockToastError).not.toHaveBeenCalled();
  });

  it("surfaces a toast when the PATCH fails", async () => {
    userRef.current = { id: "user-1", timezone: "Asia/Shanghai" };
    mockUpdateMe.mockRejectedValueOnce(new Error("network down"));
    const user = userEvent.setup();
    render(<PersonalPreferences />, { wrapper: I18nWrapper });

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
    render(<PersonalPreferences />, { wrapper: I18nWrapper });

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
    render(<PersonalPreferences />, { wrapper: I18nWrapper });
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
    render(<PersonalPreferences />, { wrapper: I18nWrapper });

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

describe("PersonalPreferences — Sticky comment bar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionRef.current = "session-1";
    userRef.current = null;
    useCommentComposerStore.setState({ sticky: true });
  });

  afterEach(() => {
    cleanup();
  });

  it("renders on by default and toggles the preference off with a saved toast", async () => {
    const user = userEvent.setup();
    render(<PersonalPreferences />, { wrapper: I18nWrapper });

    const toggle = screen.getByRole("switch", { name: "Sticky comment bar" });
    expect(toggle).toHaveAttribute("aria-checked", "true");

    await user.click(toggle);

    expect(useCommentComposerStore.getState().sticky).toBe(false);
    expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(mockToastSuccess).toHaveBeenCalledTimes(1);
  });
});

describe("PersonalPreferences — account-only scope", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    userRef.current = { id: "user-1" };
    sessionRef.current = "session-1";
  });

  it("renders personal controls without workspace providers or background requests", () => {
    render(<PersonalPreferences />, { wrapper: I18nWrapper });
    expect(screen.getByRole("combobox", { name: "Theme" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Language" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Viewing Timezone" })).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Sticky comment bar" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Customize navigation" })).not.toBeInTheDocument();
    expect(screen.queryByRole("switch", { name: "Project" })).not.toBeInTheDocument();
    expect(screen.queryByRole("switch", { name: "Floating chat window" })).not.toBeInTheDocument();
    expect(mockUpdateMe).not.toHaveBeenCalled();
  });
});
