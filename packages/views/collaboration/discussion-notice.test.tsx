import { expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithI18n } from "../test/i18n";
import { CollaborationDiscussionNotice } from "./discussion-notice";
it("qualifies partial counts and never reports a failed read as zero", () => {
  const summary = { count: 2, coverage: "partial" as const, onView: vi.fn() };
  const { rerender } = renderWithI18n(<CollaborationDiscussionNotice summary={summary} />);
  expect(screen.getByText("2 unresolved threads in loaded comments")).toBeVisible();
  rerender(<CollaborationDiscussionNotice summary={{ ...summary, count: 0, coverage: "unavailable" }} />);
  expect(screen.getByText(/unresolved count is unknown/)).toBeVisible();
  expect(screen.queryByText(/0 unresolved/)).not.toBeInTheDocument();
});
