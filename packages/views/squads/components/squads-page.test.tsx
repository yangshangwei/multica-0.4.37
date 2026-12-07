import { useState } from "react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { MemberWithUser, Squad, SquadTemplate } from "@multica/core/types";
import { NavigationProvider, type NavigationAdapter } from "../../navigation";
import { renderWithI18n } from "../../test/i18n";
import { SquadsPage } from "./squads-page";

// Shared help tests own the reader lifecycle. Here the saved directory owns
// selecting the squad topic and forwarding the existing docs destination.
vi.mock("../../help/page-guide-entry", () => ({
  PageGuideEntry: ({ context }: { context: { id: string; docsHref?: string } }) =>
    <button type="button" aria-label={`Introduction: ${context.id}`} data-docs-href={context.docsHref} />,
}));

const mocks = vi.hoisted(() => ({
  workspace: { id: "ws-1", slug: "acme" },
  squads: [] as Squad[],
  agents: [] as { id: string; name: string }[],
  members: [] as MemberWithUser[],
  squadsError: false,
  squadsPending: false,
  refetchSquads: vi.fn(),
  templates: [] as SquadTemplate[],
  templatesError: false,
  refetchTemplates: vi.fn(),
  viewState: {
    scope: "all", sortField: "name", sortDirection: "asc", hiddenColumns: [],
    filters: { leaders: [] as string[], creators: [] as string[] },
    setScope: vi.fn(), toggleSort: vi.fn(), setSortField: vi.fn(), setSortDirection: vi.fn(),
    toggleColumn: vi.fn(), toggleFilter: vi.fn(), clearFilters: vi.fn(),
  },
}));

vi.mock("@tanstack/react-query", () => ({
  useQuery: (options: { queryKey: unknown[] }) => options.queryKey[0] === "squads"
    ? { data: mocks.squadsPending ? undefined : mocks.squads, isSuccess: !mocks.squadsPending && !mocks.squadsError, error: mocks.squadsError ? new Error("failed") : null, refetch: mocks.refetchSquads }
    : { data: options.queryKey[0] === "members" ? mocks.members : mocks.agents, isLoading: false, refetch: vi.fn() },
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useMutation: () => ({ isPending: false, mutate: vi.fn() }),
}));
vi.mock("@multica/core/workspace/queries", () => ({
  squadListOptions: () => ({ queryKey: ["squads"] }),
  agentListOptions: () => ({ queryKey: ["agents"] }),
  memberListOptions: () => ({ queryKey: ["members"] }),
  workspaceKeys: { squads: (wsId: string) => ["squads", wsId] },
}));
vi.mock("@multica/core/auth", () => {
  const state = { user: { id: "user-1" } };
  return { useAuthStore: Object.assign((selector: (value: typeof state) => unknown) => selector(state), { getState: () => state }) };
});
vi.mock("@multica/core/paths", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@multica/core/paths")>();
  return {
    ...actual,
    useCurrentWorkspace: () => mocks.workspace,
    useWorkspacePaths: () => actual.paths.workspace(mocks.workspace.slug),
  };
});
vi.mock("@multica/core/squads/stores", () => ({
  useSquadsViewStore: Object.assign((selector: (state: typeof mocks.viewState) => unknown) => selector(mocks.viewState), { getState: () => mocks.viewState }),
  SQUAD_SCOPES: ["mine", "all"], SQUAD_DEFAULT_HIDDEN_COLUMNS: [],
}));
vi.mock("../../agents/create/use-role-templates", () => ({
  useSquadTemplates: () => ({ data: mocks.templates, isLoading: false, isPending: false, isError: mocks.templatesError, refetch: mocks.refetchTemplates }),
}));
vi.mock("../../projects/components/use-squad-for-project-dialog", () => ({
  UseSquadForProjectDialog: ({ template }: { template: SquadTemplate }) => <div role="dialog" aria-label={template.title} />,
}));
vi.mock("../../common/actor-avatar", () => ({
  ActorAvatar: ({ actorId, profileLink }: { actorId: string; profileLink?: boolean }) => (
    <span role="img" aria-label={actorId} data-profile-link={profileLink !== false} />
  ),
}));
vi.mock("@multica/ui/components/common/actor-avatar", () => ({ ActorAvatar: () => null }));

const TEMPLATE: SquadTemplate = {
  key: "feature-delivery", version: 1, name: "Feature delivery", title: "Feature delivery",
  description: "Design, build, review, and verify a feature.", avatar_emoji: "", instructions: "Coordinate the work.",
  leader: { template_key: "tech-lead", title: "Tech lead", name: "Lead", role: "Coordinate", autonomy_level: "coordinator", avatar_emoji: "" },
  members: [],
};
const SQUAD: Squad = {
  id: "squad-1", workspace_id: "ws-1", name: "Payments delivery", description: "Our own workflow",
  instructions: "Keep our conventions.", avatar_url: null, leader_id: "lead-1", creator_id: "user-1",
  created_at: "2026-09-01T00:00:00Z", updated_at: "2026-09-01T00:00:00Z", archived_at: null, archived_by: null,
};
const CURRENT_MEMBER: MemberWithUser = {
  id: "membership-1", workspace_id: "ws-1", user_id: "user-1", role: "member",
  created_at: "2026-09-01T00:00:00Z", name: "Ada", email: "ada@example.com", avatar_url: null,
};

function adapter(): NavigationAdapter {
  return { push: vi.fn(), replace: vi.fn(), back: vi.fn(), pathname: "/acme/squads", searchParams: new URLSearchParams(), hash: "", getShareableUrl: (path) => path };
}
function renderPage(navigation = adapter(), locale: "en" | "zh-Hans" = "en") {
  function Page() {
    const [searchParams, setSearchParams] = useState(navigation.searchParams);
    return (
      <NavigationProvider value={{
        ...navigation,
        searchParams,
        replace: (href) => {
          navigation.replace(href);
          setSearchParams(new URL(href, "http://localhost").searchParams);
        },
      }}>
        <SquadsPage />
      </NavigationProvider>
    );
  }
  const view = renderWithI18n(<Page />, { locale });
  return { ...view, rerenderPage: () => view.rerender(<Page />) };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.workspace = { id: "ws-1", slug: "acme" };
  mocks.squads = [];
  mocks.agents = [{ id: SQUAD.leader_id, name: "Taylor" }];
  mocks.members = [CURRENT_MEMBER];
  mocks.squadsError = false;
  mocks.squadsPending = false;
  mocks.templates = [TEMPLATE];
  mocks.templatesError = false;
  mocks.viewState.scope = "all";
  mocks.viewState.filters = { leaders: [], creators: [] };
});

describe("SquadsPage discovery and management", () => {
  it("shows the saved-squad directory without workspace and template tabs", () => {
    mocks.squads = [SQUAD];
    const navigation = adapter();
    renderPage(navigation);
    expect(screen.getByRole("link", { name: SQUAD.name })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Apply to project" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Workspace" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Templates" })).not.toBeInTheDocument();
  });

  it("redirects legacy template bookmarks to the market and preserves unrelated URL state", async () => {
    const navigation = {
      ...adapter(),
      searchParams: new URLSearchParams("view=templates&context=project"),
      hash: "#catalog",
    };
    renderPage(navigation);
    await waitFor(() => {
      expect(navigation.replace).toHaveBeenCalledWith(
        "/acme/marketplace?context=project&type=squad-templates#catalog",
      );
    });
    expect(screen.queryByRole("tab", { name: "Templates" })).not.toBeInTheDocument();
  });

  it("opens the creation page from the header without displaying a dialog", async () => {
    const user = userEvent.setup();
    mocks.squads = [SQUAD];
    const navigation = adapter();
    renderPage(navigation);
    const link = screen.getByRole("link", { name: "New Squad" });
    expect(link).toHaveAttribute("href", "/acme/squads/new");
    link.focus();
    await user.keyboard("{Enter}");
    expect(navigation.push).toHaveBeenCalledExactlyOnceWith("/acme/squads/new");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("links to the creation chooser and in-app documentation from an empty directory", async () => {
    const user = userEvent.setup();
    const navigation = adapter();
    renderPage(navigation);
    for (const [name, href] of [
      ["New Squad", "/acme/squads/new"],
      ["Read the docs", "/acme/docs/squads"],
      ["Browse templates", "/acme/marketplace?type=squad-templates"],
    ]) {
      const link = screen.getByRole("link", { name });
      expect(link).toHaveAttribute("href", href);
      link.focus();
      await user.keyboard("{Enter}");
      expect(navigation.push).toHaveBeenCalledExactlyOnceWith(href);
      vi.mocked(navigation.push).mockClear();
      await user.click(link);
      expect(navigation.push).toHaveBeenCalledExactlyOnceWith(href);
      vi.mocked(navigation.push).mockClear();
    }
  });

  it("uses the shared agent-style collection header for saved squads", () => {
    mocks.squads = [SQUAD];
    renderPage();

    expect(screen.getByText("Give work to a squad and let the leader coordinate each role.")).toBeVisible();
    expect(screen.getByRole("button", { name: "Introduction: squads" })).toHaveAttribute("data-docs-href", "/acme/docs/squads");
    expect(screen.queryByRole("link", { name: "Learn more →" })).not.toBeInTheDocument();
  });

  it("provides a native squad link and only navigates once for keyboard and pointer activation", async () => {
    const user = userEvent.setup();
    mocks.squads = [SQUAD];
    const navigation = adapter();
    renderPage(navigation);
    const link = screen.getByRole("link", { name: SQUAD.name });
    expect(link).toHaveAttribute("href", "/acme/squads/squad-1");
    link.focus();
    await user.keyboard("{Enter}");
    expect(navigation.push).toHaveBeenCalledExactlyOnceWith("/acme/squads/squad-1");
    vi.mocked(navigation.push).mockClear();
    await user.click(link);
    expect(navigation.push).toHaveBeenCalledExactlyOnceWith("/acme/squads/squad-1");
  });

  it("preserves native modifier-link navigation without invoking the row fallback", () => {
    mocks.squads = [SQUAD];
    const navigation = adapter();
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    renderPage(navigation);
    fireEvent(screen.getByRole("link", { name: SQUAD.name }), new MouseEvent("auxclick", { button: 1, bubbles: true, cancelable: true }));
    expect(navigation.push).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
    open.mockRestore();
  });

  it("makes each actor's avatar and name one native link with a single accessible name", async () => {
    const user = userEvent.setup();
    mocks.squads = [SQUAD];
    const navigation = adapter();
    renderPage(navigation);

    for (const [name, href] of [["Taylor", "/acme/agents/lead-1"], ["Ada", "/acme/members/user-1"]]) {
      const link = screen.getByRole("link", { name });
      expect(link).toHaveAttribute("href", href);
      const avatar = link.querySelector('[role="img"]');
      expect(avatar).toHaveAttribute("data-profile-link", "false");
      expect(avatar?.closest('[aria-hidden="true"]')).not.toBeNull();
      link.focus();
      await user.keyboard("{Enter}");
      expect(navigation.push).toHaveBeenCalledExactlyOnceWith(href);
      vi.mocked(navigation.push).mockClear();
      fireEvent(link, new MouseEvent("auxclick", { button: 1, bubbles: true, cancelable: true }));
      expect(navigation.push).not.toHaveBeenCalled();
    }
  });

  it("names selected filter values and announces the matching result count", () => {
    mocks.squads = [SQUAD, { ...SQUAD, id: "squad-2", leader_id: "lead-2", name: "Release" }];
    mocks.viewState.filters = { leaders: [SQUAD.leader_id], creators: [SQUAD.creator_id] };
    renderPage();

    const summary = screen.getByRole("status");
    expect(summary).toHaveTextContent("Leader: Taylor");
    expect(summary).toHaveTextContent("Created by: Ada");
    expect(summary).toHaveTextContent("1 of 2 squads");
    expect(screen.getByRole("button", { name: "Filter" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Clear filters" })).toBeInTheDocument();
  });

  it("keeps selected actor names when the scope has no matches", () => {
    mocks.squads = [{ ...SQUAD, creator_id: "other-user" }];
    mocks.viewState.scope = "mine";
    mocks.viewState.filters = { leaders: [SQUAD.leader_id], creators: [] };
    renderPage();
    expect(screen.getByRole("status")).toHaveTextContent("Leader: Taylor");
    expect(screen.getByRole("status")).toHaveTextContent("0 of 0 squads");
  });

  it("localizes the visible filter summary and result count", () => {
    mocks.squads = [SQUAD];
    mocks.viewState.filters = { leaders: [SQUAD.leader_id], creators: [] };
    renderPage(adapter(), "zh-Hans");
    expect(screen.getByRole("status")).toHaveTextContent("队长：Taylor");
    expect(screen.getByRole("status")).toHaveTextContent("显示 1 / 1 个AI小队");
  });

  it("limits regular members' row actions to squads they created", () => {
    const otherSquad = { ...SQUAD, id: "squad-2", name: "Release delivery", creator_id: "user-2" };
    mocks.squads = [SQUAD, otherSquad];
    renderPage();

    expect(within(screen.getByRole("row", { name: new RegExp(SQUAD.name) })).getByRole("button", { name: "Squad actions" })).toBeInTheDocument();
    expect(within(screen.getByRole("row", { name: new RegExp(otherSquad.name) })).queryByRole("button", { name: "Squad actions" })).not.toBeInTheDocument();
  });

  it.each(["admin", "owner"] as const)("allows workspace %ss to manage squads created by another member", (role) => {
    mocks.members = [{ ...CURRENT_MEMBER, role }];
    mocks.squads = [{ ...SQUAD, creator_id: "user-2" }];
    renderPage();

    expect(screen.getByRole("button", { name: "Squad actions" })).toBeInTheDocument();
  });

  it.each(["pointer", "keyboard"] as const)("opens nested row actions and the archive confirmation by %s without navigating", async (input) => {
    const user = userEvent.setup();
    const navigation = adapter();
    mocks.squads = [SQUAD];
    renderPage(navigation);

    const actions = screen.getByRole("button", { name: "Squad actions" });
    if (input === "pointer") {
      await user.click(actions);
    } else {
      actions.focus();
      await user.keyboard("{ArrowDown}");
    }
    const archive = await screen.findByRole("menuitem", { name: "Archive" });
    expect(archive).toBeVisible();
    expect(navigation.push).not.toHaveBeenCalled();

    if (input === "pointer") {
      await user.click(archive);
    } else {
      archive.focus();
      await user.keyboard("{Enter}");
    }
    const dialog = screen.getByRole("dialog", { name: "Archive this squad?" });
    expect(dialog).toHaveTextContent(SQUAD.name);
    expect(within(dialog).getByRole("button", { name: "Archive" })).toBeVisible();
    expect(navigation.push).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog", { name: "Archive this squad?" })).not.toBeInTheDocument();
    expect(navigation.push).not.toHaveBeenCalled();
  });

  it("exposes scope selection and allows clearing filters using the keyboard", async () => {
    const user = userEvent.setup();
    mocks.squads = [SQUAD];
    mocks.viewState.filters = { leaders: [SQUAD.leader_id], creators: [] };
    renderPage();
    expect(screen.getByRole("button", { name: /^All/, pressed: true })).toHaveAttribute("aria-pressed", "true");
    const mine = screen.getByRole("button", { name: /^Created by me/ });
    expect(mine).toHaveAttribute("aria-pressed", "false");
    await user.click(mine);
    expect(mocks.viewState.setScope).toHaveBeenCalledWith("mine");
    const clear = screen.getByRole("button", { name: "Clear filters" });
    expect(clear.tagName).toBe("BUTTON");
    expect(clear.parentElement?.closest("button")).toBeNull();
    clear.focus();
    await user.keyboard("{Enter}");
    expect(mocks.viewState.clearFilters).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Display" })).toBeInTheDocument();
  });

  it("keeps empty-state creation available and never counts templates as saved squads", () => {
    renderPage();
    expect(screen.getByRole("heading", { name: "Let your agents work as a team." })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "New Squad" })).toHaveLength(1);
    expect(within(screen.getByRole("heading", { level: 1 }).parentElement!).queryByText("1")).not.toBeInTheDocument();
  });

  it("does not mistake a pending squad response for an empty workspace", () => {
    mocks.squadsPending = true;
    renderPage();
    expect(screen.queryByRole("heading", { name: "Let your agents work as a team." })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Read the docs" })).not.toBeInTheDocument();
  });

  it("keeps filtered-empty results separate from the welcome page", () => {
    mocks.squads = [SQUAD];
    mocks.viewState.filters = { leaders: ["other-leader"], creators: [] };
    renderPage();
    expect(screen.getByText("No squads match")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Clear filters" }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("heading", { name: "Let your agents work as a team." })).not.toBeInTheDocument();
  });

  it("localizes the welcome copy and controls", () => {
    renderPage(adapter(), "zh-Hans");
    expect(screen.getByRole("heading", { name: "让智能体组队， 像团队一样干活" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "新建AI小队" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "浏览模板" })).toHaveAttribute("href", "/acme/marketplace?type=squad-templates");
    expect(screen.getByRole("link", { name: "阅读文档" })).toHaveAttribute("href", "/acme/docs/squads");
    expect(screen.getByRole("button", { name: "下一个示例" })).toBeInTheDocument();
  });

  it("lets keyboard and pointer users explore the examples while hiding inactive slides", async () => {
    const user = userEvent.setup();
    renderPage();
    const carousel = screen.getByRole("region", { name: "How squads work" });
    const previous = within(carousel).getByRole("button", { name: "Previous example" });
    const next = within(carousel).getByRole("button", { name: "Next example" });
    const firstDot = within(carousel).getByRole("button", { name: "Show example 1: One entry point. The right next step." });
    const slides = within(carousel).getAllByRole("group", { hidden: true });

    expect(previous).toBeDisabled();
    expect(firstDot).toHaveAttribute("aria-pressed", "true");
    expect(slides).toHaveLength(3);
    expect(slides[0]).not.toHaveAttribute("inert");
    expect(slides[1]).toHaveAttribute("inert");
    expect(slides[2]).toHaveAttribute("inert");
    expect(within(carousel).getByRole("heading", { name: "One entry point. The right next step." })).toBeInTheDocument();
    expect(within(carousel).queryByRole("heading", { name: "A role for every member" })).not.toBeInTheDocument();

    next.focus();
    await user.keyboard("{Enter}");
    expect(within(carousel).getByRole("heading", { name: "A role for every member" })).toBeInTheDocument();
    expect(within(carousel).queryByRole("heading", { name: "One entry point. The right next step." })).not.toBeInTheDocument();
    expect(previous).toBeEnabled();
    expect(firstDot).toHaveAttribute("aria-pressed", "false");
    expect(slides[0]).toHaveAttribute("inert");
    expect(slides[1]).not.toHaveAttribute("inert");
    expect(slides[2]).toHaveAttribute("inert");

    await user.click(next);
    expect(within(carousel).getByRole("heading", { name: "Every result moves work forward" })).toBeInTheDocument();
    expect(next).toBeDisabled();
    expect(within(carousel).getByRole("status")).toHaveTextContent("Example 3 of 3: Every result moves work forward");

    await user.click(previous);
    expect(within(carousel).getByRole("heading", { name: "A role for every member" })).toBeInTheDocument();
    await user.click(firstDot);
    expect(within(carousel).getByRole("heading", { name: "One entry point. The right next step." })).toBeInTheDocument();
    expect(previous).toBeDisabled();
    expect(within(carousel).getAllByRole("group")).toHaveLength(1);
  });

  it("starts a newly selected workspace at the first example with its own creation and docs links", async () => {
    const user = userEvent.setup();
    const navigation = adapter();
    const { rerenderPage } = renderPage(navigation);
    await user.click(screen.getByRole("button", { name: /^Show example 3:/ }));
    expect(screen.getByRole("status")).toHaveTextContent("Example 3 of 3");
    rerenderPage();
    expect(screen.getByRole("status")).toHaveTextContent("Example 3 of 3");

    mocks.workspace = { id: "ws-2", slug: "beta" };
    navigation.pathname = "/beta/squads";
    rerenderPage();

    expect(screen.getByRole("status")).toHaveTextContent("Example 1 of 3");
    expect(screen.getByRole("button", { name: "Previous example" })).toBeDisabled();
    expect(screen.getByRole("link", { name: "New Squad" })).toHaveAttribute("href", "/beta/squads/new");
    expect(screen.getByRole("link", { name: "Read the docs" })).toHaveAttribute("href", "/beta/docs/squads");
  });

  it("replaces a previously successful empty response with retry feedback when refreshing fails", () => {
    const { rerenderPage } = renderPage();
    expect(screen.getByRole("heading", { name: "Let your agents work as a team." })).toBeInTheDocument();

    mocks.squadsError = true;
    rerenderPage();

    expect(screen.getByRole("alert")).toHaveTextContent("Could not load squads.");
    expect(screen.getByRole("button", { name: "Retry" })).toBeEnabled();
    expect(screen.getByRole("link", { name: "New Squad" })).toHaveAttribute("href", "/acme/squads/new");
    expect(screen.queryByRole("heading", { name: "Let your agents work as a team." })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Read the docs" })).not.toBeInTheDocument();
  });

  it("retains retry and template navigation when the saved squad query fails", async () => {
    const user = userEvent.setup();
    mocks.squadsError = true;
    renderPage();
    expect(screen.getByRole("alert")).toHaveTextContent("Could not load squads.");
    expect(screen.queryByRole("heading", { name: "Let your agents work as a team." })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(mocks.refetchSquads).toHaveBeenCalledOnce();
    expect(screen.queryByRole("tab", { name: "Templates" })).not.toBeInTheDocument();
  });
});
