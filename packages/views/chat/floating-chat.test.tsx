import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PopupVisibilityProvider } from "@multica/ui/components/ui/popup-visibility";

const mocks = vi.hoisted(() => ({
  enabled: true,
  pathname: "/account/inbox",
  explicitScope: { id: "ws-1", slug: "space" } as { id: string; slug: string } | null,
  bindSlug: vi.fn(),
  unbindSlug: vi.fn(),
}));

vi.mock("@multica/core/chat", () => ({
  bindChatHostWorkspaceSlug: (slug: string) => {
    mocks.bindSlug(slug);
    return mocks.unbindSlug;
  },
  useChatStore: (select: (state: { floatingChatEnabled: boolean }) => unknown) =>
    select({ floatingChatEnabled: mocks.enabled }),
}));
vi.mock("@multica/core/paths", () => ({
  useWorkspacePaths: () => ({ chat: () => "/space/chat" }),
  useWorkspaceScope: () => mocks.explicitScope,
}));
vi.mock("../navigation", () => ({
  useNavigation: () => ({ pathname: mocks.pathname }),
}));
vi.mock("./components/chat-window", () => ({
  ChatWindow: () => <div data-testid="chat-window" />,
}));
vi.mock("./components/chat-fab", () => ({
  ChatFab: () => <div data-testid="chat-fab" />,
}));

import { FloatingChat } from "./floating-chat";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.enabled = true;
  mocks.pathname = "/account/inbox";
  mocks.explicitScope = { id: "ws-1", slug: "space" };
});

describe("FloatingChat", () => {
  it("binds and unbinds the explicit panel workspace slug and hides when inactive", () => {
    const view = render(
      <PopupVisibilityProvider visible>
        <FloatingChat />
      </PopupVisibilityProvider>,
    );

    expect(mocks.bindSlug).toHaveBeenCalledWith("space");
    expect(screen.getByTestId("chat-window")).toBeInTheDocument();
    expect(screen.getByTestId("chat-fab")).toBeInTheDocument();

    view.rerender(
      <PopupVisibilityProvider visible={false}>
        <FloatingChat />
      </PopupVisibilityProvider>,
    );

    expect(mocks.unbindSlug).toHaveBeenCalledOnce();
    expect(screen.queryByTestId("chat-window")).not.toBeInTheDocument();
    expect(screen.queryByTestId("chat-fab")).not.toBeInTheDocument();
  });
});
