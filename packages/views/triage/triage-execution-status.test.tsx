import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { ApiError } from "@multica/core/api";
import en from "../locales/en/triage.json";
import { TriageExecutionStatus } from "./triage-history";

const state = vi.hoisted(() => ({
  userId: "actor-1",
  error: null as Error | null,
  status: "failed",
  executionError: "The runtime disconnected before startup",
  retry: vi.fn(),
  accept: vi.fn(),
}));
vi.mock("../i18n", () => ({
  useT: () => ({ t: (selector: (value: typeof en) => string) => selector(en) }),
}));
vi.mock("@multica/core/paths", () => ({ useWorkspacePaths: () => ({ issueDetail: (id: string) => `/acme/issues/${id}` }) }));
vi.mock("../navigation", () => ({ AppLink: (props: React.AnchorHTMLAttributes<HTMLAnchorElement>) => <a {...props} /> }));
vi.mock("@multica/core/permissions", () => ({
  useCurrentMember: () => ({ userId: state.userId }),
}));
vi.mock("@multica/core/triage", async (original) => ({
  ...(await original<typeof import("@multica/core/triage")>()),
  useRetryTriageExecution: () => ({ mutate: state.retry, isPending: false, isError: !!state.error, error: state.error }),
  useTriageAction: () => ({ mutate: state.accept }),
}));
vi.mock("@tanstack/react-query", async (original) => ({
  ...(await original<typeof import("@tanstack/react-query")>()),
  useQuery: () => ({
    data: {
      events: [
        {
          id: "accepted-action-1",
          actor_id: "actor-1",
          action: "accept_and_execute",
          execution_status: state.status,
          execution_error: state.executionError,
          after: { issue: { admission_status: "accepted" } },
        },
      ],
    },
  }),
}));
beforeEach(() => {
  state.userId = "actor-1";
  state.error = null;
  state.status = "failed";
  state.executionError = "The runtime disconnected before startup";
  vi.clearAllMocks();
});
it("keeps accepted-with-failed-start visible and retries the original action without accepting again", () => {
  render(<TriageExecutionStatus wsId="ws" issueId="issue-1" />);
  expect(screen.getByRole("status")).toHaveTextContent(en.execution_failed);
  expect(
    screen.getByText("The runtime disconnected before startup"),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: en.retry_execution }));
  expect(state.retry).toHaveBeenCalledExactlyOnceWith("accepted-action-1", expect.objectContaining({ onSettled: expect.any(Function) }));
  expect(state.accept).not.toHaveBeenCalled();
  expect(
    screen.queryByRole("button", { name: en.accept }),
  ).not.toBeInTheDocument();
});
it("shows the accepted result and failure reason to another member without offering an unauthorized retry", () => {
  state.userId = "other-member";
  render(<TriageExecutionStatus wsId="ws" issueId="issue-1" />);
  expect(screen.getByRole("status")).toHaveTextContent(en.execution_failed);
  expect(
    screen.getByText("The runtime disconnected before startup"),
  ).toBeVisible();
  expect(
    screen.queryByRole("button", { name: en.retry_execution }),
  ).not.toBeInTheDocument();
  expect(state.retry).not.toHaveBeenCalled();
  expect(state.accept).not.toHaveBeenCalled();
});

it("keeps accepted state and directs changed context to the formal task without another retry", () => {
  state.error = new ApiError("execution assignment or context changed; make a fresh explicit run decision", 409, "Conflict");
  render(<TriageExecutionStatus wsId="ws" issueId="issue-1" />);
  expect(screen.getByRole("status")).toHaveTextContent(en.execution_failed);
  expect(screen.getByText(en.execution_context_changed)).toBeVisible();
  expect(screen.getByRole("link", { name: en.open_task })).toHaveAttribute("href", "/acme/issues/issue-1");
  expect(screen.queryByRole("button", { name: en.retry_execution })).not.toBeInTheDocument();
  expect(state.accept).not.toHaveBeenCalled();
});
it("announces the queued receipt without offering another execution retry", () => {
  state.status = "queued";
  render(<TriageExecutionStatus wsId="ws" issueId="issue-1" />);
  expect(screen.getByRole("status")).toHaveTextContent(en.execution_queued);
  expect(screen.queryByRole("button", { name: en.retry_execution })).not.toBeInTheDocument();
});

it("restores the formal-task exit from a persisted context conflict after reopening history", () => {
  state.executionError = "execution assignment or context changed; make a fresh explicit run decision";
  const first = render(<TriageExecutionStatus wsId="ws" issueId="issue-1" />);
  expect(screen.getByText(en.execution_context_changed)).toBeVisible();
  expect(screen.queryByRole("button", { name: en.retry_execution })).not.toBeInTheDocument();
  first.unmount();
  render(<TriageExecutionStatus wsId="ws" issueId="issue-1" />);
  expect(screen.getByRole("link", { name: en.open_task })).toHaveAttribute("href", "/acme/issues/issue-1");
  expect(screen.queryByRole("button", { name: en.retry_execution })).not.toBeInTheDocument();
  expect(state.retry).not.toHaveBeenCalled();
});
