import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { collaborationKeys, type CollaborationScope } from "@multica/core/collaboration";
import { useScopeHistoryStore } from "@multica/core/navigation";
import { useWorkspaceScope } from "@multica/core/paths";
import type { Workspace } from "@multica/core/types";
import { workspaceListOptions } from "@multica/core/workspace/queries";
import { renderWithI18n } from "../test/i18n";
import type { SelectionWorkspaceSwitcher } from "../selection-actions/selection-action-host";
import { CollaborationSelectionHost } from "./collaboration-selection-host";

const hostSpy = vi.hoisted(() => ({
  switcher: undefined as SelectionWorkspaceSwitcher | undefined,
}));

vi.mock("../chat/floating-chat", () => ({
  FloatingChat: () => <div data-testid="floating-chat" />,
}));

vi.mock("../selection-actions/selection-action-host", () => ({
  SelectionActionHost: ({ workspaceSwitcher }: { workspaceSwitcher?: SelectionWorkspaceSwitcher }) => {
    hostSpy.switcher = workspaceSwitcher;
    return (
      <div data-testid="selection-action-host" data-workspace-id={workspaceSwitcher?.currentWorkspaceId ?? ""}>
        {workspaceSwitcher?.workspaces.map((item) => (
          <button key={item.id} type="button" onClick={() => workspaceSwitcher.onSelectWorkspace(item.id)}>
            Switch to {item.name}
          </button>
        ))}
      </div>
    );
  },
}));

function ScopeProbe() {
  const scope = useWorkspaceScope();
  return <div data-testid="scope-probe">{scope ? `${scope.id}:${scope.slug}` : "none"}</div>;
}

const wsA: Workspace = { id: "ws-a", name: "Workspace A", slug: "ws-a", description: null, context: null, settings: {}, repos: [], issue_prefix: "WSA", avatar_url: null, created_at: "2026-01-01", updated_at: "2026-01-01" };
const wsB: Workspace = { id: "ws-b", name: "Workspace B", slug: "ws-b", description: null, context: null, settings: {}, repos: [], issue_prefix: "WSB", avatar_url: null, created_at: "2026-01-01", updated_at: "2026-01-01" };
const wsC: Workspace = { id: "ws-c", name: "Workspace C", slug: "ws-c", description: null, context: null, settings: {}, repos: [], issue_prefix: "WSC", avatar_url: null, created_at: "2026-01-01", updated_at: "2026-01-01" };

const collabScope: CollaborationScope = {
  server: "https://collab.example",
  apiScope: "session-1",
  userId: "00000000-0000-4000-8000-000000000010",
};
const issueId = "00000000-0000-4000-8000-000000000001";

beforeEach(() => {
  hostSpy.switcher = undefined;
  useScopeHistoryStore.setState({ workspacePath: null });
});

describe("CollaborationSelectionHost", () => {
  it("renders children without mounting SelectionActionHost when no workspaces are cached", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const client = new QueryClient();

    renderWithI18n(
      <QueryClientProvider client={client}>
        <CollaborationSelectionHost scope={collabScope} issueId={issueId}>
          <ScopeProbe />
        </CollaborationSelectionHost>
      </QueryClientProvider>,
    );

    expect(screen.getByTestId("scope-probe")).toHaveTextContent("none");
    expect(screen.queryByTestId("selection-action-host")).not.toBeInTheDocument();
    expect(screen.queryByTestId("floating-chat")).not.toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("prioritizes personal work workspace, then source workspace, then remembered workspace, and allows manual switching", () => {
    const client = new QueryClient();
    client.setQueryData(workspaceListOptions().queryKey, [wsA, wsB, wsC]);
    useScopeHistoryStore.setState({ workspacePath: "/ws-b/issues" });

    const view = renderWithI18n(
      <QueryClientProvider client={client}>
        <CollaborationSelectionHost scope={collabScope} issueId={issueId}>
          <ScopeProbe />
        </CollaborationSelectionHost>
      </QueryClientProvider>,
    );
    // Falls back to remembered workspace when neither personal work nor source workspace is cached
    expect(screen.getByTestId("scope-probe")).toHaveTextContent("ws-b:ws-b");

    // Source workspace takes precedence over remembered workspace
    client.setQueryData(collaborationKeys.issue(collabScope, issueId), {
      id: issueId,
      source_workspace: { id: "ws-c", name: "Workspace C", identifier: "WSC" },
    });
    view.rerender(
      <QueryClientProvider client={client}>
        <CollaborationSelectionHost scope={collabScope} issueId={issueId}>
          <ScopeProbe />
        </CollaborationSelectionHost>
      </QueryClientProvider>,
    );
    expect(screen.getByTestId("scope-probe")).toHaveTextContent("ws-c:ws-c");

    // Personal work workspace takes highest precedence
    client.setQueryData([...collaborationKeys.issue(collabScope, issueId), "personal-work"], {
      state: "available",
      work_issue: { id: "work-1", identifier: "WSA-1", workspace_id: "ws-a", workspace_slug: "ws-a", project_id: null },
    });
    view.rerender(
      <QueryClientProvider client={client}>
        <CollaborationSelectionHost scope={collabScope} issueId={issueId}>
          <ScopeProbe />
        </CollaborationSelectionHost>
      </QueryClientProvider>,
    );
    expect(screen.getByTestId("scope-probe")).toHaveTextContent("ws-a:ws-a");

    // Manual selection overrides default
    fireEvent.click(screen.getByRole("button", { name: "Switch to Workspace B" }));
    expect(screen.getByTestId("scope-probe")).toHaveTextContent("ws-b:ws-b");
    expect(screen.getByTestId("selection-action-host")).toHaveAttribute("data-workspace-id", "ws-b");
    expect(screen.getByTestId("floating-chat")).toBeInTheDocument();
  });
});
