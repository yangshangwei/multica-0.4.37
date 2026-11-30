import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { Sidebar, SidebarProvider, useSidebar } from "@multica/ui/components/ui/sidebar";
import { WorkspaceSlugProvider } from "@multica/core/paths";
import { NavigationProvider, type NavigationAdapter } from "../navigation";
import { renderWithI18n } from "../test/i18n";
import { HelpLauncher } from "./help-launcher";

beforeEach(() => localStorage.clear());

function ResponsiveHelp() {
  const { state, isCompact } = useSidebar();
  const iconCollapsed = state === "collapsed" && !isCompact;
  return <HelpLauncher tooltip={iconCollapsed} />;
}

it("retains the actual Help trigger and focus when a width choice expands the icon rail", async () => {
  const navigation: NavigationAdapter = {
    pathname: "/acme/issues", searchParams: new URLSearchParams(), hash: "",
    push: vi.fn(), replace: vi.fn(), back: vi.fn(), getShareableUrl: (path) => path,
  };
  const { container } = renderWithI18n(
    <WorkspaceSlugProvider slug="acme"><NavigationProvider value={navigation}>
      <SidebarProvider defaultOpen={false}><Sidebar collapsible="icon"><ResponsiveHelp /></Sidebar></SidebarProvider>
    </NavigationProvider></WorkspaceSlugProvider>,
  );
  const user = userEvent.setup();
  const help = screen.getByRole("button", { name: "Help" });
  await user.click(help);
  const widths = await screen.findByRole("menuitem", { name: "Sidebar width" });
  act(() => widths.focus());
  await user.keyboard("{ArrowRight}");
  await user.click(await screen.findByRole("menuitemradio", { name: "300 pixels" }));
  await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
  expect(container.querySelector('[data-slot="sidebar"]')).toHaveAttribute("data-state", "expanded");
  expect(screen.getByRole("button", { name: "Help" })).toBe(help);
  await waitFor(() => expect(help).toHaveFocus());
});

it("changes and persists sidebar width from the actual Help menu without navigation", async () => {
  const navigation: NavigationAdapter = {
    pathname: "/acme/issues", searchParams: new URLSearchParams(), hash: "",
    push: vi.fn(), replace: vi.fn(), back: vi.fn(), getShareableUrl: (path) => path,
  };
  const { container } = renderWithI18n(
    <WorkspaceSlugProvider slug="acme"><NavigationProvider value={navigation}>
      <SidebarProvider><Sidebar><HelpLauncher /></Sidebar></SidebarProvider>
    </NavigationProvider></WorkspaceSlugProvider>,
  );
  const user = userEvent.setup();
  const help = screen.getByRole("button", { name: "Help" });
  help.focus();
  await user.keyboard("{Enter}");
  const widths = await screen.findByRole("menuitem", { name: "Sidebar width" });
  widths.focus();
  await user.keyboard("{ArrowRight}");
  const wide = await screen.findByRole("menuitemradio", { name: "300 pixels" });
  await user.click(wide);
  await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
  expect(container.querySelector('[data-slot="sidebar-wrapper"]')).toHaveStyle({ "--sidebar-width": "300px" });
  expect(localStorage.getItem("sidebar_width")).toBe("300");
  expect(navigation.push).not.toHaveBeenCalled();
  await waitFor(() => expect(help).toHaveFocus());
});
