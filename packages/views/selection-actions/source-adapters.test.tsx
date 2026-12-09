import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatMessage, TimelineEntry } from "@multica/core/types";
import { renderWithI18n } from "../test/i18n";
import { ChatReplySelectionSource, CommentSelectionSource } from "./source-adapters";

const mocks = vi.hoisted(() => ({
  scope: { server: "server", viewerId: "viewer", workspaceId: "workspace", generation: 1 },
  begin: vi.fn(),
}));
vi.mock("@multica/core/paths", async (original) => ({
  ...await original<typeof import("@multica/core/paths")>(),
  useCurrentWorkspace: () => ({ id: "workspace", slug: "team" }),
}));
vi.mock("@multica/core/selection-actions", () => ({
  captureSelectionScope: () => mocks.scope,
  isSelectionScopeCurrent: () => true,
  useSelectionActionStore: Object.assign(
    (selector: (state: { scope: typeof mocks.scope }) => unknown) => selector({ scope: mocks.scope }),
    { getState: () => ({ hydrate: async () => true, begin: mocks.begin }) },
  ),
}));
const comment: TimelineEntry = { type: "comment", id: "comment", actor_type: "user", actor_id: "user", created_at: "2026-12-09" };
const reply: ChatMessage = { id: "message", role: "assistant", chat_session_id: "session", task_id: null, content: "reply", created_at: "2026-12-09" };
function select(element: HTMLElement) {
  const range = document.createRange(); range.selectNodeContents(element);
  const selection = document.getSelection()!; selection.removeAllRanges(); selection.addRange(range);
  fireEvent.pointerUp(element);
}
beforeEach(() => {
  mocks.begin.mockReset().mockReturnValue({ id: "operation" });
  Object.defineProperty(Range.prototype, "getBoundingClientRect", { configurable: true, value: () => new DOMRect(20, 20, 80, 20) });
});

describe("selection source adapters", () => {
  it("enables only ordinary comments and preserves their content DOM when eligibility changes", () => {
    const view = renderWithI18n(<CommentSelectionSource issueId="issue" entry={comment}><p>comment text</p></CommentSelectionSource>);
    const content = screen.getByText("comment text"); select(content); expect(screen.getByRole("toolbar")).toBeInTheDocument();
    view.rerender(<CommentSelectionSource issueId="issue" entry={{ ...comment, comment_type: "system" }}><p>comment text</p></CommentSelectionSource>);
    select(content); expect(screen.queryByRole("toolbar")).not.toBeInTheDocument(); expect(screen.getByText("comment text")).toBe(content);
    view.rerender(<CommentSelectionSource issueId="issue" entry={{ ...comment, type: "activity" }}><p>comment text</p></CommentSelectionSource>);
    select(content); expect(screen.queryByRole("toolbar")).not.toBeInTheDocument();
  });
  it("keeps streamed content mounted and only registers a completed assistant reply", () => {
    const view = renderWithI18n(<ChatReplySelectionSource><p>reply text</p></ChatReplySelectionSource>);
    const content = screen.getByText("reply text"); select(content); expect(screen.queryByRole("toolbar")).not.toBeInTheDocument();
    view.rerender(<ChatReplySelectionSource message={reply}><p>reply text</p></ChatReplySelectionSource>);
    expect(screen.getByText("reply text")).toBe(content); select(content); expect(screen.getByRole("toolbar")).toBeInTheDocument();
    view.rerender(<ChatReplySelectionSource message={{ ...reply, role: "user" }}><p>reply text</p></ChatReplySelectionSource>);
    select(content); expect(screen.queryByRole("toolbar")).not.toBeInTheDocument();
    view.rerender(<ChatReplySelectionSource message={{ ...reply, message_kind: "no_response" }}><p>reply text</p></ChatReplySelectionSource>);
    select(content); expect(screen.queryByRole("toolbar")).not.toBeInTheDocument();
  });
  it("hands off a private reply snapshot with its existing session locator", async () => {
    renderWithI18n(<ChatReplySelectionSource message={reply}><p>reply text</p></ChatReplySelectionSource>);
    select(screen.getByText("reply text"));
    fireEvent.click(screen.getByRole("button", { name: "Create issue" }));
    await waitFor(() => expect(mocks.begin).toHaveBeenCalledWith("create_issue", expect.objectContaining({
      text: "reply text", visibility: "private_chat", locatorPath: "/team/chat?session=session",
      source: { kind: "chat_reply", sessionId: "session", messageId: "message" },
    }), mocks.scope));
  });
});
