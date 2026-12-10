// @vitest-environment jsdom

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { WorkspaceSlugProvider } from "@multica/core/paths";
import { Tabs } from "@multica/ui/components/ui/tabs";
import { NavigationProvider } from "../navigation";
import { renderWithI18n } from "../test/i18n";
import enLayout from "../locales/en/layout.json";
import { MARKETPLACE_CATEGORIES, MarketplaceWelcome, type MarketplaceCategory } from "./marketplace-welcome";

function setup(category: MarketplaceCategory = MARKETPLACE_CATEGORIES[0]) {
  return renderWithI18n(
    <WorkspaceSlugProvider slug="acme">
      <NavigationProvider
        value={{
          pathname: "/acme/marketplace",
          searchParams: new URLSearchParams(`type=${category.value}`),
          hash: "",
          push: vi.fn(),
          replace: vi.fn(),
          back: vi.fn(),
          getShareableUrl: (path) => path,
        }}
      >
        <Tabs value={category.value}>
          <MarketplaceWelcome category={category} />
        </Tabs>
      </NavigationProvider>
    </WorkspaceSlugProvider>,
  );
}

describe("MarketplaceWelcome", () => {
  it("keeps the usage example collapsed by default and opens it on demand", async () => {
    const user = userEvent.setup();
    setup(MARKETPLACE_CATEGORIES[3]);

    expect(screen.queryByRole("dialog", { name: enLayout.marketplace.example.label })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: enLayout.marketplace.example.show }));
    const popover = within(screen.getByRole("dialog", { name: enLayout.marketplace.example.label }));
    expect(popover.getByText(enLayout.marketplace.example.task)).toBeVisible();
    expect(popover.getByText(enLayout.marketplace.agent_templates.resource)).toBeVisible();
    expect(popover.getByRole("link", { name: enLayout.marketplace.example.docs })).toHaveAttribute(
      "href",
      "/acme/docs/agents",
    );
  });
});
