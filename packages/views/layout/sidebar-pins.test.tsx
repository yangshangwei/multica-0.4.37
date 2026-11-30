import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PinnedItem } from "@multica/core/types";
import { SidebarProvider } from "@multica/ui/components/ui/sidebar";
import { NavigationProvider } from "../navigation";
import { renderWithI18n } from "../test/i18n";
import { SidebarPinList, SortablePinItem } from "./sidebar-pins";

const pins: PinnedItem[] = ["one", "two", "three"].map((id, index) => ({
  id, workspace_id: "workspace", user_id: "viewer", item_type: "issue",
  item_id: id, position: index, created_at: "2026-11-30T00:00:00Z",
}));
const push = vi.fn();
const openInNewTab = vi.fn();
const onReorder = vi.fn();
const onUnpin = vi.fn();

function Harness({ items = pins, remove }: { items?: PinnedItem[]; remove?: (id: string) => void }) {
  return <NavigationProvider value={{ pathname: "/acme/issues", searchParams: new URLSearchParams(), hash: "", push, replace: vi.fn(), back: vi.fn(),
    getShareableUrl: (path) => `https://example.test${path}`, openInNewTab }}>
    <SidebarProvider><SidebarPinList pins={items} onReorder={onReorder}>
      {(pin, actions) => <SortablePinItem key={pin.id} pin={pin} href={`/acme/issues/${pin.item_id}`}
        pathname="/acme/issues" label={`Issue ${pin.id}`} iconNode={<span aria-hidden />} onUnpin={() => { onUnpin(pin.id); remove?.(pin.id); }} {...actions} />}
    </SidebarPinList></SidebarProvider>
  </NavigationProvider>;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const row = this.closest("[data-pin-id]");
    const index = pins.findIndex((pin) => pin.id === row?.getAttribute("data-pin-id"));
    return { x: 0, y: Math.max(index, 0) * 40, top: Math.max(index, 0) * 40, left: 0,
      right: 240, bottom: (Math.max(index, 0) + 1) * 40, width: 240, height: 40, toJSON: () => ({}) };
  });
});
afterEach(() => vi.restoreAllMocks());

describe("sidebar pin interactions with real menus and drag sensors", () => {
  it("keeps named actions outside the link and supports keyboard reorder/unpin", async () => {
    renderWithI18n(<Harness />);
    const link = screen.getByRole("link", { name: "Issue two" });
    expect(within(link).queryByRole("button")).not.toBeInTheDocument();
    const actions = screen.getByRole("button", { name: "Actions for Issue two" });
    actions.focus();
    await userEvent.keyboard("{Enter}");
    const moveUp = await screen.findByRole("menuitem", { name: "Move up" });
    moveUp.focus();
    await userEvent.keyboard("{Enter}");
    expect(onReorder).toHaveBeenCalledWith([pins[1], pins[0], pins[2]]);
    expect(push).not.toHaveBeenCalled();
    await userEvent.click(actions);
    const unpin = await screen.findByRole("menuitem", { name: "Unpin" });
    unpin.focus();
    await userEvent.keyboard("{Enter}");
    expect(onUnpin).toHaveBeenCalledWith("two");
    expect(push).not.toHaveBeenCalled();
  });

  it("supports keyboard drag and leaves the next ordinary link click intact", async () => {
    renderWithI18n(<Harness />);
    const handle = screen.getByRole("button", { name: "Reorder Issue one" });
    handle.focus();
    await userEvent.keyboard(" ");
    await waitFor(() => expect(handle).toHaveAttribute("aria-pressed", "true"));
    await userEvent.keyboard("{ArrowDown}");
    await userEvent.keyboard(" ");
    await waitFor(() => expect(onReorder).toHaveBeenCalledWith([pins[1], pins[0], pins[2]]));
    await userEvent.click(screen.getByRole("link", { name: "Issue one" }));
    expect(push).toHaveBeenCalledWith("/acme/issues/one");
    fireEvent.click(screen.getByRole("link", { name: "Issue one" }), { ctrlKey: true });
    expect(openInNewTab).toHaveBeenCalledWith("/acme/issues/one", "Issue one");
  });

  it("moves focus to the neighboring pin when unpin removes its menu trigger", async () => {
    function Removable() {
      const [items, setItems] = useState(pins);
      return <Harness items={items} remove={(id) => setItems((current) => current.filter((pin) => pin.id !== id))} />;
    }
    renderWithI18n(<Removable />);
    await userEvent.click(screen.getByRole("button", { name: "Actions for Issue two" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Unpin" }));
    expect(screen.queryByRole("link", { name: "Issue two" })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("link", { name: "Issue three" })).toHaveFocus());
  });

  it("cancels the pointer sensor on window blur and ignores its late pointer-up", async () => {
    const view = renderWithI18n(<Harness />);
    const handle = screen.getByRole("button", { name: "Reorder Issue one" });
    fireEvent.pointerDown(handle, { pointerId: 1, pointerType: "mouse", isPrimary: true, button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(document, { pointerId: 1, pointerType: "mouse", clientX: 10, clientY: 20 });
    await waitFor(() => expect(handle).toHaveAttribute("aria-pressed", "true"));
    fireEvent.pointerMove(document, { pointerId: 1, pointerType: "mouse", clientX: 10, clientY: 60 });
    view.rerender(<Harness items={[pins[0]!, pins[2]!]} />);
    expect(screen.getByRole("link", { name: "Issue two" })).toBeInTheDocument();
    fireEvent(window, new Event("blur"));
    await waitFor(() => expect(handle).not.toHaveAttribute("aria-pressed", "true"));
    expect(screen.queryByRole("link", { name: "Issue two" })).not.toBeInTheDocument();
    fireEvent.pointerUp(document, { pointerId: 1, pointerType: "mouse", clientX: 10, clientY: 95 });
    expect(onReorder).not.toHaveBeenCalled();
    fireEvent.pointerDown(handle, { pointerId: 2, pointerType: "mouse", isPrimary: true, button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(document, { pointerId: 2, pointerType: "mouse", clientX: 10, clientY: 20 });
    await waitFor(() => expect(handle).toHaveAttribute("aria-pressed", "true"));
    fireEvent.pointerCancel(document, { pointerId: 2 });
    await waitFor(() => expect(handle).not.toHaveAttribute("aria-pressed", "true"));
  });

  it.each(["{Escape}", " "])("adopts cache changes after a cancelled or no-op drag (%s)", async (finish) => {
    const view = renderWithI18n(<Harness />);
    screen.getByRole("button", { name: "Reorder Issue one" }).focus();
    await userEvent.keyboard(" ");
    await waitFor(() => expect(screen.getByRole("button", { name: "Reorder Issue one" })).toHaveAttribute("aria-pressed", "true"));
    view.rerender(<Harness items={[pins[0]!, pins[2]!]} />);
    expect(screen.getByRole("link", { name: "Issue two" })).toBeInTheDocument();
    await userEvent.keyboard(finish);
    await waitFor(() => expect(screen.queryByRole("link", { name: "Issue two" })).not.toBeInTheDocument());
    expect(onReorder).not.toHaveBeenCalled();
    view.rerender(<Harness items={[pins[2]!]} />);
    expect(screen.queryByRole("link", { name: "Issue one" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: "Issue three" }));
    expect(push).toHaveBeenCalledWith("/acme/issues/three");
  });
});
