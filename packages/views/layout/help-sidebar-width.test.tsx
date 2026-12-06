import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { Sidebar, SidebarProvider } from "@multica/ui/components/ui/sidebar";
import { WorkspaceSlugProvider } from "@multica/core/paths";
import { NavigationProvider, type NavigationAdapter } from "../navigation";
import { renderWithI18n } from "../test/i18n";
import { HelpLauncher } from "./help-launcher";

// Width persistence and collapsed-avatar restoration live in
// sidebar-account-menu.test.tsx after the deliberate C-menu relocation.
it("keeps assistance focused on help after width moves to Sidebar settings", async () => {
  const navigation: NavigationAdapter = {
    pathname: "/acme/issues", searchParams: new URLSearchParams(), hash: "",
    push: vi.fn(), replace: vi.fn(), back: vi.fn(), getShareableUrl: (path) => path,
  };
  renderWithI18n(<WorkspaceSlugProvider slug="acme"><NavigationProvider value={navigation}>
    <SidebarProvider><Sidebar><HelpLauncher /></Sidebar></SidebarProvider>
  </NavigationProvider></WorkspaceSlugProvider>);
  await userEvent.click(screen.getByRole("button", { name: "Help" }));
  expect(await screen.findByRole("menuitem", { name: "Feedback" })).toBeVisible();
  expect(screen.queryByRole("menuitem", { name: "Sidebar width" })).not.toBeInTheDocument();
  expect(screen.getByRole("menuitem", { name: "Docs" })).toHaveAttribute("href", "/acme/docs");
  expect(screen.getByRole("menuitem", { name: "Changelog" })).toHaveAttribute("href", "/acme/changelog");
});
