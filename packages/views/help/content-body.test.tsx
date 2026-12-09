import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { renderWithI18n } from "../test/i18n";
import PageGuideBody from "./content-body";
import { PAGE_GUIDE_IDS, type PageGuideContext } from "./page-guide-catalog";
import { SETTINGS_GUIDE_VARIANTS, useGuideSummary } from "./content-summary";
import enHelp from "../locales/en/page-guide.json";
import zhHelp from "../locales/zh-Hans/page-guide.json";
import enSettings from "../locales/en/settings.json";
import zhSettings from "../locales/zh-Hans/settings.json";

afterEach(cleanup);

function Summary({ context }: { context: PageGuideContext }) {
  const summary = useGuideSummary(context);
  return <section><h1>{summary.title}</h1><p>{summary.purpose}</p><ul>{summary.points.map((point) => <li key={point}>{point}</li>)}</ul>{summary.distinction && <p>{summary.distinction.body}</p>}</section>;
}

describe("page guide content", () => {
  for (const locale of ["en", "zh-Hans"] as const) {
    it(`renders all menu guides without workspace or query providers (${locale})`, () => {
      for (const id of PAGE_GUIDE_IDS) {
        const { container, unmount } = renderWithI18n(<PageGuideBody context={{ id }} />, { locale });
        expect(screen.getByRole("heading", { level: 2 }).textContent?.length, id).toBeGreaterThan(1);
        expect(screen.getAllByRole("listitem").length, id).toBeGreaterThanOrEqual(2);
        expect(container.textContent, id).not.toMatch(/\{\{|welcome\.[a-z_]+|settings\.overview\.|views\.notifications\./);
        expect(container.querySelectorAll("input, textarea, select, a, [contenteditable=true]"), id).toHaveLength(0);
        expect(container.textContent, id).not.toMatch(/Meet your first|No issues related to you yet|暂时没有|招第一位/);
        unmount();
      }
    });

    it(`keeps MCP examples manual and passive (${locale})`, async () => {
      const t = locale === "en" ? enHelp : zhHelp;
      const domain = (locale === "en" ? enSettings : zhSettings).mcp.welcome;
      const user = userEvent.setup();
      renderWithI18n(<PageGuideBody context={{ id: "mcp" }} />, { locale });
      expect(screen.getByText(domain.assign_description)).toBeVisible();
      await user.click(screen.getByRole("tab", { name: t.examples }));
      const region = within(screen.getByRole("region", { name: t.examples }));
      expect(region.getByText(domain.browser_name)).toBeVisible();
      expect(region.getByRole("button", { name: t.previous })).toBeDisabled();
      const next = region.getByRole("button", { name: t.next });
      next.focus();
      await user.keyboard("{Enter}");
      expect(region.getByText(domain.configuration_label)).toBeVisible();
      expect(region.getByText(domain.command_value)).toBeVisible();
      expect(next).toHaveFocus();
      await user.click(next);
      expect(region.getByText(domain.selected_agent)).toBeVisible();
      expect(next).toBeDisabled();
      expect(region.getAllByRole("button")).toHaveLength(2);
      expect(region.getByText(t.example_note)).toBeVisible();
    });

    it(`covers settings sections without artificial execution examples (${locale})`, () => {
      const text = locale === "en" ? enHelp : zhHelp;
      for (const variant of SETTINGS_GUIDE_VARIANTS) {
        const { unmount } = renderWithI18n(<PageGuideBody context={{ id: "settings", variant }} />, { locale });
        expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(text.settings[variant].title);
        expect(screen.getByText(text.settings[variant].purpose)).toBeVisible();
        expect(screen.getAllByRole("listitem")).toHaveLength(3);
        expect(screen.queryByRole("tab", { name: text.examples })).not.toBeInTheDocument();
        unmount();
      }
    });

    it(`explains both inbox sources and distinct read behavior without workspace context (${locale})`, () => {
      const text = locale === "en" ? enHelp : zhHelp;
      renderWithI18n(<PageGuideBody context={{ id: "inbox" }} />, { locale });
      expect(screen.getByText(text.inbox.sources.body)).toBeVisible();
      expect(screen.getByText(text.inbox.entry.body)).toBeVisible();
      expect(screen.getByText(text.inbox.read.body)).toBeVisible();
      expect(screen.getByText(text.inbox.navigation)).toBeVisible();
      expect(screen.getByText(text.inbox.organize)).toBeVisible();
      expect(screen.queryByRole("link")).not.toBeInTheDocument();
    });
  }

  it("keeps skill import and update boundaries in the overview and five methods in the example", async () => {
    const user = userEvent.setup();
    renderWithI18n(<PageGuideBody context={{ id: "skills" }} />);
    expect(screen.getByText("Copies from a runtime are snapshots, not a live sync.")).toBeVisible();
    expect(screen.getByText(/work already running stays unchanged/)).toBeVisible();
    await user.click(screen.getByRole("tab", { name: "Examples" }));
    const region = within(screen.getByRole("region", { name: "Examples" }));
    const group = within(region.getByRole("group", { name: "Five ways to add a skill" }));
    expect(group.getAllByText(/SKILL\.md|template|folder|URL|runtime/i).length).toBeGreaterThanOrEqual(5);
    expect(group.queryByRole("button")).not.toBeInTheDocument();
  });

  it("renders every illustrative scene without real controls or navigation", async () => {
    const user = userEvent.setup();
    for (const id of PAGE_GUIDE_IDS) {
      const { unmount } = renderWithI18n(<PageGuideBody context={{ id }} />);
      const tab = screen.queryByRole("tab", { name: "Examples" });
      if (tab) {
        await user.click(tab);
        const region = within(screen.getByRole("region", { name: "Examples" }));
        let hasMore = true;
        while (hasMore) {
          const scene = region.getByRole("group");
          expect(scene.querySelector("button, input, textarea, select, a"), id).toBeNull();
          const next = region.queryByRole("button", { name: "Next example" });
          hasMore = next !== null && !next.hasAttribute("disabled");
          if (hasMore && next) await user.click(next);
        }
      }
      unmount();
    }
  });

  it("distinguishes collaboration responsibility and remains readable without a workspace", () => {
    const current = renderWithI18n(<Summary context={{ id: "collaboration", variant: "current" }} />);
    expect(screen.getByRole("heading")).toHaveTextContent("Current handling");
    expect(screen.getByText(/Issues waiting for your handling/)).toBeVisible();
    current.unmount();
    renderWithI18n(<PageGuideBody context={{ id: "collaboration", variant: "participating" }} />);
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Participating");
    expect(screen.getByText(/without joining their source workspace/)).toBeVisible();
    expect(screen.getByText(/comments do not replace delivery/)).toBeVisible();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("explains view scope rather than treating a filter as first use", () => {
    for (const [context, expected] of [
      [{ id: "my-issues", variant: "created" }, "even after handing them to someone else"],
      [{ id: "inbox", variant: "snoozed" }, "until their chosen time"],
      [{ id: "issues", variant: "members" }, "assigned to members"],
      [{ id: "collaboration-notifications", variant: "archived" }, "put aside after review"],
      [{ id: "usage", variant: "errors" }, "failed runs divided by all runs"],
    ] as const) {
      const { container, unmount } = renderWithI18n(<Summary context={context} />);
      expect(container.textContent).toContain(expected);
      unmount();
    }
  });

  it("uses a clearly named settings overview for an unknown extension", () => {
    renderWithI18n(<Summary context={{ id: "settings", variant: "unknown-extension", label: "Unavailable extension" }} />);
    expect(screen.getByRole("heading")).toHaveTextContent(/^Settings$/);
    expect(screen.queryByText("Unavailable extension")).not.toBeInTheDocument();
  });
});
