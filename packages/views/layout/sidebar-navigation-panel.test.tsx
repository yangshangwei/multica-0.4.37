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
  return <NavigationProvider value={navigation}><SidebarNavigationPanel open={open} onOpenChange={setOpen} compact={compact} trigger={<button>More</button>} entries={[
    { id: "projects", label: "项目", group: "Daily work", keywords: ["projects"], href: "/acme/projects", active: true },
    { id: "start", label: "Start collaboration", group: "Collaboration", onSelect: start },
    { id: "resume", label: "Resume", group: "Collaboration", onSelect: vi.fn(), disabled: true },
  ]} /></NavigationProvider>;
}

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
