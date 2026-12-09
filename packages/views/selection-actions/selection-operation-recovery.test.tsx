import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SelectionOperation } from "@multica/core/selection-actions";
import { renderWithI18n } from "../test/i18n";
import { SelectionOperationRecovery } from "./selection-operation-recovery";

const mocks = vi.hoisted(() => ({
  issue: vi.fn(), chat: vi.fn(), receipt: vi.fn(), source: vi.fn(), post: vi.fn(), finish: vi.fn(),
  push: vi.fn(), close: vi.fn(), current: true, operation: null as SelectionOperation | null,
}));
vi.mock("@multica/core/selection-actions", () => ({
  isSelectionScopeCurrent: () => mocks.current,
  sameSelectionScope: (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b),
  selectionSourceAccessOptions: mocks.source,
  useSelectionActionStore: { getState: () => ({ operation: mocks.operation, finishSubmission: mocks.finish }) },
}));
vi.mock("@multica/core/issues/queries", () => ({
  selectionIssueTargetOptions: (_scope: unknown, id: string) => ({ queryKey: ["issue", id], queryFn: mocks.issue, enabled: !!id, retry: false, staleTime: 0 }),
  selectionReceiptOptions: (_scope: unknown, id: string, key?: string) => ({ queryKey: ["receipt", id, key], queryFn: mocks.receipt, enabled: false, retry: false }),
  selectionReceiptExecution: () => "queued",
}));
vi.mock("@multica/core/chat/selection-queries", () => ({
  selectionChatSessionOptions: (_scope: unknown, id: string) => ({ queryKey: ["chat", id], queryFn: mocks.chat, retry: false, staleTime: 0 }),
}));
vi.mock("@multica/core/chat/queries", () => ({ chatKeys: { sessions: (id: string) => ["sessions", id] } }));
vi.mock("@multica/core/issues/mutations", () => ({ useCreateIssue: mocks.post, useCreateComment: mocks.post }));
vi.mock("@multica/core/paths", () => ({ useWorkspacePaths: () => ({ issueDetail: (id: string) => `/space/issues/${id}`, chat: () => "/space/chat" }) }));
vi.mock("../navigation", () => ({ useNavigation: () => ({ push: mocks.push }) }));

const scope = { server: "server", viewerId: "viewer", workspaceId: "workspace", generation: 1 };
function operation(patch: Partial<SelectionOperation> = {}): SelectionOperation {
  return { id: "operation", action: "create_issue", scope, draftKey: "private-draft", revision: 1, status: "unknown", execution: "none", handoff: "pending",
    excerpt: { version: 1, text: "SOURCE SECRET", label: "PRIVATE SOURCE LABEL", capturedAt: "now", visibility: "private_chat", source: { kind: "chat_reply", sessionId: "source-chat", messageId: "source-message" } },
    ...patch };
}
function setup(value: SelectionOperation) {
  mocks.operation = value;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return renderWithI18n(<QueryClientProvider client={client}><SelectionOperationRecovery operation={value} onClose={mocks.close} /></QueryClientProvider>);
}
beforeEach(() => {
  vi.clearAllMocks(); mocks.current = true;
  mocks.issue.mockResolvedValue({ id: "issue", workspace_id: "workspace", collaboration: null });
  mocks.chat.mockResolvedValue({ id: "session", workspace_id: "workspace", creator_id: "viewer", status: "active" });
  mocks.receipt.mockResolvedValue({ key: "key", comment_id: "comment", state: "recorded", targets: [] });
});

describe("selection recovery after source access loss", () => {
  it("shows a known created target without loading source material or draft editors", async () => {
    setup(operation({ status: "saved", issueId: "issue" }));
    expect(screen.getByText("Issue created")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "View issue" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "View issue" }));
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/space/issues/issue"));
    expect(screen.queryByText("SOURCE SECRET")).not.toBeInTheDocument();
    expect(screen.queryByText("PRIVATE SOURCE LABEL")).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(mocks.source).not.toHaveBeenCalled(); expect(mocks.post).not.toHaveBeenCalled(); expect(mocks.receipt).not.toHaveBeenCalled();
  });
  it("retains an unknown creation with no ID without issuing any lookup or write", () => {
    setup(operation());
    expect(screen.getByText(/Result unconfirmed/)).toBeInTheDocument();
    expect(mocks.issue).not.toHaveBeenCalled(); expect(mocks.chat).not.toHaveBeenCalled(); expect(mocks.receipt).not.toHaveBeenCalled();
    expect(mocks.post).not.toHaveBeenCalled(); expect(mocks.finish).not.toHaveBeenCalled();
  });
  it.each(["none", "unconfirmed"] as const)("reads the original append receipt only on click, preserving %s execution semantics", async execution => {
    const value = operation({ action: "append_issue", targetId: "issue", requestKey: "key", execution });
    setup(value);
    await waitFor(() => expect(screen.getByRole("button", { name: "Check result" })).toBeEnabled());
    expect(mocks.receipt).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Check result" }));
    await waitFor(() => expect(mocks.finish).toHaveBeenCalledWith("operation", scope, { status: "saved", issueId: "issue", commentId: "comment", execution: execution === "none" ? "none" : "queued" }));
    expect(mocks.receipt).toHaveBeenCalledOnce(); expect(mocks.post).not.toHaveBeenCalled(); expect(mocks.source).not.toHaveBeenCalled();
  });
  it("does not recover or navigate when the original target is denied", async () => {
    mocks.issue.mockRejectedValue(new Error("Forbidden"));
    setup(operation({ action: "append_issue", targetId: "issue", requestKey: "key" }));
    await screen.findByText("Target access could not be confirmed");
    expect(screen.getByRole("button", { name: "View issue" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Check result" })).toBeDisabled();
    expect(mocks.receipt).not.toHaveBeenCalled(); expect(mocks.push).not.toHaveBeenCalled(); expect(mocks.finish).not.toHaveBeenCalled();
  });
  it("rechecks target authority before reading a previously enabled receipt", async () => {
    setup(operation({ action: "append_issue", targetId: "issue", requestKey: "key" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Check result" })).toBeEnabled());
    mocks.issue.mockRejectedValue(new Error("Access removed"));
    fireEvent.click(screen.getByRole("button", { name: "Check result" }));
    await waitFor(() => expect(mocks.issue).toHaveBeenCalledTimes(2));
    await screen.findByText("Target access could not be confirmed");
    expect(mocks.receipt).not.toHaveBeenCalled(); expect(mocks.finish).not.toHaveBeenCalled();
  });
  it("ignores a late receipt when another operation owns the current slot", async () => {
    let finishReceipt!: (value: unknown) => void;
    mocks.receipt.mockImplementation(() => new Promise(resolve => { finishReceipt = resolve; }));
    setup(operation({ action: "append_issue", targetId: "issue", requestKey: "key" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Check result" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Check result" }));
    await waitFor(() => expect(mocks.receipt).toHaveBeenCalledOnce());
    mocks.operation = operation({ id: "next" });
    await act(async () => finishReceipt({ key: "key", comment_id: "comment", state: "recorded", targets: [] }));
    expect(mocks.finish).not.toHaveBeenCalled();
  });
  it("opens an already created private session without preparing or merging drafts", async () => {
    setup(operation({ action: "ask", status: "draft", sessionId: "session" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Open conversation" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Open conversation" }));
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/space/chat?session=session"));
    expect(mocks.post).not.toHaveBeenCalled(); expect(mocks.source).not.toHaveBeenCalled(); expect(mocks.finish).not.toHaveBeenCalled();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });
  it("disables a known private session that is no longer accessible", async () => {
    mocks.chat.mockResolvedValue(null);
    setup(operation({ action: "ask", sessionId: "session" }));
    await screen.findByText("Target access could not be confirmed");
    expect(screen.getByRole("button", { name: "Open conversation" })).toBeDisabled();
    expect(mocks.push).not.toHaveBeenCalled(); expect(mocks.finish).not.toHaveBeenCalled();
  });
  it("does not navigate after an identity change during the final session read", async () => {
    setup(operation({ action: "ask", sessionId: "session" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Open conversation" })).toBeEnabled());
    mocks.chat.mockImplementation(async () => { mocks.current = false; return { id: "session", workspace_id: "workspace" }; });
    fireEvent.click(screen.getByRole("button", { name: "Open conversation" }));
    await waitFor(() => expect(mocks.chat).toHaveBeenCalledTimes(2));
    expect(mocks.push).not.toHaveBeenCalled(); expect(mocks.close).not.toHaveBeenCalled();
  });
  it("allows an unknown session creation to be checked from the conversation list", () => {
    setup(operation({ action: "ask" }));
    fireEvent.click(screen.getByRole("button", { name: "Check result" }));
    expect(mocks.push).toHaveBeenCalledWith("/space/chat"); expect(mocks.close).toHaveBeenCalledOnce();
    expect(mocks.chat).not.toHaveBeenCalled(); expect(mocks.post).not.toHaveBeenCalled();
  });
  it("shows a saved quote without reading or revealing its source", () => {
    setup(operation({ action: "quote", status: "saved", targetId: "session" }));
    expect(screen.getByText("Inserted into conversation input.")).toBeInTheDocument();
    expect(mocks.issue).not.toHaveBeenCalled(); expect(mocks.chat).not.toHaveBeenCalled(); expect(mocks.source).not.toHaveBeenCalled();
    expect(screen.queryByText("SOURCE SECRET")).not.toBeInTheDocument();
  });
});
