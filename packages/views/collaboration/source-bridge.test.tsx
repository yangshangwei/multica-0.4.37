import { useImperativeHandle, useState, type ComponentProps, type ReactElement, type Ref } from "react";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import { ApiError } from "@multica/core/api";
import { toast } from "sonner";
import { collaborationIssueFixture } from "@multica/core/collaboration/test-fixtures";
import { renderWithI18n } from "../test/i18n";
import { SourceCollaborationActionDialog, SourceCollaborationCreation, SourceCollaborationDetail } from "./source-bridge";

const state = vi.hoisted(() => ({ transfer: true, writeContext: true, holdDismiss: false, dismissRequested: vi.fn(), error: null as Error | null, refetch: vi.fn() }));
vi.mock("@multica/core/collaboration", async (original) => ({
  ...await original<typeof import("@multica/core/collaboration")>(),
  useCollaborationScope: () => ({ server: "https://server.example", apiScope: "account", userId: "viewer" }),
  useCollaborationIssue: () => ({ isPending: false, error: state.error, refetch: state.refetch, data: { ...collaborationIssueFixture,
    write_context: state.writeContext ? { actor_user_id: "viewer", authority_epoch: "1" } : null,
    capabilities: { ...collaborationIssueFixture.capabilities, transfer: state.transfer } } }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));
vi.mock("@multica/core/realtime", () => ({ useCollaborationRealtime: vi.fn() }));
vi.mock("./creation-form", () => ({ CollaborationCreationEntry: ({ sourceWorkspaceId, renderTrigger }: {
  sourceWorkspaceId?: string; renderTrigger?: (label: string) => ReactElement;
}) => renderTrigger?.(`New collaboration in ${sourceWorkspaceId}`) ?? <button>New collaboration in {sourceWorkspaceId}</button> }));
vi.mock("./collaboration-detail", () => ({ CollaborationDetail: ({ destination }: { destination: { issueId: string; commentId?: string; runId?: string } }) => <p data-testid="shared-detail" data-run-id={destination.runId}>{destination.issueId}:{destination.commentId}</p> }));
vi.mock("./workflow", () => ({ CollaborationWorkflow: ({ initialAction, initialStatus, embedded, onBusyChange, onApplied, onDismiss, dismissRef }: { initialAction?: string; initialStatus?: string; embedded?: boolean; onApplied?: () => void; onDismiss?: () => void; onBusyChange?: (busy: boolean) => void; dismissRef?: Ref<() => void> }) => {
  const [draft, setDraft] = useState("");
  useImperativeHandle(dismissRef, () => () => { state.dismissRequested(); if (!state.holdDismiss) onDismiss?.(); });
  return <form aria-label="shared workflow" data-embedded={embedded}>{initialAction}:{initialStatus}<input aria-label="Workflow draft" value={draft} onChange={(event) => setDraft(event.target.value)} /><button type="button" onClick={() => onBusyChange?.(true)}>Begin request</button><button type="button" onClick={() => onBusyChange?.(false)}>Finish request</button><button type="button" onClick={() => { onApplied?.(); onDismiss?.(); }}>Apply action</button></form>;
} }));
vi.mock("../navigation", () => ({ AppLink: (props: ComponentProps<"a">) => <a {...props} /> }));

describe("source collaboration bridge", () => {
  beforeEach(() => { state.holdDismiss = false; state.dismissRequested.mockClear(); state.transfer = true; state.writeContext = true; state.error = null; state.refetch.mockClear(); vi.mocked(toast.success).mockClear(); });
  afterEach(cleanup);
  it("reuses creation with the explicit source workspace", () => {
    renderWithI18n(<SourceCollaborationCreation workspaceId="source-workspace" />);
    expect(screen.getByRole("button", { name: "New collaboration in source-workspace" })).toBeInTheDocument();
  });
  it("passes a custom creation trigger through with the source workspace", () => {
    renderWithI18n(<SourceCollaborationCreation workspaceId="source-workspace"
      renderTrigger={(label) => <button title="Source collaboration">{label}</button>} />);
    expect(screen.getByRole("button", { name: "New collaboration in source-workspace" })).toHaveAttribute("title", "Source collaboration");
  });
  it("keeps the same UUID and comment anchor in shared source detail", () => {
    const commentId = "00000000-0000-4000-8000-000000000002";
    renderWithI18n(<SourceCollaborationDetail issueId={collaborationIssueFixture.id} commentId={commentId} />);
    expect(screen.getByTestId("shared-detail")).toHaveTextContent(`${collaborationIssueFixture.id}:${commentId}`);
    expect(screen.getByRole("link", { name: "Open in collaboration" })).toHaveAttribute("href", `/account?view=participating&issue=${collaborationIssueFixture.id}#comment-${commentId}`);
  });
  it("passes a selected run through shared detail and its account link", () => {
    const runId = "00000000-0000-4000-8000-000000000010";
    renderWithI18n(<SourceCollaborationDetail issueId={collaborationIssueFixture.id} runId={runId} />);
    expect(screen.getByTestId("shared-detail")).toHaveAttribute("data-run-id", runId);
    expect(screen.getByRole("link", { name: "Open in collaboration" })).toHaveAttribute("href", `/account?view=participating&issue=${collaborationIssueFixture.id}#run-${runId}`);
  });
  it("opens a scoped workflow after capability revalidation and closes accessibly", () => {
    const close = vi.fn();
    renderWithI18n(<SourceCollaborationActionDialog action={{ issueId: collaborationIssueFixture.id, action: "transfer" }} close={close} />);
    expect(screen.getByRole("form", { name: "shared workflow" })).toHaveTextContent("transfer");
    expect(screen.getByRole("form", { name: "shared workflow" })).toHaveAttribute("data-embedded", "true");
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(close).toHaveBeenCalledOnce();
    expect(toast.success).not.toHaveBeenCalled();
  });
  it("maximizes and restores the source workflow without discarding input or dismissing it", async () => {
    const close = vi.fn(); const user = userEvent.setup();
    renderWithI18n(<SourceCollaborationActionDialog action={{ issueId: collaborationIssueFixture.id, action: "transfer" }} close={close} />);
    const dialog = screen.getByRole("dialog");
    const editor = screen.getByRole("textbox", { name: "Workflow draft" });
    await user.type(editor, "Draft for the next handler");
    await user.click(within(dialog).getByRole("button", { name: "Maximize" }));
    expect(screen.getByRole("textbox", { name: "Workflow draft" })).toBe(editor);
    await user.click(within(dialog).getByRole("button", { name: "Restore" }));
    expect(screen.getByRole("dialog")).toBe(dialog);
    expect(editor).toHaveValue("Draft for the next handler");
    expect(close).not.toHaveBeenCalled();
    expect(state.dismissRequested).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });
  it.each(["X", "Escape", "backdrop"])("delegates outer %s dismissal to the embedded workflow", async method => {
    state.holdDismiss = true;
    const close = vi.fn(); const user = userEvent.setup();
    renderWithI18n(<SourceCollaborationActionDialog action={{ issueId: collaborationIssueFixture.id, action: "transfer" }} close={close} />);
    if (method === "Escape") await user.keyboard("{Escape}");
    else if (method === "X") await user.click(screen.getByRole("button", { name: "Close" }));
    else await user.click(document.querySelector<HTMLElement>("[data-slot=dialog-overlay]")!);
    expect(state.dismissRequested).toHaveBeenCalledOnce();
    expect(close).not.toHaveBeenCalled();
  });
  it("shows durable success feedback when the embedded action is applied", () => {
    const close = vi.fn();
    renderWithI18n(<SourceCollaborationActionDialog action={{ issueId: collaborationIssueFixture.id, action: "edit" }} close={close} />);
    fireEvent.click(screen.getByRole("button", { name: "Apply action" }));
    expect(toast.success).toHaveBeenCalledExactlyOnceWith("Action confirmed.");
    expect(close).toHaveBeenCalledOnce();
  });
  it("keeps the outer source dialog open during an embedded request", async () => {
    const close = vi.fn();
    const user = userEvent.setup();
    renderWithI18n(<SourceCollaborationActionDialog action={{ issueId: collaborationIssueFixture.id, action: "edit" }} close={close} />);
    await user.click(screen.getByRole("button", { name: "Begin request" }));
    expect(screen.queryByRole("button", { name: "Close" })).not.toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(close).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Finish request" }));
    await user.keyboard("{Escape}");
    expect(close).toHaveBeenCalledOnce();
  });
  it("does not expose ordinary assignment when the cached actor is no longer the handler", () => {
    state.transfer = false;
    renderWithI18n(<SourceCollaborationActionDialog action={{ issueId: collaborationIssueFixture.id, action: "transfer" }} close={() => {}} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Only the current handler or creator");
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
  });
  it("does not show write controls without the current write context", () => {
    state.writeContext = false;
    renderWithI18n(<SourceCollaborationActionDialog action={{ issueId: collaborationIssueFixture.id, action: "change_status", status: "in_review" }} close={() => {}} />);
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
  });
  it("preserves a dirty workflow through background failure but removes it on authoritative denial", () => {
    const view = () => <SourceCollaborationActionDialog action={{ issueId: collaborationIssueFixture.id, action: "edit" }} close={() => {}} />;
    const mounted = renderWithI18n(view());
    fireEvent.change(screen.getByRole("textbox", { name: "Workflow draft" }), { target: { value: "Keep my unsent changes" } });
    state.error = new ApiError("Temporarily unavailable", 500, "Internal Server Error");
    mounted.rerender(view());
    expect(screen.getByRole("textbox", { name: "Workflow draft" })).toHaveValue("Keep my unsent changes");
    fireEvent.click(within(screen.getByRole("alert")).getByRole("button"));
    expect(state.refetch).toHaveBeenCalledOnce();
    state.error = new ApiError("Access denied", 403, "Forbidden");
    mounted.rerender(view());
    expect(screen.queryByRole("textbox", { name: "Workflow draft" })).not.toBeInTheDocument();
  });
});
