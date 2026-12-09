import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SelectionOperation } from "@multica/core/selection-actions";
import { renderWithI18n } from "../test/i18n";
import { SelectionActionHost } from "./selection-action-host";

const mocks = vi.hoisted(() => ({
  workspace: { id: "workspace", slug: "space" }, viewer: "viewer", current: true,
  operation: null as SelectionOperation | null, operations: [] as SelectionOperation[], presentationRevision: 1,
  unresolvedOperations: [] as SelectionOperation[],
  access: { isPending: false, isError: false, data: true as boolean | undefined, isFetching: false, refetch: vi.fn() },
  hydrate: vi.fn(), activate: vi.fn(), discard: vi.fn(), clearTaskDraft: vi.fn(), clearChatDraft: vi.fn(), detachUnknown: vi.fn(), restoreUnknown: vi.fn(),
}));
vi.mock("@multica/core/chat/selection-draft", () => ({ discardSelectionChatDraft: mocks.clearChatDraft }));
vi.mock("@multica/core/issues/stores/selection-draft-store", () => ({ clearSelectionIssueDraft: mocks.clearTaskDraft }));
vi.mock("@multica/core/auth", () => ({
  useAuthStore: (select: (value: unknown) => unknown) => select({ user: { id: mocks.viewer }, status: "authenticated" }),
}));
vi.mock("@multica/core/paths", () => ({ useCurrentWorkspace: () => mocks.workspace }));
vi.mock("@multica/core/platform", () => ({ getCurrentSlug: () => "space", subscribeToCurrentSlug: () => () => {} }));
vi.mock("@multica/core/selection-actions", () => ({
  captureSelectionScope: () => ({ server: "server", viewerId: mocks.viewer, workspaceId: mocks.workspace.id, generation: 1 }),
  isSelectionScopeCurrent: () => mocks.current,
  selectionSourceAccessOptions: () => ({}),
  useSelectionActionStore: Object.assign((select: (value: unknown) => unknown) => select({
    operation: mocks.operation, operations: mocks.operations.length ? mocks.operations : mocks.operation ? [mocks.operation] : [], unresolvedOperations: mocks.unresolvedOperations, generation: 1, presentationRevision: mocks.presentationRevision, persistenceError: false,
  }), { getState: () => ({ operation: mocks.operation, operations: mocks.operations.length ? mocks.operations : mocks.operation ? [mocks.operation] : [], hydrate: mocks.hydrate, activate: mocks.activate, discard: mocks.discard, detachUnknown: mocks.detachUnknown, restoreUnknown: mocks.restoreUnknown }) }),
}));
vi.mock("@tanstack/react-query", () => ({ useQuery: () => mocks.access }));
vi.mock("../chat/selection-chat-actions", () => ({ SelectionChatActions: ({ operation, onClose }: { operation: SelectionOperation; onClose: () => void }) =>
  <div><p>{operation.excerpt.text}</p><button onClick={onClose}>Close chat action</button></div> }));
vi.mock("./selection-task-actions", () => ({ SelectionTaskActions: ({ operation, onClose, sourceBlocked, sourceFeedback }: {
  operation: SelectionOperation; onClose: () => void; sourceBlocked?: boolean; sourceFeedback?: import("react").ReactNode;
}) => <div><p>{operation.excerpt.text}</p>{sourceFeedback}<input aria-label="Retained instructions" />
  <button disabled={sourceBlocked}>Submit action</button><button onClick={onClose}>Close task action</button></div> }));
vi.mock("./selection-operation-recovery", () => ({ SelectionOperationRecovery: () => <div>Read-only result recovery</div> }));

beforeEach(() => {
  mocks.current = true; mocks.viewer = "viewer"; mocks.presentationRevision = 1;
  mocks.workspace = { id: "workspace", slug: "space" };
  mocks.hydrate.mockReset(); mocks.activate.mockReset(); mocks.discard.mockReset();
  mocks.clearTaskDraft.mockReset(); mocks.clearChatDraft.mockReset();
  mocks.detachUnknown.mockReset(); mocks.restoreUnknown.mockReset(); mocks.operations = []; mocks.unresolvedOperations = [];
  mocks.access = { isPending: false, isError: false, data: true, isFetching: false, refetch: vi.fn() };
  mocks.operation = {
    id: "operation", action: "create_issue", draftKey: "selection:operation", revision: 0,
    scope: { server: "server", viewerId: "viewer", workspaceId: "workspace", generation: 1 },
    excerpt: { version: 1, text: "private source snapshot", label: "Source", capturedAt: "2026-12-09", visibility: "private_chat",
      source: { kind: "chat_reply", sessionId: "chat", messageId: "reply" } },
    status: "draft", execution: "none", handoff: "pending",
  };
});

describe("selection workspace host", () => {
  it("closes without discarding and resumes the same operation", () => {
    renderWithI18n(<SelectionActionHost />);
    fireEvent.click(screen.getByRole("button", { name: "Close task action" }));
    expect(mocks.discard).not.toHaveBeenCalled();
    expect(screen.queryByText("private source snapshot")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Resume unfinished action" }));
    expect(screen.getByText("private source snapshot")).toBeInTheDocument();
  });
  it("a new presentation request reopens an existing retained operation", () => {
    const view = renderWithI18n(<SelectionActionHost />);
    fireEvent.click(screen.getByRole("button", { name: "Close task action" }));
    mocks.presentationRevision++;
    view.rerender(<SelectionActionHost />);
    expect(screen.getByText("private source snapshot")).toBeInTheDocument();
  });
  it("hides private content while checking or after an access failure", () => {
    mocks.access = { ...mocks.access, isPending: true, data: undefined };
    const view = renderWithI18n(<SelectionActionHost />);
    expect(screen.queryByText("private source snapshot")).not.toBeInTheDocument();
    mocks.access = { ...mocks.access, isPending: false, isError: true };
    view.rerender(<SelectionActionHost />);
    expect(screen.queryByText("private source snapshot")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Check again" }));
    expect(mocks.access.refetch).toHaveBeenCalledOnce();
  });
  it("keeps the exact editor node and input on a transient refetch failure while blocking submission", () => {
    const view = renderWithI18n(<SelectionActionHost />);
    const editor = screen.getByRole("textbox", { name: "Retained instructions" });
    fireEvent.change(editor, { target: { value: "Immediate unsaved input" } });
    mocks.access = { ...mocks.access, isError: true };
    view.rerender(<SelectionActionHost />);
    expect(screen.getByRole("textbox", { name: "Retained instructions" })).toBe(editor);
    expect(editor).toHaveValue("Immediate unsaved input");
    expect(screen.getByRole("button", { name: "Submit action" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Check again" }));
    expect(mocks.access.refetch).toHaveBeenCalledOnce();
    mocks.access = { ...mocks.access, isError: false };
    view.rerender(<SelectionActionHost />);
    expect(screen.getByRole("textbox", { name: "Retained instructions" })).toBe(editor);
    expect(screen.getByRole("button", { name: "Submit action" })).toBeEnabled();
    mocks.access = { ...mocks.access, data: false };
    view.rerender(<SelectionActionHost />);
    expect(screen.queryByRole("textbox", { name: "Retained instructions" })).not.toBeInTheDocument();
    expect(screen.queryByText("private source snapshot")).not.toBeInTheDocument();
  });
  it("allows read-only result recovery after source loss without revealing the snapshot", () => {
    mocks.operation = { ...mocks.operation!, status: "unknown", issueId: "original-target" };
    mocks.access = { ...mocks.access, data: false };
    renderWithI18n(<SelectionActionHost />);
    expect(screen.getByText("Read-only result recovery")).toBeInTheDocument();
    expect(screen.queryByText("private source snapshot")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Submit action" })).not.toBeInTheDocument();
  });
  it("never renders an operation in a different viewer or workspace", () => {
    mocks.viewer = "other";
    const view = renderWithI18n(<SelectionActionHost />);
    expect(screen.queryByText("private source snapshot")).not.toBeInTheDocument();
    mocks.viewer = "viewer"; mocks.workspace = { id: "other", slug: "space" };
    view.rerender(<SelectionActionHost />);
    expect(screen.queryByText("private source snapshot")).not.toBeInTheDocument();
  });
  it("retains uncertain write evidence instead of offering discard", () => {
    mocks.operation = { ...mocks.operation!, status: "unknown" };
    renderWithI18n(<SelectionActionHost />);
    fireEvent.click(screen.getByRole("button", { name: "Close task action" }));
    expect(screen.getByRole("button", { name: "Resume unfinished action" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Discard this action" })).not.toBeInTheDocument();
  });
  it("explicit discard cleans only the matching domain draft", () => {
    renderWithI18n(<SelectionActionHost />);
    fireEvent.click(screen.getByRole("button", { name: "Close task action" }));
    fireEvent.click(screen.getByRole("button", { name: "Discard this action" }));
    expect(mocks.clearTaskDraft).toHaveBeenCalledWith(mocks.operation!.scope, "operation");
    expect(mocks.clearChatDraft).not.toHaveBeenCalled();
    expect(mocks.discard).toHaveBeenCalledWith("operation", mocks.operation!.scope);
  });
  it("explicitly parks an unknown result without clearing its draft or submission evidence", () => {
    mocks.operation = { ...mocks.operation!, status: "unknown" };
    renderWithI18n(<SelectionActionHost />);
    fireEvent.click(screen.getByRole("button", { name: "Close task action" }));
    fireEvent.click(screen.getByRole("button", { name: "Keep record and continue" }));
    expect(mocks.detachUnknown).toHaveBeenCalledWith("operation", mocks.operation.scope);
    expect(mocks.discard).not.toHaveBeenCalled();
    expect(mocks.clearTaskDraft).not.toHaveBeenCalled();
  });
  it("offers explicit recovery without revealing the retained private snapshot", () => {
    const operation = { ...mocks.operation!, status: "unknown" as const };
    mocks.unresolvedOperations = [operation]; mocks.operation = null;
    const view = renderWithI18n(<SelectionActionHost />);
    expect(screen.queryByText("private source snapshot")).not.toBeInTheDocument();
    expect(mocks.restoreUnknown).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Review unconfirmed result (1)" }));
    expect(mocks.restoreUnknown).toHaveBeenCalledWith("operation", operation.scope);
    mocks.viewer = "other";
    view.rerender(<SelectionActionHost />);
    expect(screen.queryByRole("button", { name: "Review unconfirmed result (1)" })).not.toBeInTheDocument();
  });
  it("auto-clears a saved operation when closed instead of leaving a recovery bar", () => {
    mocks.operation = { ...mocks.operation!, status: "saved" };
    renderWithI18n(<SelectionActionHost />);
    fireEvent.click(screen.getByRole("button", { name: "Close task action" }));
    expect(mocks.clearTaskDraft).toHaveBeenCalledWith(mocks.operation!.scope, "operation");
    expect(mocks.discard).toHaveBeenCalledWith("operation", mocks.operation!.scope);
  });
  it("lists multiple unfinished operations in the recovery bar without revealing private snapshots", () => {
    const first = { ...mocks.operation!, id: "first", action: "create_issue" as const };
    const second = { ...mocks.operation!, id: "second", action: "quote" as const };
    mocks.operation = null;
    mocks.operations = [first, second];
    renderWithI18n(<SelectionActionHost />);
    expect(screen.getByText("Unfinished actions (2)")).toBeInTheDocument();
    expect(screen.queryByText("private source snapshot")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Quote in chat #2" }));
    expect(mocks.activate).toHaveBeenCalledWith("second", expect.objectContaining({ workspaceId: "workspace" }));
  });
});
