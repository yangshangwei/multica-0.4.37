import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { isValidElement, useLayoutEffect, type ComponentProps } from "react";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { toast } from "sonner";
import { ApiError } from "@multica/core/api";
import type { AccountInboxDestination } from "@multica/core/paths";
import type { InboxItem } from "@multica/core/types";
import { useInboxFilterStore } from "@multica/core/inbox/filter-store";
import { InboxPage } from "./inbox-page";
import type { InboxSnoozePicker } from "./inbox-snooze-picker";

const pickerCommit = vi.hoisted(() => ({
  onRefresh: null as ((props: ComponentProps<typeof InboxSnoozePicker>) => void) | null,
}));

vi.mock("./inbox-snooze-picker", async (importOriginal) => {
  const original = await importOriginal<typeof import("./inbox-snooze-picker")>();
  return {
    ...original,
    InboxSnoozePicker: (props: ComponentProps<typeof InboxSnoozePicker>) => {
      // Exercise a retry as soon as the refreshed picker commits, before the
      // page's passive effects run. Keep the real input and conflict UI.
      useLayoutEffect(() => {
        if (props.target && "item" in props.target && props.target.item.snooze_revision === 2) pickerCommit.onRefresh?.(props);
      }, [props]);
      return <original.InboxSnoozePicker {...props} />;
    },
  };
});

// The shared guide suite owns reading/focus; this suite verifies inbox context
// wiring without replacing its deliberately minimal translation/mock harness.
vi.mock("../../help/page-guide-entry", () => ({
  usePageGuideController: () => ({}),
  PageGuideHost: () => null,
  PageGuideEntry: ({ context }: { context: { id: string; variant?: string } }) =>
    <button type="button" aria-label={`Introduction: ${context.id}`} data-guide-variant={context.variant} />,
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("react-resizable-panels", () => ({
  useDefaultLayout: () => ({ defaultLayout: undefined, onLayoutChanged: vi.fn() }),
}));

// The page runs two queries — the active list and the archived one. They are
// told apart by the queryKey their options carry, so each test can stock the
// two lists independently.
const listData: { active: InboxItem[]; archived: InboxItem[]; snoozed: InboxItem[] } = {
  active: [],
  archived: [],
  snoozed: [],
};

vi.mock("@tanstack/react-query", () => ({
  queryOptions: (options: unknown) => options,
  useQuery: (options: { queryKey: readonly unknown[] }) => {
    if (options.queryKey.includes("agent-task-snapshot")) {
      return { data: [], isLoading: false, isError: false, isFetching: false, refetch: async () => ({ data: [], isError: false }) };
    }
    const read = () => options.queryKey.includes("archived") ? listData.archived : options.queryKey.includes("snoozed") ? listData.snoozed : listData.active;
    return { data: read(), isLoading: false, isError: false, isFetching: false, refetch: async () => ({ data: read(), isError: false }) };
  },
}));

vi.mock("@multica/core/hooks", () => ({
  useWorkspaceId: () => "workspace-1",
}));

vi.mock("@multica/core/paths", async (importOriginal) => ({
  ...await importOriginal<typeof import("@multica/core/paths")>(),
  useWorkspacePaths: () => ({
    inbox: () => "/acme/inbox",
    issueDetail: (id: string) => `/acme/issues/${id}`,
    triage: () => "/acme/triage",
  }),
}));

const modalState: { modal: string | null; open: ReturnType<typeof vi.fn> } = {
  modal: null,
  open: vi.fn(),
};
vi.mock("@multica/core/modals", () => ({
  useModalStore: { getState: () => modalState },
}));

vi.mock("@multica/core/issues/stores/draft-store", () => ({
  useIssueDraftStore: { getState: () => ({ setDraft: vi.fn() }) },
}));

vi.mock("@multica/core/inbox/queries", async (importOriginal) => ({
  ...await importOriginal<typeof import("@multica/core/inbox/queries")>(),
  inboxListOptions: () => ({ queryKey: ["inbox", "workspace-1", "list"] }),
  archivedInboxListOptions: () => ({ queryKey: ["inbox", "workspace-1", "archived"] }),
  snoozedInboxListOptions: () => ({ queryKey: ["inbox", "workspace-1", "snoozed"] }),
  deduplicateInboxItems: (items: InboxItem[]) => items.filter((i) => !i.archived),
  deduplicateArchivedInboxItems: (items: InboxItem[]) => items.filter((i) => i.archived),
  deduplicateSnoozedInboxItems: (items: InboxItem[]) => items.filter((i) => !i.archived),
  useInboxUnreadCount: () => listData.active.filter((item) => !item.read && !item.archived).length,
}));

// Stable spies: the auto-mark-read effect keys on the mutate identity, so a
// fresh `vi.fn()` per render would make the effect's deps churn.
const markReadMutate = vi.fn();
const batchArchiveMutate = vi.fn();

vi.mock("@multica/core/issue-statuses/hooks", () => ({
  useIssueStatuses: () => ({
    isLoaded: true,
    categoryOf: (key: string) => key,
    entryOf: (key: string) => ({ category: key }),
  }),
}));
const markUnreadMutate = vi.fn();
const archiveMutate = vi.fn();
const unarchiveMutate = vi.fn();
const retrySourceContextMutateAsync = vi.fn();
const snoozeMutateAsync = vi.fn();
const unsnoozeMutateAsync = vi.fn();
const undoSnoozeMutateAsync = vi.fn();
const pinMutateAsync = vi.fn();
const showIssueLimitUpgradePrompt = vi.hoisted(() => vi.fn());

vi.mock("../../modals/use-issue-limit-upgrade-prompt", () => ({
  useIssueLimitUpgradePrompt: () => showIssueLimitUpgradePrompt,
}));

vi.mock("@multica/core/inbox/mutations", () => {
  const mutation = () => ({ mutate: vi.fn() });
  return {
    useMarkInboxRead: () => ({ mutate: markReadMutate }),
    useMarkInboxUnread: () => ({ mutate: markUnreadMutate }),
    useArchiveInbox: () => ({ mutate: archiveMutate }),
    useUnarchiveInbox: () => ({ mutate: unarchiveMutate }),
    useMarkAllInboxRead: mutation,
    useInboxBatchArchive: () => ({ mutate: batchArchiveMutate, isPending: false }),
    useRetrySourceContextQuickCreate: () => ({
      mutateAsync: retrySourceContextMutateAsync,
      isPending: false,
    }),
    useSnoozeInboxItem: () => ({ mutateAsync: snoozeMutateAsync, isPending: false }),
    useUnsnoozeInboxItem: () => ({ mutateAsync: unsnoozeMutateAsync, isPending: false }),
    useUndoInboxSnooze: () => ({ mutateAsync: undoSnoozeMutateAsync, isPending: false }),
    useSetInboxPin: () => ({ mutateAsync: pinMutateAsync, isPending: false }),
  };
});

// Render-time capture of the props IssueDetail receives, so tests can assert
// what the page threads into it (highlight replay token) without standing up
// the real detail.
const issueDetailProps = vi.hoisted(
  () => [] as Array<Record<string, unknown>>,
);
vi.mock("../../issues/components", () => ({
  IssueDetail: (props: Record<string, unknown>) => {
    issueDetailProps.push(props);
    return null;
  },
  StatusIcon: () => null,
  issueHighlightMementoKey: (issueId: string) => `highlight:${issueId}`,
}));

const replace = vi.fn();
const push = vi.fn();
let searchParams = new URLSearchParams();

vi.mock("../../navigation", () => ({
  useNavigation: () => ({ searchParams, replace, push }),
  // Real hook: reports the detail-pane swap to the shell's progress bar.
  // Nothing here renders that bar, and the page reads nothing back from it.
  useReportNavigating: () => {},
}));

// Drive the layout from a viewport width so a test can name the device it
// cares about instead of a boolean, and the two breakpoints stay in one place.
// Phone-width by default — one column keeps most assertions simple. Tests
// about actioning a row WHILE it is open need the two-panel desktop layout,
// since a single column swaps the list out for the detail on selection.
const PHONE = 390;
const FOLD_INNER = 851;
const TABLET = 1024;
const DESKTOP = 1440;
const layout = { width: PHONE };
vi.mock("@multica/ui/hooks/use-mobile", () => ({
  useIsMobile: () => layout.width < 768,
  useIsCompact: () => layout.width < 1024,
}));
vi.mock("@multica/ui/components/ui/resizable", () => ({
  ResizablePanelGroup: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  ResizablePanel: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  ResizableHandle: () => null,
}));
vi.mock("./inbox-list", () => ({
  InboxList: ({
    items,
    view,
    onSelect,
    emptyLabel,
    emptyAction,
    pinsCollapsed,
    onPinsCollapsedChange,
    otherCollapsed,
    onOtherCollapsedChange,
  }: {
    items: InboxItem[];
    view: string;
    onSelect: (item: InboxItem) => void;
    emptyLabel?: string;
    emptyAction?: React.ReactNode;
    pinsCollapsed?: boolean;
    onPinsCollapsedChange?: (collapsed: boolean) => void;
    otherCollapsed?: boolean;
    onOtherCollapsedChange?: (collapsed: boolean) => void;
  }) => (
    <div data-testid="list" data-view={view}>
      <button type="button" aria-label="Toggle pinned section" aria-expanded={!pinsCollapsed}
        onClick={() => onPinsCollapsedChange?.(!pinsCollapsed)} />
      <button type="button" aria-label="Toggle other section" aria-expanded={!otherCollapsed}
        onClick={() => onOtherCollapsedChange?.(!otherCollapsed)} />
      {items.map((i) => (
        <button key={i.id} data-testid="row" onClick={() => onSelect(i)}>
          {i.id}
        </button>
      ))}
      {items.length === 0 && emptyLabel && <p>{emptyLabel}</p>}
      {items.length === 0 && emptyAction}
    </div>
  ),
}));
vi.mock("./inbox-filter-menu", () => ({
  InboxFilterMenu: () => <button type="button">Filter inbox</button>,
}));
vi.mock("./inbox-list-item", () => ({ useTimeAgo: () => vi.fn() }));

// Capture the row actions the page hands the context menu, so the read/unread
// handlers can be driven without standing up Base UI's menu.
let rowActions: {
  onMarkRead: (id: string) => void;
  onMarkUnread: (id: string) => void;
  onAction: (id: string) => void;
  onSnooze?: (id: string, anchor?: HTMLElement) => void;
  onUnsnooze?: (id: string) => void;
  onTogglePin?: (item: InboxItem) => void;
  isPinPending?: (item: InboxItem) => boolean;
} | null = null;
vi.mock("./inbox-context-menu", () => ({
  InboxContextMenuProvider: ({
    actions,
    children,
  }: {
    actions: NonNullable<typeof rowActions>;
    children: React.ReactNode;
  }) => {
    rowActions = actions;
    return children;
  },
}));
vi.mock("./inbox-detail-label", () => ({ useTypeLabels: () => ({}) }));
// Existing page copy stays compact; snooze tests observe the selected key so
// they distinguish undo conflict feedback from a generic request failure.
vi.mock("../../i18n", () => ({ useT: () => ({
  t: (selector: unknown, options?: { count?: number }) => {
    const key = keyOf(selector);
    return key.startsWith("menu.") ? [key, options?.count].filter((v) => v !== undefined).join(" ")
      : key.startsWith("snooze.") || key.startsWith("pin.") ? key : "Inbox";
  },
  i18n: { language: "en" },
}) }));
const keyOf = (selector: unknown): string => {
  const path: string[] = [];
  const proxy: object = new Proxy({}, { get: (_target, key) => { path.push(String(key)); return proxy; } });
  (selector as (root: object) => unknown)(proxy);
  return path.join(".");
};

function item(overrides: Partial<InboxItem> = {}): InboxItem {
  return {
    id: "inbox-1",
    workspace_id: "workspace-1",
    recipient_type: "member",
    recipient_id: "member-1",
    actor_type: "agent",
    actor_id: "agent-1",
    type: "new_comment",
    severity: "info",
    issue_id: "issue-1",
    title: "Issue title",
    body: null,
    issue_status: null,
    issue_priority: null,
    read: true,
    archived: false,
    created_at: "2026-06-15T08:00:00Z",
    details: null,
    ...overrides,
  };
}

function reset() {
  pickerCommit.onRefresh = null;
  listData.active = [];
  listData.archived = [];
  listData.snoozed = [];
  searchParams = new URLSearchParams();
  replace.mockClear();
  push.mockClear();
  markReadMutate.mockClear();
  markUnreadMutate.mockClear();
  archiveMutate.mockClear();
  unarchiveMutate.mockClear();
  retrySourceContextMutateAsync.mockReset();
  retrySourceContextMutateAsync.mockResolvedValue({});
  const receipt = { workspace_id: "workspace-1", group_kind: "issue", group_id: "issue-1", revision: 1, snoozed_until: "2030-06-16T09:00:00Z", reminded_at: null, undo_token: "undo-1" };
  snoozeMutateAsync.mockReset().mockResolvedValue(receipt);
  unsnoozeMutateAsync.mockReset().mockResolvedValue({ ...receipt, snoozed_until: null });
  undoSnoozeMutateAsync.mockReset().mockResolvedValue({ ...receipt, snoozed_until: null, undo_token: null });
  pinMutateAsync.mockReset().mockResolvedValue({});
  showIssueLimitUpgradePrompt.mockClear();
  modalState.modal = null;
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.error).mockClear();
  rowActions = null;
  issueDetailProps.length = 0;
  layout.width = PHONE;
  useInboxFilterStore.setState({ filtersByWorkspace: {} });
}

describe("InboxPage", () => {
  it("keeps pin failure and repeated pending actions from changing selection or reading", async () => {
    reset();
    layout.width = DESKTOP;
    const selected = item();
    const target = item({ id: "unread", issue_id: "issue-2", read: false });
    listData.active = [selected, target];
    searchParams = new URLSearchParams("issue=issue-1");
    let rejectPin!: (error: Error) => void;
    pinMutateAsync.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectPin = reject; }));
    render(<InboxPage />);
    act(() => { rowActions!.onTogglePin!(target); rowActions!.onTogglePin!(target); });
    expect(pinMutateAsync).toHaveBeenCalledExactlyOnceWith({
      id: "unread", issueId: "issue-2", pinned: true, expectedRevision: 0,
    });
    expect(rowActions!.isPinPending!(target)).toBe(true);
    await act(async () => rejectPin(new Error("private server diagnostic")));
    expect(rowActions!.isPinPending!(target)).toBe(false);
    expect(toast.error).toHaveBeenCalledWith("pin.failed");
    expect(markReadMutate).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
    expect(issueDetailProps.at(-1)?.issueId).toBe("issue-1");
    expect(target.pinned_at).toBeUndefined();
  });

  it("uses live pin state, expands after success and keeps collapsed selected detail", async () => {
    reset();
    layout.width = DESKTOP;
    const entry = item({ pinned_at: "2026-12-08T00:00:00Z", pin_revision: 4 });
    listData.active = [entry];
    searchParams = new URLSearchParams("issue=issue-1");
    const view = render(<InboxPage />);
    fireEvent.click(screen.getByRole("button", { name: "Toggle pinned section" }));
    expect(issueDetailProps.at(-1)?.issueId).toBe("issue-1");
    expect(replace).not.toHaveBeenCalled();
    await act(async () => rowActions!.onTogglePin!(item()));
    expect(pinMutateAsync).toHaveBeenLastCalledWith({
      id: entry.id, issueId: entry.issue_id, pinned: false, expectedRevision: 4,
    });
    listData.active = [{ ...entry, pinned_at: null, pin_revision: 5 }];
    view.rerender(<InboxPage />);
    await act(async () => rowActions!.onTogglePin!(entry));
    expect(pinMutateAsync).toHaveBeenLastCalledWith({
      id: entry.id, issueId: entry.issue_id, pinned: true, expectedRevision: 5,
    });
    expect(screen.getByRole("button", { name: "Toggle pinned section" })).toHaveAttribute("aria-expanded", "true");
    expect(markReadMutate).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });

  it("advances archive selection in pin order and skips collapsed pins", () => {
    reset();
    layout.width = DESKTOP;
    const pinned = item({ id: "pin", issue_id: "pinned-issue", pinned_at: "2026-12-08T00:00:00Z" });
    const first = item({ id: "first", issue_id: "first-issue" });
    const last = item({ id: "last", issue_id: "last-issue" });
    listData.active = [first, last, pinned];
    searchParams = new URLSearchParams("issue=pinned-issue");
    const view = render(<InboxPage />);
    act(() => rowActions!.onAction("pin"));
    expect(replace).toHaveBeenLastCalledWith("/acme/inbox?issue=first-issue");
    searchParams = new URLSearchParams("issue=last-issue");
    view.rerender(<InboxPage />);
    fireEvent.click(screen.getByRole("button", { name: "Toggle pinned section" }));
    act(() => rowActions!.onAction("last"));
    expect(replace).toHaveBeenLastCalledWith("/acme/inbox?issue=first-issue");
  });

  it("advances archive selection in the rendered attention order", () => {
    reset();
    layout.width = DESKTOP;
    const ordinary = item({ id: "ordinary", issue_id: "ordinary-issue" });
    const blocked = item({ id: "blocked", issue_id: "blocked-issue", issue_status: "blocked" });
    const older = item({ id: "older", issue_id: "older-issue" });
    listData.active = [ordinary, blocked, older];
    searchParams = new URLSearchParams("issue=blocked-issue");
    render(<InboxPage />);

    act(() => rowActions!.onAction("blocked"));

    expect(replace).toHaveBeenLastCalledWith("/acme/inbox?issue=ordinary-issue");
  });

  it("advances to the next pinned item by pin order", () => {
    reset();
    layout.width = DESKTOP;
    const older = item({ id: "older", issue_id: "older-issue", issue_status: "blocked",
      created_at: "2026-12-10T08:00:00Z", pinned_at: "2026-12-10T11:00:00Z" });
    const middle = item({ id: "middle", issue_id: "middle-issue", issue_status: "blocked",
      created_at: "2026-12-10T09:00:00Z", pinned_at: "2026-12-10T10:00:00Z" });
    const newest = item({ id: "newest", issue_id: "newest-issue", issue_status: "blocked",
      created_at: "2026-12-10T10:00:00Z", pinned_at: "2026-12-10T09:00:00Z" });
    listData.active = [newest, middle, older];
    searchParams = new URLSearchParams("issue=middle-issue");
    render(<InboxPage />);

    act(() => rowActions!.onAction("middle"));

    expect(replace).toHaveBeenLastCalledWith("/acme/inbox?issue=newest-issue");
  });

  it("skips collapsed ordinary messages when archiving the last waiting item", () => {
    reset();
    layout.width = DESKTOP;
    listData.active = [
      item({ id: "ordinary", issue_id: "ordinary-issue" }),
      item({ id: "waiting", issue_id: "waiting-issue", issue_status: "in_review" }),
      item({ id: "blocked", issue_id: "blocked-issue", issue_status: "blocked" }),
    ];
    searchParams = new URLSearchParams("issue=waiting-issue");
    render(<InboxPage />);
    fireEvent.click(screen.getByRole("button", { name: "Toggle other section" }));
    act(() => rowActions!.onAction("waiting"));
    expect(replace).toHaveBeenLastCalledWith("/acme/inbox?issue=blocked-issue");
  });

  it("keeps a contextual introduction on a populated snoozed list without changing its selection", () => {
    reset();
    listData.snoozed = [item({ id: "snoozed-item", snoozed_until: "2027-01-01T00:00:00Z" })];
    searchParams = new URLSearchParams("view=snoozed");
    render(<InboxPage />);
    expect(screen.getByRole("button", { name: "Introduction: inbox" })).toHaveAttribute("data-guide-variant", "snoozed");
    expect(screen.getByTestId("list")).toHaveAttribute("data-view", "snoozed");
    expect(replace).not.toHaveBeenCalled();
  });

  it("includes filtered-out groups in bulk counts and undoes the returned batch", async () => {
    reset();
    listData.active = [item({ read: false }), item({ id: "hidden", issue_id: "issue-2", issue_status: "done" })];
    useInboxFilterStore.getState().toggleUnreadOnly("workspace-1");
    batchArchiveMutate.mockImplementationOnce((_action, options) => {
      options.onSuccess({ count: 2, undo_token: "batch-token" });
    });
    render(<InboxPage />);
    expect(screen.getAllByTestId("row")).toHaveLength(1);
    fireEvent.keyDown(screen.getByRole("button", { name: "menu.actions_aria" }), { key: "ArrowDown" });
    expect(await screen.findByText("menu.entire_inbox")).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "menu.archive_completed 1" })).toBeTruthy();
    fireEvent.click(screen.getByRole("menuitem", { name: "menu.archive_all 2" }));
    expect(batchArchiveMutate.mock.calls[0]?.[0]).toBe("archive-all");
    const action = vi.mocked(toast.success).mock.calls.at(-1)?.[1]?.action;
    if (!action || typeof action !== "object" || !("onClick" in action)) throw new Error("Missing undo action");
    render(<button type="button" onClick={action.onClick}>Undo batch</button>);
    fireEvent.click(screen.getByRole("button", { name: "Undo batch" }));
    expect(batchArchiveMutate.mock.calls.at(-1)?.[0]).toEqual({ undoToken: "batch-token", workspaceId: "workspace-1" });
  });

  it("restores a snoozed URL and keeps its successful empty view available", () => {
    reset();
    searchParams = new URLSearchParams("view=snoozed");

    render(<InboxPage />);

    expect(screen.getByTestId("list").dataset.view).toBe("snoozed");
    expect(replace).not.toHaveBeenCalled();
  });

  it("waits for a successful snooze before advancing the selected group", async () => {
    reset();
    layout.width = DESKTOP;
    listData.active = [item(), item({ id: "inbox-2", issue_id: "issue-2" })];
    searchParams = new URLSearchParams("issue=issue-1");
    let finish: (value: unknown) => void = () => {};
    snoozeMutateAsync.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    render(<InboxPage />);
    expect(rowActions?.onSnooze).toBeTypeOf("function");

    act(() => rowActions?.onSnooze?.("inbox-1"));
    const picker = await screen.findByRole("dialog");
    fireEvent.click(picker.querySelector<HTMLButtonElement>('[data-snooze-preset="one_hour"]')!);

    expect(snoozeMutateAsync).toHaveBeenCalledWith({ id: "inbox-1", snoozedUntil: expect.any(String), expectedRevision: 0 });
    expect(replace).not.toHaveBeenCalled();
    await act(async () => { finish({ workspace_id: "workspace-1", group_kind: "issue", group_id: "issue-1", revision: 1, snoozed_until: "2030-06-16T09:00:00Z", reminded_at: null, undo_token: "undo-1" }); });

    expect(replace).toHaveBeenLastCalledWith("/acme/inbox?issue=issue-2");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(vi.mocked(toast.success).mock.calls.at(-1)?.[0]).toBe("snooze.saved");
  });

  it("keeps the picker and selection when a snooze cannot be saved", async () => {
    reset();
    layout.width = DESKTOP;
    listData.active = [item()];
    searchParams = new URLSearchParams("issue=issue-1");
    snoozeMutateAsync.mockRejectedValueOnce(new Error("Temporary inbox error"));
    render(<InboxPage />);
    expect(rowActions?.onSnooze).toBeTypeOf("function");

    act(() => rowActions?.onSnooze?.("inbox-1"));
    const picker = await screen.findByRole("dialog");
    fireEvent.click(picker.querySelector<HTMLButtonElement>('[data-snooze-preset="one_hour"]')!);

    expect(await screen.findByRole("alert")).toHaveTextContent("snooze.failed");
    expect(screen.getByRole("dialog")).toBe(picker);
    expect(replace).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("closes a picker when its group is authoritatively removed", async () => {
    reset();
    layout.width = DESKTOP;
    listData.active = [item()];
    searchParams = new URLSearchParams("issue=issue-1");
    const view = render(<InboxPage />);
    act(() => rowActions?.onSnooze?.("inbox-1"));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();

    listData.active = [];
    view.rerender(<InboxPage />);

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(replace).toHaveBeenLastCalledWith("/acme/inbox");
    expect(snoozeMutateAsync).not.toHaveBeenCalled();
  });

  it("uses the committed undo token and retains newer state on undo conflict", async () => {
    reset();
    layout.width = DESKTOP;
    listData.active = [item()];
    undoSnoozeMutateAsync.mockRejectedValueOnce(new ApiError("changed", 409, "Conflict"));
    render(<InboxPage />);
    expect(rowActions?.onSnooze).toBeTypeOf("function");

    act(() => rowActions?.onSnooze?.("inbox-1"));
    const picker = await screen.findByRole("dialog");
    fireEvent.click(picker.querySelector<HTMLButtonElement>('[data-snooze-preset="one_hour"]')!);
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    const options = vi.mocked(toast.success).mock.calls.at(-1)?.[1];
    expect(options?.action).toBeTruthy();
    const action = options?.action;
    if (action && typeof action === "object" && !isValidElement(action) && "onClick" in action) {
      render(<button type="button" onClick={action.onClick}>Undo reminder</button>);
      await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Undo reminder" })); });
    }

    expect(undoSnoozeMutateAsync).toHaveBeenCalledWith({ id: "inbox-1", undoToken: "undo-1" });
    expect(vi.mocked(toast.error).mock.calls.at(-1)?.[0]).toBe("snooze.undo_changed");
  });

  it("changes a snoozed time with its observed revision without moving selection", async () => {
    reset();
    layout.width = DESKTOP;
    searchParams = new URLSearchParams("view=snoozed&issue=issue-1");
    listData.snoozed = [item({ snoozed_until: "2030-06-16T09:00:00Z", snooze_revision: 7 })];
    snoozeMutateAsync.mockImplementation(({ snoozedUntil }) => Promise.resolve({ workspace_id: "workspace-1", group_kind: "issue", group_id: "issue-1", revision: 8, snoozed_until: snoozedUntil, reminded_at: null, undo_token: "undo-edit" }));
    render(<InboxPage />);
    act(() => rowActions?.onSnooze?.("inbox-1"));
    const picker = await screen.findByRole("dialog");
    fireEvent.click(picker.querySelector<HTMLButtonElement>('[data-snooze-preset="one_hour"]')!);

    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(snoozeMutateAsync).toHaveBeenCalledWith({ id: "inbox-1", snoozedUntil: expect.any(String), expectedRevision: 7 });
    expect(replace).not.toHaveBeenCalled();
  });

  it("keeps a pending manual reminder selected until the server succeeds", async () => {
    reset();
    layout.width = DESKTOP;
    searchParams = new URLSearchParams("view=snoozed&issue=issue-1");
    listData.snoozed = [item({ snoozed_until: "2030-06-16T09:00:00Z", snooze_revision: 7 })];
    let finish: (value: unknown) => void = () => {};
    unsnoozeMutateAsync.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    const view = render(<InboxPage />);
    act(() => rowActions?.onUnsnooze?.("inbox-1"));
    expect(unsnoozeMutateAsync).toHaveBeenCalledWith({ id: "inbox-1", expectedRevision: 7 });
    listData.snoozed = [];
    listData.active = [item({ read: false, reminded_at: new Date().toISOString(), snooze_revision: 8 })];
    view.rerender(<InboxPage />);

    expect(replace).not.toHaveBeenCalled();
    await act(async () => { finish({ workspace_id: "workspace-1", group_kind: "issue", group_id: "issue-1", revision: 8, snoozed_until: null, reminded_at: new Date().toISOString(), undo_token: "undo-now" }); });
    expect(replace).toHaveBeenLastCalledWith("/acme/inbox?view=snoozed");
    expect(markReadMutate).not.toHaveBeenCalled();
  });

  it("keeps custom input while refreshing a conflict to the latest revision", async () => {
    reset();
    layout.width = DESKTOP;
    listData.active = [item()];
    snoozeMutateAsync.mockRejectedValueOnce(new ApiError("changed", 409, "Conflict"))
      .mockImplementationOnce(({ snoozedUntil }) => Promise.resolve({ workspace_id: "workspace-1", group_kind: "issue", group_id: "issue-1", revision: 3, snoozed_until: snoozedUntil, reminded_at: null, undo_token: "undo-refresh" }));
    render(<InboxPage />);
    act(() => rowActions?.onSnooze?.("inbox-1"));
    await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: "snooze.custom" }));
    const input = screen.getByLabelText("snooze.custom_time");
    const value = "2030-11-22T12:30";
    fireEvent.change(input, { target: { value } });
    fireEvent.click(screen.getByRole("button", { name: "snooze.confirm" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("snooze.changed");
    listData.active = [];
    listData.snoozed = [item({ snoozed_until: "2031-06-16T09:00:00Z", snooze_revision: 2 })];
    fireEvent.click(screen.getByRole("button", { name: "snooze.refresh" }));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());

    expect(screen.getByLabelText("snooze.custom_time")).toBe(input);
    expect(input).toHaveValue(value);
    fireEvent.click(screen.getByRole("button", { name: "snooze.save_time" }));
    await waitFor(() => expect(snoozeMutateAsync).toHaveBeenCalledTimes(2));
    expect(snoozeMutateAsync).toHaveBeenNthCalledWith(2, { id: "inbox-1", snoozedUntil: new Date(value).toISOString(), expectedRevision: 2 });
  });

  it("uses the refreshed revision when retrying before passive effects run", async () => {
    reset();
    layout.width = DESKTOP;
    listData.active = [item()];
    snoozeMutateAsync.mockRejectedValueOnce(new ApiError("changed", 409, "Conflict"));
    render(<InboxPage />);
    act(() => rowActions?.onSnooze?.("inbox-1"));
    await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: "snooze.custom" }));
    const value = "2030-11-22T12:30";
    fireEvent.change(screen.getByLabelText("snooze.custom_time"), { target: { value } });
    fireEvent.click(screen.getByRole("button", { name: "snooze.confirm" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("snooze.changed");

    listData.active = [];
    listData.snoozed = [item({ snoozed_until: "2031-06-16T09:00:00Z", snooze_revision: 2 })];
    pickerCommit.onRefresh = ({ onSave }) => {
      pickerCommit.onRefresh = null;
      void onSave(new Date(value).toISOString());
    };
    fireEvent.click(screen.getByRole("button", { name: "snooze.refresh" }));

    await waitFor(() => expect(snoozeMutateAsync).toHaveBeenCalledTimes(2));
    expect(snoozeMutateAsync).toHaveBeenNthCalledWith(2, {
      id: "inbox-1", snoozedUntil: new Date(value).toISOString(), expectedRevision: 2,
    });
  });

  it("does not immediately read a reminder arriving in the already open group", () => {
    reset();
    layout.width = DESKTOP;
    listData.active = [item({ read: true })];
    searchParams = new URLSearchParams("issue=issue-1");
    const rendered = render(<InboxPage />);

    listData.active = [item({ read: false, reminded_at: "2030-06-15T10:00:00Z" })];
    rendered.rerender(<InboxPage />);

    expect(markReadMutate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("row"));
    expect(markReadMutate).toHaveBeenCalledWith("inbox-1", expect.anything());
  });

  it("keeps the title unread count static", () => {
    reset();
    listData.active = [item({ read: false }), item({ id: "inbox-2", issue_id: "issue-2", read: false })];
    const { container } = render(<InboxPage />);
    const titleCount = container.querySelector("h1")?.parentElement?.querySelector(
      "number-flow-react",
    ) as (HTMLElement & { animated?: boolean }) | null;

    expect(titleCount?.getAttribute("aria-label")).toBe("2");
    expect(titleCount?.animated).toBe(false);
  });

  it("shows the active list by default", () => {
    reset();
    listData.active = [item({ id: "active-1" })];
    listData.archived = [item({ id: "archived-1", archived: true })];

    render(<InboxPage />);

    expect(screen.getByTestId("list").dataset.view).toBe("inbox");
    expect(screen.getByTestId("row").textContent).toBe("active-1");
  });

  it("filters the list by status and priority together", () => {
    reset();
    listData.active = [
      item({
        id: "todo-high",
        issue_id: "issue-1",
        issue_status: "todo",
        issue_priority: "high",
      }),
      item({
        id: "done-low",
        issue_id: "issue-2",
        issue_status: "done",
        issue_priority: "low",
      }),
      item({ id: "system", issue_id: null }),
    ];
    const filters = useInboxFilterStore.getState();
    filters.toggleStatusFilter("workspace-1", "done");
    filters.togglePriorityFilter("workspace-1", "low");

    render(<InboxPage />);

    expect(screen.getAllByTestId("row")).toHaveLength(1);
    expect(screen.getByTestId("row")).toHaveTextContent("done-low");
  });

  it("hides read notifications while the unread filter is on", () => {
    reset();
    listData.active = [
      item({ id: "unread-row", issue_id: "issue-1", read: false }),
      item({ id: "read-row", issue_id: "issue-2", read: true }),
    ];
    useInboxFilterStore.getState().toggleUnreadOnly("workspace-1");

    render(<InboxPage />);

    expect(screen.getAllByTestId("row")).toHaveLength(1);
    expect(screen.getByTestId("row")).toHaveTextContent("unread-row");
  });

  it("filters by the actor the row carries", () => {
    reset();
    listData.active = [
      item({ id: "from-alice", issue_id: "issue-1", actor_type: "member", actor_id: "alice" }),
      item({ id: "from-bob", issue_id: "issue-2", actor_type: "agent", actor_id: "bob" }),
    ];
    useInboxFilterStore.getState().toggleActorFilter("workspace-1", "member:alice");

    render(<InboxPage />);

    expect(screen.getAllByTestId("row")).toHaveLength(1);
    expect(screen.getByTestId("row")).toHaveTextContent("from-alice");
  });

  it("offers to clear filters when they hide every notification", () => {
    reset();
    listData.active = [
      item({
        id: "todo-high",
        issue_status: "todo",
        issue_priority: "high",
      }),
    ];
    useInboxFilterStore
      .getState()
      .togglePriorityFilter("workspace-1", "urgent");

    render(<InboxPage />);

    expect(screen.queryByTestId("row")).toBeNull();
    fireEvent.click(
      within(screen.getByTestId("list")).getByRole("button", { name: "Inbox" }),
    );
    expect(screen.getByTestId("row")).toHaveTextContent("todo-high");
  });

  it("ignores a priority filter when a legacy response omits the projection", () => {
    reset();
    const legacyItem = item({
      id: "legacy-todo",
      issue_status: "todo",
    });
    delete legacyItem.issue_priority;
    listData.active = [legacyItem];
    useInboxFilterStore
      .getState()
      .togglePriorityFilter("workspace-1", "urgent");

    render(<InboxPage />);

    expect(screen.getByTestId("row")).toHaveTextContent("legacy-todo");
  });

  it("renders the archived list when the URL asks for it", () => {
    // ?view=archived is what makes a refresh, a back/forward step, or a mobile
    // detail-back land in the archive instead of the main inbox.
    reset();
    searchParams = new URLSearchParams("view=archived");
    listData.active = [item({ id: "active-1" })];
    listData.archived = [item({ id: "archived-1", archived: true })];

    render(<InboxPage />);

    expect(screen.getByTestId("list").dataset.view).toBe("archived");
    expect(screen.getByTestId("row").textContent).toBe("archived-1");
  });

  it("hides the batch-actions menu in the archived view", () => {
    // Every batch action archives from the MAIN inbox; offering them over the
    // archived list would read as "archive all of these" and do the opposite.
    reset();
    listData.archived = [item({ id: "archived-1", archived: true })];
    const { container: mainView } = render(<InboxPage />);
    expect(mainView.querySelector('[aria-haspopup="menu"]')).not.toBeNull();

    searchParams = new URLSearchParams("view=archived");
    const { container: archivedView } = render(<InboxPage />);
    expect(archivedView.querySelector('[aria-haspopup="menu"]')).toBeNull();
  });

  it("falls back to the main inbox when the archive drains", () => {
    // Restoring the last archived item must not strand the user on an empty
    // archive — same fallback chat's archived view has.
    reset();
    searchParams = new URLSearchParams("view=archived");
    listData.archived = [];

    render(<InboxPage />);

    expect(replace).toHaveBeenCalledWith("/acme/inbox");
  });

  it("replays the comment highlight when the already-open row is clicked again", () => {
    // Re-clicking the open notification is an explicit "take me back to that
    // comment". It doesn't remount the detail (same issue key), so the page
    // signals the replay through the bumped token; a selection change keeps
    // the token still — its remount replays the landing by itself.
    reset();
    layout.width = DESKTOP;
    listData.active = [item({ details: { comment_id: "comment-1" } })];

    render(<InboxPage />);
    fireEvent.click(screen.getByTestId("row"));
    expect(issueDetailProps.at(-1)?.highlightRequestToken).toBe(0);

    fireEvent.click(screen.getByTestId("row"));
    expect(issueDetailProps.at(-1)?.highlightRequestToken).toBe(1);
  });

  it("keeps the archived view in the URL when selecting an item there", () => {
    // A bare `?issue=` write would silently drop the user back to the main
    // inbox on the next refresh — both pieces of state travel together.
    reset();
    searchParams = new URLSearchParams("view=archived");
    listData.archived = [
      item({ id: "archived-1", issue_id: "issue-9", archived: true }),
    ];

    render(<InboxPage />);
    fireEvent.click(screen.getByTestId("row"));

    expect(replace).toHaveBeenCalledWith("/acme/inbox?view=archived&issue=issue-9");
  });

  it("writes a bare issue param when selecting in the main view", () => {
    reset();
    listData.active = [item({ id: "active-1", issue_id: "issue-3" })];

    render(<InboxPage />);
    fireEvent.click(screen.getByTestId("row"));

    expect(replace).toHaveBeenCalledWith("/acme/inbox?issue=issue-3");
  });

  // `InboxItem.issue_id` is nullable: a quick-create outcome is a notification,
  // not an issue, so `IssueDetail` never renders for it — and `IssueDetail` is
  // what carries the way back in its own header on a phone. This branch has to
  // supply its own bar or opening one of these is a dead end.
  it("keeps a way back to the list for a notification with no issue", () => {
    reset();
    listData.active = [
      item({ id: "inbox-note", issue_id: null, type: "quick_create_failed" }),
    ];

    render(<InboxPage />);
    fireEvent.click(screen.getByTestId("row"));

    // Mobile swaps the list out for the detail, so the row is gone…
    expect(screen.queryByTestId("row")).toBeNull();

    // …and the only thing that can bring it back is the bar this branch adds.
    // Located structurally: the test's `useT` returns one string for every key,
    // so every button in this detail shares an accessible name.
    const back = document.querySelector<HTMLButtonElement>(".h-12.border-b button");
    expect(back).not.toBeNull();

    fireEvent.click(back!);

    expect(screen.getByTestId("row")).toBeInTheDocument();
  });

  it("opens the triage batch result from a summary notification", () => {
    reset();
    push.mockClear();
    listData.active = [item({ id: "triage-summary", type: "triage", issue_id: null, details: { batch_id: "batch-1" } })];
    render(<InboxPage />);
    fireEvent.click(screen.getByTestId("row"));
    fireEvent.click(screen.getByTestId("open-triage-notification"));
    expect(push).toHaveBeenCalledWith("/acme/triage?view=history&batch=batch-1");
    expect(archiveMutate).not.toHaveBeenCalled();
  });

  it("retries a failed quick-create with its original source context", async () => {
    reset();
    listData.active = [
      item({
        id: "source-context-failure",
        issue_id: null,
        type: "quick_create_failed",
        details: {
          task_id: "task-1",
          source_context_id: "context-1",
          original_prompt: "make a child",
        },
      }),
    ];

    render(<InboxPage />);
    fireEvent.click(screen.getByTestId("row"));
    fireEvent.click(screen.getByTestId("retry-source-context"));

    await act(async () => undefined);
    expect(retrySourceContextMutateAsync).toHaveBeenCalledWith("task-1");
    expect(toast.success).toHaveBeenCalledTimes(1);
  });

  it("shows issue-limit recovery when a source-context retry is rejected", async () => {
    reset();
    retrySourceContextMutateAsync.mockRejectedValue(
      new ApiError(
        "workspace has reached its issue limit",
        402,
        "Payment Required",
        { code: "issue_limit_reached" },
      ),
    );
    listData.active = [
      item({
        id: "source-context-limit",
        issue_id: null,
        type: "quick_create_failed",
        details: {
          task_id: "task-1",
          source_context_id: "context-1",
          original_prompt: "make a child",
        },
      }),
    ];

    render(<InboxPage />);
    fireEvent.click(screen.getByTestId("row"));
    fireEvent.click(screen.getByTestId("retry-source-context"));

    await act(async () => undefined);
    expect(showIssueLimitUpgradePrompt).toHaveBeenCalledTimes(1);
    expect(toast.error).not.toHaveBeenCalled();
  });

  // An Observer quick-create queued before the pre-enqueue gate fails at
  // CreateIssue; retrying it is refused for the same reason, and the generic
  // "could not retry" copy would invite another futile retry.
  it("explains an autonomy refusal instead of offering another retry", async () => {
    reset();
    retrySourceContextMutateAsync.mockRejectedValue(
      new ApiError("autonomy refused", 422, "Unprocessable Entity", { code: "agent_autonomy_insufficient" }),
    );
    listData.active = [
      item({
        id: "source-context-autonomy",
        issue_id: null,
        type: "quick_create_failed",
        details: { task_id: "task-1", source_context_id: "context-1", original_prompt: "make a child" },
      }),
    ];
    const t = vi.fn((selector: unknown) => keyOf(selector));
    const i18n = await import("../../i18n");
    const useT = vi.spyOn(i18n, "useT").mockReturnValue({ t } as unknown as ReturnType<typeof i18n.useT>);
    onTestFinished(() => useT.mockRestore());

    render(<InboxPage />);
    fireEvent.click(screen.getByTestId("row"));
    fireEvent.click(screen.getByTestId("retry-source-context"));

    await act(async () => undefined);
    expect(toast.error).toHaveBeenCalledExactlyOnceWith("errors.source_context_retry_autonomy");
  });

  it("marks the opened notification read", () => {
    reset();
    listData.active = [
      item({ id: "inbox-a", issue_id: "issue-a", read: false }),
    ];

    render(<InboxPage />);
    fireEvent.click(screen.getByTestId("row"));

    expect(markReadMutate).toHaveBeenCalledWith("inbox-a", expect.anything());
  });

  it("keeps an explicitly unread row unread while it stays open", () => {
    // Without the guard the auto-read effect fires on the very next commit and
    // silently undoes the user's "mark as unread" — the action looks like a
    // no-op.
    reset();
    layout.width = DESKTOP;
    listData.active = [
      item({ id: "inbox-a", issue_id: "issue-a", read: false }),
    ];

    const { rerender } = render(<InboxPage />);
    fireEvent.click(screen.getByTestId("row"));
    markReadMutate.mockClear();

    act(() => rowActions?.onMarkUnread("inbox-a"));
    rerender(<InboxPage />);

    expect(markUnreadMutate).toHaveBeenCalledWith("inbox-a", expect.anything());
    expect(markReadMutate).not.toHaveBeenCalled();
  });

  it("marks a parked row read again once it is re-opened", () => {
    // The guard is scoped to the row while it stays selected. Coming back to it
    // later is a fresh open and must behave like any other.
    reset();
    layout.width = DESKTOP;
    listData.active = [
      item({ id: "inbox-a", issue_id: "issue-a", read: false }),
      item({ id: "inbox-b", issue_id: "issue-b", read: false }),
    ];

    render(<InboxPage />);
    const [rowA, rowB] = screen.getAllByTestId("row");
    fireEvent.click(rowA!);
    act(() => rowActions?.onMarkUnread("inbox-a"));

    fireEvent.click(rowB!);
    markReadMutate.mockClear();
    fireEvent.click(rowA!);

    expect(markReadMutate).toHaveBeenCalledWith("inbox-a", expect.anything());
  });

  it("folds to a single column on a folded inner screen", () => {
    // 851px — the reported Pixel Fold inner screen. Above the phone breakpoint
    // but far too narrow for nav + list + detail, so it takes the same single
    // column: opening a row replaces the list rather than sharing the width.
    reset();
    layout.width = FOLD_INNER;
    listData.active = [item({ id: "inbox-a", issue_id: "issue-a" })];

    render(<InboxPage />);
    expect(screen.queryByTestId("list")).not.toBeNull();

    fireEvent.click(screen.getByTestId("row"));

    expect(screen.queryByTestId("list")).toBeNull();
  });

  it("keeps both panes at the compact breakpoint", () => {
    // 1024px is the first width that keeps the two-pane layout. The nav
    // auto-collapses there instead (see the sidebar), so the list has to stay
    // on screen next to an open item.
    reset();
    layout.width = TABLET;
    listData.active = [item({ id: "inbox-a", issue_id: "issue-a" })];

    render(<InboxPage />);
    fireEvent.click(screen.getByTestId("row"));

    expect(screen.queryByTestId("list")).not.toBeNull();
  });

  it.each([TABLET, DESKTOP])(
    "suppresses the detail's duplicate sidebar trigger in the %ipx split layout",
    (width) => {
      reset();
      layout.width = width;
      listData.active = [item({ details: { comment_id: "comment-1" } })];

      render(<InboxPage />);
      fireEvent.click(screen.getByTestId("row"));

      expect(screen.getByTestId("list")).toBeInTheDocument();
      expect(issueDetailProps.at(-1)).toMatchObject({
        highlightCommentId: "comment-1",
        leadingAction: false,
      });
      const headerActions = issueDetailProps.at(-1)?.headerActions;
      if (!isValidElement(headerActions)) throw new Error("Missing detail reminder control");
      const controls = render(headerActions);
      expect(controls.getByRole("button", { name: "snooze.action" })).toBeInTheDocument();
      expect(within(controls.container).getAllByRole("button")).toHaveLength(1);
    },
  );

  it("renders labeled snooze controls after the primary action on non-issue notification details", () => {
    reset();
    layout.width = DESKTOP;
    listData.active = [item({ id: "iter-1", issue_id: null, type: "iteration", title: "Iteration 2" })];

    render(<InboxPage />);
    fireEvent.click(screen.getByTestId("row"));

    const openAction = screen.getByTestId("open-triage-notification");
    const snoozeButton = screen.getByRole("button", { name: "snooze.action" });
    expect(snoozeButton).toHaveTextContent("snooze.action");
    expect(snoozeButton).not.toHaveAttribute("title");
    expect(openAction.compareDocumentPosition(snoozeButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("renders labeled snooze controls in the snoozed view for non-issue notification details", () => {
    reset();
    layout.width = DESKTOP;
    searchParams = new URLSearchParams("view=snoozed");
    listData.snoozed = [item({
      id: "iter-snoozed",
      issue_id: null,
      type: "iteration",
      title: "Iteration 2",
      snoozed_until: "2030-06-16T09:00:00Z",
    })];

    render(<InboxPage />);
    fireEvent.click(screen.getByTestId("row"));

    const changeTimeButton = screen.getByRole("button", { name: "snooze.change_time" });
    const remindNowButton = screen.getByRole("button", { name: "snooze.remind_now" });
    expect(changeTimeButton).toHaveTextContent("snooze.change_time");
    expect(changeTimeButton).not.toHaveAttribute("title");
    expect(remindNowButton).toHaveTextContent("snooze.remind_now");
    expect(remindNowButton).not.toHaveAttribute("title");
  });

  it.each([PHONE, FOLD_INNER])(
    "keeps a working detail back action in the %ipx compact layout",
    (width) => {
      reset();
      layout.width = width;
      listData.active = [item()];

      render(<InboxPage />);
      fireEvent.click(screen.getByTestId("row"));
      expect(screen.queryByTestId("list")).not.toBeInTheDocument();

      // IssueDetail is mocked above; mount the actual host-supplied action to
      // exercise its callback without repeating the detail's component suite.
      const backAction = issueDetailProps.at(-1)?.leadingAction;
      expect(isValidElement(backAction)).toBe(true);
      if (!isValidElement(backAction)) throw new Error("Missing compact back action");
      const back = render(backAction);
      fireEvent.click(back.getByRole("button", { name: "Inbox" }));

      expect(screen.getByTestId("list")).toBeInTheDocument();
      expect(replace).toHaveBeenLastCalledWith("/acme/inbox");
    },
  );

  function renderWithActiveItem() {
    reset();
    layout.width = DESKTOP;
    listData.active = [item({ id: "inbox-a", issue_id: "issue-a" })];
    return render(<InboxPage />);
  }

  function renderWithOpenItem() {
    const view = renderWithActiveItem();
    fireEvent.click(screen.getByTestId("row"));
    return view;
  }

  describe("archive shortcut", () => {
    function pressArchiveKey(target: Element | Document = document) {
      fireEvent.keyDown(target, { key: "e" });
    }

    function typeArchiveKeyInto(element: Element) {
      document.body.appendChild(element);
      pressArchiveKey(element);
      element.remove();
    }

    it("archives the open notification", () => {
      renderWithOpenItem();
      pressArchiveKey();

      expect(archiveMutate).toHaveBeenCalledWith("inbox-a", expect.anything());
    });

    it("restores the open notification while reading the archive", () => {
      reset();
      layout.width = DESKTOP;
      searchParams = new URLSearchParams("view=archived");
      listData.archived = [
        item({ id: "archived-1", issue_id: "issue-9", archived: true }),
      ];

      render(<InboxPage />);
      fireEvent.click(screen.getByTestId("row"));
      pressArchiveKey();

      expect(unarchiveMutate).toHaveBeenCalledWith("archived-1", expect.anything());
      expect(archiveMutate).not.toHaveBeenCalled();
    });

    it("offers unarchive instead of archive in the issue detail header while reading the archive", () => {
      reset();
      layout.width = DESKTOP;
      searchParams = new URLSearchParams("view=archived");
      listData.archived = [
        item({ id: "archived-1", issue_id: "issue-9", archived: true }),
      ];

      render(<InboxPage />);
      fireEvent.click(screen.getByTestId("row"));

      const lastProps = issueDetailProps.at(-1);
      expect(lastProps?.onDone).toBeUndefined();
      const headerActions = lastProps?.headerActions;
      if (!isValidElement(headerActions)) throw new Error("Missing detail unarchive control");
      const controls = render(headerActions);
      fireEvent.click(controls.container.querySelector("button")!);
      controls.unmount();

      expect(unarchiveMutate).toHaveBeenCalledWith("archived-1", expect.anything());
      expect(archiveMutate).not.toHaveBeenCalled();
    });

    it("leaves the selection on the next notification", () => {
      reset();
      layout.width = DESKTOP;
      listData.active = [
        item({ id: "inbox-a", issue_id: "issue-a" }),
        item({ id: "inbox-b", issue_id: "issue-b" }),
      ];

      render(<InboxPage />);
      fireEvent.click(screen.getAllByTestId("row")[0]!);
      replace.mockClear();
      pressArchiveKey();

      expect(replace).toHaveBeenCalledWith("/acme/inbox?issue=issue-b");
    });

    it("does not fire while typing in an editable control", () => {
      renderWithOpenItem();

      typeArchiveKeyInto(document.createElement("input"));
      typeArchiveKeyInto(document.createElement("textarea"));
      const richText = document.createElement("div");
      richText.setAttribute("contenteditable", "true");
      typeArchiveKeyInto(richText);

      expect(archiveMutate).not.toHaveBeenCalled();
    });

    it("stands down while a dialog is open", () => {
      renderWithOpenItem();
      modalState.modal = "create-issue";
      pressArchiveKey();

      expect(archiveMutate).not.toHaveBeenCalled();
    });

    // Keypresses in portaled popups still reach the page listener, where `e`
    // is typeahead, not archive.
    it.each([
      ["menu", "menuitem"],
      ["dialog", "button"],
      ["listbox", "option"],
    ])("stands down while a portaled %s owns the keyboard", (layerRole, itemRole) => {
      renderWithOpenItem();

      const layer = document.createElement("div");
      layer.setAttribute("role", layerRole);
      const focused = document.createElement("div");
      focused.setAttribute("role", itemRole);
      layer.appendChild(focused);
      document.body.appendChild(layer);
      pressArchiveKey(focused);
      layer.remove();

      expect(archiveMutate).not.toHaveBeenCalled();
    });

    it("stands down while a modal layer holds the page inert", () => {
      // Base UI marks everything outside a modal popup `data-base-ui-inert`,
      // even when focus never left the page.
      const { container } = renderWithOpenItem();
      container.firstElementChild?.setAttribute("data-base-ui-inert", "");
      pressArchiveKey();

      expect(archiveMutate).not.toHaveBeenCalled();
    });

    it("ignores an auto-repeated key", () => {
      renderWithOpenItem();
      fireEvent.keyDown(document, { key: "e", repeat: true });

      expect(archiveMutate).not.toHaveBeenCalled();
    });

    it("ignores a press a nearer handler already consumed", () => {
      renderWithOpenItem();

      const consumer = document.createElement("button");
      consumer.addEventListener("keydown", (event) => event.preventDefault());
      document.body.appendChild(consumer);
      pressArchiveKey(consumer);
      consumer.remove();

      expect(archiveMutate).not.toHaveBeenCalled();
    });

    it("does nothing when no notification is open", () => {
      renderWithActiveItem();
      pressArchiveKey();

      expect(archiveMutate).not.toHaveBeenCalled();
    });
  });

  // Toasts live in the shared handlers, so every archive surface reports alike.
  describe("archive feedback", () => {
    type MutateOptions = {
      onSuccess?: () => void;
      onError?: (err: unknown) => void;
    };

    function settle(
      spy: typeof archiveMutate,
      outcome: "success" | "error",
      err: unknown = new Error("boom"),
    ) {
      const options = spy.mock.calls.at(-1)?.[1] as MutateOptions | undefined;
      act(() => {
        if (outcome === "success") options?.onSuccess?.();
        else options?.onError?.(err);
      });
    }

    it("confirms an archive from the row action", () => {
      renderWithActiveItem();
      act(() => rowActions?.onAction("inbox-a"));
      settle(archiveMutate, "success");

      expect(toast.success).toHaveBeenCalledTimes(1);
    });

    it("confirms an archive driven by the shortcut", () => {
      renderWithOpenItem();
      fireEvent.keyDown(document, { key: "e" });
      settle(archiveMutate, "success");

      expect(toast.success).toHaveBeenCalledTimes(1);
    });

    it("confirms a restore", () => {
      reset();
      layout.width = DESKTOP;
      searchParams = new URLSearchParams("view=archived");
      listData.archived = [
        item({ id: "archived-1", issue_id: "issue-9", archived: true }),
      ];

      render(<InboxPage />);
      act(() => rowActions?.onAction("archived-1"));
      settle(unarchiveMutate, "success");

      expect(toast.success).toHaveBeenCalledTimes(1);
    });

    it("reports a failed archive as a failure only", () => {
      renderWithActiveItem();
      act(() => rowActions?.onAction("inbox-a"));
      settle(archiveMutate, "error");

      expect(toast.error).toHaveBeenCalledTimes(1);
      expect(toast.success).not.toHaveBeenCalled();
    });
  });

  it("does not swallow a deep link to an issue that is not in the archive", () => {
    // ?view=archived&issue=X with an empty archive: the drain effect and the
    // unresolved-selection fallback both want to navigate. The fallback must
    // win, or the deep link silently lands on an empty inbox instead of X.
    reset();
    searchParams = new URLSearchParams("view=archived&issue=issue-404");
    listData.archived = [];

    render(<InboxPage />);

    expect(replace).toHaveBeenCalledWith("/acme/issues/issue-404");
    expect(replace).not.toHaveBeenCalledWith("/acme/inbox");
  });
});

it("keeps quick-create failure body and original input while offering diagnostics", () => {
  reset();
  listData.active = [item({ id: "business-failure", issue_id: null, type: "quick_create_failed", body: "CLI completed but no issue was created", details: { task_id: "task", original_prompt: "Create a synthetic issue" } })];
  render(<InboxPage />); fireEvent.click(screen.getByTestId("row"));
  expect(screen.getByText("CLI completed but no issue was created")).toBeVisible();
  expect(screen.getAllByText("Create a synthetic issue")).toHaveLength(2);
  expect(screen.getByTestId("failure-diagnostic")).toBeVisible();
});
it("keeps an unconfirmed quick-create neutral without a diagnosis disclosure", () => {
  reset();
  listData.active = [item({ id: "unconfirmed", issue_id: null, type: "quick_create_unconfirmed", body: "Check whether the issue exists before retrying", details: { task_id: "task", original_prompt: "Create an issue" } })];
  render(<InboxPage />); fireEvent.click(screen.getByTestId("row"));
  expect(screen.getByText("Check whether the issue exists before retrying")).toBeVisible();
  expect(screen.queryByTestId("failure-diagnostic")).toBeNull();
});


// Account entry rules are canonical in Core. These checks own panel wiring and
// processed-target retention while the URL keeps the user's explicit selection.
describe("account workspace panel", () => {
  const workspaceId = "11111111-1111-4111-8111-111111111111";
  const issueId = "22222222-2222-4222-8222-222222222222";
  const itemId = "33333333-3333-4333-8333-333333333333";
  const commentId = "44444444-4444-4444-8444-444444444444";
  const destination: AccountInboxDestination = { view: "inbox", source: "workspace", workspaceId,
    issueId, itemId, commentId, notificationId: null, windowPosition: null, inboxFilter: "unread" };
  const scope = { id: workspaceId, slug: "acme" };

  it("keeps the chosen detail after auto-read removes it from unread and archive removes its row", () => {
    reset(); layout.width = DESKTOP;
    listData.active = [item({ id: itemId, issue_id: issueId, workspace_id: workspaceId, read: false })];
    const panel = <InboxPage destination={destination} workspaceScope={scope} />;
    const view = render(panel);
    expect(markReadMutate).toHaveBeenCalledWith(itemId, expect.anything());
    expect(issueDetailProps.at(-1)).toMatchObject({ issueId, workspaceScope: scope, highlightCommentId: commentId });
    listData.active = [{ ...listData.active[0]!, read: true }];
    view.rerender(<InboxPage destination={{ ...destination }} workspaceScope={scope} />);
    expect(screen.queryAllByTestId("row")).toHaveLength(0);
    expect(issueDetailProps.at(-1)?.issueId).toBe(issueId);
    act(() => rowActions!.onAction(itemId));
    listData.active = [];
    view.rerender(<InboxPage destination={{ ...destination }} workspaceScope={scope} />);
    expect(issueDetailProps.at(-1)?.issueId).toBe(issueId);
    expect(replace).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it("pushes a selected row with its workspace, filter and exact comment anchor", () => {
    reset(); layout.width = DESKTOP;
    listData.active = [item({ id: itemId, issue_id: issueId, details: { comment_id: commentId } })];
    render(<InboxPage destination={{ ...destination, inboxFilter: "all", issueId: null, itemId: null, commentId: null }} workspaceScope={scope} />);
    fireEvent.click(screen.getByTestId("row"));
    expect(push).toHaveBeenCalledWith(`/account?view=inbox&source=workspace&workspace=${workspaceId}&filter=all&item=${itemId}&issue=${issueId}#comment-${commentId}`);
    expect(replace).not.toHaveBeenCalled();
  });

  it("bypasses saved filters without changing preferences and retains the URL target on restoration", () => {
    reset(); layout.width = DESKTOP;
    useInboxFilterStore.getState().toggleStatusFilter("workspace-1", "done");
    listData.active = [item({ id: itemId, issue_id: issueId, issue_status: "todo", read: false })];
    const saved = useInboxFilterStore.getState().filtersByWorkspace["workspace-1"];
    const view = render(<InboxPage destination={destination} workspaceScope={scope} bypassFilters onRestoreFilters={vi.fn()} />);
    expect(screen.getAllByTestId("row")).toHaveLength(1);
    view.rerender(<InboxPage destination={destination} workspaceScope={scope} />);
    expect(screen.queryAllByTestId("row")).toHaveLength(0);
    expect(useInboxFilterStore.getState().filtersByWorkspace["workspace-1"]).toBe(saved);
    expect(issueDetailProps.at(-1)?.issueId).toBe(issueId);
    expect(push).not.toHaveBeenCalled();
  });

  it("returns focus to the bulk actions button when dismissed with Escape", async () => {
    reset(); layout.width = DESKTOP;
    listData.active = [item({ id: itemId, issue_id: issueId, read: true })];
    const { default: userEvent } = await import("@testing-library/user-event");
    const user = userEvent.setup();
    render(<InboxPage destination={{ ...destination, inboxFilter: "all", issueId: null, itemId: null }} workspaceScope={scope} />);
    const bulk = screen.getByRole("button", { name: "menu.actions_aria" });
    bulk.focus();
    await user.keyboard("{Enter}");
    expect(await screen.findByRole("menu")).toBeVisible();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    await waitFor(() => expect(bulk).toHaveFocus());
  });
});
