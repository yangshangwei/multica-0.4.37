import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useTheme } from "@multica/ui/components/common/theme-provider";
import { DesktopAppearanceProvider, useDesktopAppearance } from "./desktop-appearance-provider";
import { DESKTOP_CANVAS_COLORS, type AppearanceSnapshot } from "../../../shared/appearance";

const error = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { error } }));
const initial: AppearanceSnapshot = { skin: "paper", colorMode: "dark", resolvedTheme: "dark", revision: 1, backgroundColor: DESKTOP_CANVAS_COLORS.paper.dark };
function Consumer() {
  const { skin, setSkin } = useDesktopAppearance();
  const { theme, resolvedTheme, setTheme } = useTheme();
  return <>
    <output>{skin}/{theme}/{resolvedTheme}</output>
    <button onClick={() => { void setSkin("nord"); }}>Skin</button>
    <button onClick={() => { void setTheme("light"); }}>Mode</button>
    <button onClick={() => { void setTheme((value) => value === "dark" ? "system" : "dark"); }}>Functional</button>
  </>;
}
function setup() {
  let current = initial;
  let listener: ((snapshot: AppearanceSnapshot) => void) | undefined;
  const unsubscribe = vi.fn();
  const set = vi.fn(async (patch) => {
    current = { ...current, ...patch, resolvedTheme: patch.colorMode === "light" ? "light" : "dark", revision: current.revision + 1 };
    current.backgroundColor = DESKTOP_CANVAS_COLORS[current.skin][current.resolvedTheme];
    return current;
  });
  Object.defineProperty(window, "desktopAPI", { configurable: true, value: { appearance: {
    get: () => current, set,
    onChanged: (handler: typeof listener) => { listener = handler; return unsubscribe; },
  } } });
  const view = render(<DesktopAppearanceProvider locale="en"><Consumer /></DesktopAppearanceProvider>);
  return { ...view, set, unsubscribe, broadcast: (next: AppearanceSnapshot) => { current = next; act(() => listener?.(next)); } };
}
afterEach(() => { vi.clearAllMocks(); });

describe("desktop native appearance projection", () => {
  it("sets initial DOM and adapts existing shared mode consumers without changing skin", async () => {
    const { set } = setup();
    expect(screen.getByText("paper/dark/dark")).toBeInTheDocument();
    expect(document.documentElement.dataset.desktopSkin).toBe("paper");
    expect(document.documentElement).toHaveClass("dark");
    fireEvent.click(screen.getByText("Mode"));
    await waitFor(() => expect(screen.getByText("paper/light/light")).toBeInTheDocument());
    expect(set).toHaveBeenCalledWith({ colorMode: "light" });
    expect(document.documentElement).toHaveClass("light");
    expect(document.documentElement).not.toHaveClass("dark");
  });

  it("changes skin through a partial patch and keeps color mode", async () => {
    const { set } = setup();
    fireEvent.click(screen.getByText("Skin"));
    await waitFor(() => expect(screen.getByText("nord/dark/dark")).toBeInTheDocument());
    expect(set).toHaveBeenCalledWith({ skin: "nord" });
  });

  it("projects newer system/window broadcasts without echoing writes or accepting stale replies", () => {
    const { broadcast, set, unmount, unsubscribe } = setup();
    broadcast({ ...initial, skin: "glass", colorMode: "system", resolvedTheme: "light", revision: 4 });
    broadcast({ ...initial, revision: 2 });
    expect(screen.getByText("glass/system/light")).toBeInTheDocument();
    expect(set).not.toHaveBeenCalled();
    unmount();
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it("keeps committed mode and reports rejected persistence", async () => {
    const { set } = setup();
    set.mockRejectedValueOnce(new Error("disk full"));
    fireEvent.click(screen.getByText("Mode"));
    await waitFor(() => expect(error).toHaveBeenCalledWith("Appearance could not be saved. Please try again."));
    expect(screen.getByText("paper/dark/dark")).toBeInTheDocument();
  });

  it("resolves functional setters against the current native mode", async () => {
    const { set } = setup();
    fireEvent.click(screen.getByText("Functional"));
    await waitFor(() => expect(set).toHaveBeenCalledWith({ colorMode: "system" }));
  });
});
