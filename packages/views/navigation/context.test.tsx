import { act, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { NavigationProvider, useNavigation } from "./context";
import type { NavigationAdapter } from "./types";

it("invalidates pending navigation work synchronously without changing committed route identity", () => {
  let adapter!: NavigationAdapter;
  let platformAttempt = 0;
  function Probe() { adapter = useNavigation(); return null; }
  render(<NavigationProvider value={{ pathname: "/account", searchParams: new URLSearchParams("view=inbox"), hash: "", navigationKey: 1,
    push: vi.fn(), replace: vi.fn(), back: vi.fn(), forward: vi.fn(), openInNewTab: vi.fn(), getShareableUrl: (path) => path,
    getNavigationAttemptKey: () => platformAttempt }}><Probe /></NavigationProvider>);
  for (const navigate of [() => adapter.push("/other"), () => adapter.replace("/other"), () => adapter.back(), () => adapter.forward?.()]) {
    const before = adapter.getNavigationAttemptKey?.();
    act(() => {
      navigate();
      expect(adapter.getNavigationAttemptKey?.()).not.toBe(before);
      expect(adapter.navigationKey).toBe(1);
    });
  }
  const before = adapter.getNavigationAttemptKey?.();
  act(() => { adapter.replace("/account?view=inbox", { preserveView: true }); adapter.openInNewTab?.("/other"); });
  expect(adapter.getNavigationAttemptKey?.()).toBe(before);
  platformAttempt += 1;
  expect(adapter.getNavigationAttemptKey?.()).not.toBe(before);
});
