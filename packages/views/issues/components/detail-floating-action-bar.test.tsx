import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import type { Issue, IssueReminder } from "@multica/core/types";
import { DetailFloatingActionBar } from "./detail-floating-action-bar";

vi.mock("../../i18n", () => ({
  useT: () => ({
    t: (selector: (s: unknown) => string) => {
      const proxy: unknown = new Proxy(
        {},
        {
          get(_target, prop: string) {
            return new Proxy(() => prop, {
              get(_t2, p2: string) {
                return `${prop}.${p2}`;
              },
            });
          },
        },
      );
      return String(selector(proxy));
    },
    i18n: { language: "en" },
  }),
}));

vi.mock("@multica/core/hooks", () => ({
  useWorkspaceId: () => "ws-1",
}));
vi.mock("@multica/core/issue-statuses/hooks", () => ({
  useIssueStatuses: () => ({
    categoryOf: (status: string) => status,
    colorOf: () => undefined,
  }),
}));
vi.mock("@multica/core/workspace/hooks", () => ({
  useActorName: () => ({
    getActorName: () => "cc-worker",
  }),
}));
vi.mock("../utils/status-label", () => ({
  useStatusLabel: () => (status: string) => status,
}));
vi.mock("./pickers/status-picker", () => ({
  StatusPicker: ({ triggerRender }: { triggerRender: React.ReactElement }) => triggerRender,
}));
vi.mock("../../modals/manual-create-assignee-picker", () => ({
  ManualCreateAssigneePicker: ({
    triggerRender,
    trigger,
  }: {
    triggerRender: React.ReactElement<{ children?: React.ReactNode }>;
    trigger?: React.ReactNode;
  }) => (
    <button type="button" {...triggerRender.props}>
      {trigger}
    </button>
  ),
}));
vi.mock("../../common/actor-avatar", () => ({
  ActorAvatar: () => <span data-testid="actor-avatar" />,
}));

function makeIssue(overrides: Partial<Issue> = {}): Issue {
  return {
    id: "issue-1",
    workspace_id: "ws-1",
    identifier: "MUL-101",
    number: 101,
    title: "Test task",
    description: null,
    status: "in_review",
    status_category: "in_review",
    priority: "medium",
    assignee_type: "agent",
    assignee_id: "agent-1",
    creator_type: "member",
    creator_id: "user-1",
    parent_issue_id: null,
    project_id: null,
    position: 0,
    stage: null,
    start_date: null,
    due_date: null,
    metadata: {},
    properties: {},
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

describe("DetailFloatingActionBar", () => {
  it("renders ordinary issue controls and triggers reminder & mark done", () => {
    const onUpdateField = vi.fn();
    const onOpenReminder = vi.fn();

    render(
      <DetailFloatingActionBar
        issue={makeIssue()}
        executionAllowed
        onUpdateField={onUpdateField}
        onOpenReminder={onOpenReminder}
      />,
    );

    const reminderBtn = screen.getByTestId("issue-floating-reminder-button");
    fireEvent.click(reminderBtn);
    expect(onOpenReminder).toHaveBeenCalledTimes(1);

    const doneBtn = screen.getByTestId("issue-floating-mark-done-button");
    fireEvent.click(doneBtn);
    expect(onUpdateField).toHaveBeenCalledWith({ status: "done" });
  });

  it("shows due reminder label and reopen button for completed issue", () => {
    const onUpdateField = vi.fn();
    const dueReminder: IssueReminder = {
      id: "rem-1",
      workspace_id: "ws-1",
      user_id: "user-1",
      issue_id: "issue-1",
      remind_at: "2026-12-09T09:00:00Z",
      reminded_at: "2026-12-09T09:00:05Z",
      created_at: "2026-12-08T00:00:00Z",
      updated_at: "2026-12-09T09:00:05Z",
    };

    render(
      <DetailFloatingActionBar
        issue={makeIssue({ status: "done", status_category: "done" })}
        executionAllowed
        reminder={dueReminder}
        onUpdateField={onUpdateField}
        onOpenReminder={vi.fn()}
      />,
    );

    expect(screen.getByTestId("issue-floating-reminder-button")).toHaveTextContent(
      /reminder\.due_label/,
    );
    const reopenBtn = screen.getByTestId("issue-floating-reopen-button");
    fireEvent.click(reopenBtn);
    expect(onUpdateField).toHaveBeenCalledWith({ status: "todo" });
  });

  it("keeps personal reminder available when executionAllowed is false", () => {
    render(
      <DetailFloatingActionBar
        issue={makeIssue()}
        executionAllowed={false}
        onUpdateField={vi.fn()}
        onOpenReminder={vi.fn()}
      />,
    );

    expect(screen.getByTestId("issue-floating-reminder-button")).toBeInTheDocument();
    expect(screen.queryByTestId("issue-floating-mark-done-button")).not.toBeInTheDocument();
  });

  it("renders inbox snooze & archive controls when inboxControls is passed", () => {
    const onSnooze = vi.fn();
    const onArchiveToggle = vi.fn();

    render(
      <DetailFloatingActionBar
        issue={makeIssue()}
        executionAllowed
        onUpdateField={vi.fn()}
        inboxControls={{
          isArchived: false,
          isSnoozed: false,
          isRead: true,
          isPinned: false,
          onSnooze,
          onArchiveToggle,
          onReadToggle: vi.fn(),
        }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /snooze\.action/ }));
    expect(onSnooze).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /context_menu\.archive/ }));
    expect(onArchiveToggle).toHaveBeenCalledTimes(1);
  });
});
