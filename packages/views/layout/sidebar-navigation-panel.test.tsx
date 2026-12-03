import { useState } from "react";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { NavigationProvider, type NavigationAdapter } from "../navigation";
import { renderWithI18n } from "../test/i18n";
import { SidebarNavigationPanel } from "./sidebar-navigation-panel";

const navigation: NavigationAdapter = { pathname: "/acme/projects", searchParams: new URLSearchParams(), hash: "", push: vi.fn(), replace: vi.fn(), back: vi.fn(), getShareableUrl: (path) => path };
function Harness({ compact = false, start = vi.fn() }) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  return <NavigationProvider value={navigation}><SidebarNavigationPanel open={open} onOpenChange={setOpen} compact={compact} trigger={<button>More</button>} entries={[
    { id: "projects", label: "项目", group: "Daily work", keywords: ["projects"], href: "/acme/projects", active: true, pin: { pinned, onToggle: () => setPinned(!pinned) } },
    { id: "myIssues", label: "My Issues", group: "Daily work", href: "/acme/my-issues", pin: { pinned: true, disabled: true, disabledReason: "Always shown", onToggle: vi.fn() } },
    { id: "start", label: "Start collaboration", group: "Collaboration", onSelect: start },
    { id: "resume", label: "Resume", group: "Collaboration", onSelect: vi.fn(), disabled: true },
  ]} /></NavigationProvider>;
}

it.each([false, true])("pins and unpins without navigating, closing, or clearing the search (compact: %s)", async (compact) => {
  const user = userEvent.setup();
  vi.mocked(navigation.push).mockClear();
  renderWithI18n(<Harness compact={compact} />);
  await user.click(screen.getByRole("button", { name: "More" }));
  const input = screen.getByRole("textbox", { name: "Search features" });
  await user.type(input, "projects");
  const pin = screen.getByRole("button", { name: "Pin 项目 to favorites" });
  expect(pin).toHaveAttribute("aria-pressed", "false");
  await user.click(pin);
  expect(screen.getByRole("button", { name: "Unpin 项目 from favorites" })).toHaveAttribute("aria-pressed", "true");
  expect(input).toHaveValue("projects");
  expect(navigation.push).not.toHaveBeenCalled();
  await user.keyboard(" ");
  expect(screen.getByRole("button", { name: "Pin 项目 to favorites" })).toHaveAttribute("aria-pressed", "false");
  expect(input).toBeVisible();
});

it("keeps required entries pinned and explains why", async () => {
  const user = userEvent.setup();
  renderWithI18n(<Harness />);
  await user.click(screen.getByRole("button", { name: "More" }));
  const pin = screen.getByRole("button", { name: "My Issues: Always shown" });
  expect(pin).toBeDisabled();
  expect(pin).toHaveAttribute("aria-pressed", "true");
  expect(pin.parentElement).toHaveAttribute("title", "My Issues: Always shown");
  expect(screen.getByRole("link", { name: "My Issues" })).toBeEnabled();
});

it("searches localized labels and English keywords, marks the destination, and preserves link routing", async () => {
  const user = userEvent.setup();
  renderWithI18n(<Harness />);
  await user.click(screen.getByRole("button", { name: "More" }));
  const input = screen.getByRole("textbox", { name: "Search features" });
  expect(input).toHaveFocus();
  await user.type(input, "projects");
  expect(screen.getByRole("link", { name: "项目" })).toHaveAttribute("aria-current", "page");
  expect(screen.queryByRole("button", { name: "Start collaboration" })).not.toBeInTheDocument();
  await user.clear(input);
  await user.type(input, "absent");
  expect(screen.getByText("No features match your search.")).toBeVisible();
  await user.clear(input);
  await user.click(screen.getByRole("link", { name: "项目" }));
  expect(navigation.push).toHaveBeenCalledWith("/acme/projects");
  await waitFor(() => expect(screen.queryByRole("textbox")).not.toBeInTheDocument());
});

it("uses a single compact dialog, dismisses with Escape and restores its trigger", async () => {
  const user = userEvent.setup();
  renderWithI18n(<Harness compact />);
  const trigger = screen.getByRole("button", { name: "More" });
  await user.click(trigger);
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
  expect(screen.getByRole("button", { name: "Resume" })).toBeDisabled();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(trigger).toHaveFocus());
});

it("closes before invoking a creation action", async () => {
  const user = userEvent.setup(); const start = vi.fn();
  renderWithI18n(<Harness start={start} />);
  await user.click(screen.getByRole("button", { name: "More" }));
  await user.click(screen.getByRole("button", { name: "Start collaboration" }));
  expect(start).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(screen.queryByRole("textbox")).not.toBeInTheDocument());
});
