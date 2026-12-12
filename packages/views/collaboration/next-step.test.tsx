import { expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { deriveCollaborationDetailState, parseCollaborationIssue, type CollaborationIssue } from "@multica/core/collaboration";
import { collaborationIssueFixture } from "@multica/core/collaboration/test-fixtures";
import { renderWithI18n } from "../test/i18n";
import { CollaborationNextStep } from "./next-step";

// Core owns stage/permission derivation; these assertions cover the guidance's role-specific meaning.
const viewerId = collaborationIssueFixture.handler.user_id;
const otherId = "00000000-0000-4000-8000-000000000002";
const issue = parseCollaborationIssue({ ...collaborationIssueFixture, creator: { ...collaborationIssueFixture.creator, user_id: otherId, name: "Alice" },
  status: "in_progress", status_category: "in_progress", write_context: { participant_epoch: "1", account_epoch: "1" },
  capabilities: { ...collaborationIssueFixture.capabilities, submit_acceptance: true } })!;
function show(value: CollaborationIssue, viewer = viewerId) {
  return <CollaborationNextStep issue={value} viewerId={viewer} state={deriveCollaborationDetailState(value, viewer)} />;
}
it("guides the external handler toward formal delivery and the observer toward the responsible person", () => {
  const { rerender } = renderWithI18n(show(issue));
  expect(screen.getByText(/formal result and basis for Alice/)).toBeVisible();
  rerender(show(issue, otherId));
  expect(screen.getByText(/Handler is handling this issue/)).toBeVisible();
  expect(screen.getByText(/expected delivery time/)).toBeVisible();
});
it("asks for a way to unblock ordinary blocked work without inventing an information request", () => {
  renderWithI18n(show({ ...issue, status: "blocked", status_category: "blocked" }, otherId), { locale: "zh-Hans" });
  expect(screen.getByText(/与 Handler 确认受阻原因/)).toBeVisible();
  expect(screen.queryByText(/补充信息/)).not.toBeInTheDocument();
});
it("does not invite submission when capability or write context is missing, including old clients", () => {
  const { rerender } = renderWithI18n(show({ ...issue, capabilities: { ...issue.capabilities, submit_acceptance: false } }));
  expect(screen.getByText(/Submitting or accepting a result is currently unavailable/)).toBeVisible();
  rerender(show({ ...issue, write_context: undefined }));
  expect(screen.queryByText(/then submit a formal result/)).not.toBeInTheDocument();
  expect(screen.getByText(/submission and acceptance depend on/)).toBeVisible();
  rerender(show({ ...issue, human_delivery_version: undefined }));
  expect(screen.queryByText(/then submit a formal result/)).not.toBeInTheDocument();
});
it("names the actual requester for an information reply, including a request from someone other than the creator", () => {
  const value = parseCollaborationIssue({ ...issue, current_information_request: { id: otherId, requester: { ...issue.handler, name: "Bob" }, recipient: issue.handler, note: "Need measurements", return_status: "in_progress", return_status_fallback: false, created_at: "2026-11-03T00:00:00Z" },
    capabilities: { ...issue.capabilities, return_information: true } })!;
  renderWithI18n(show(value));
  expect(screen.getByText(/Supply information to Bob/)).toBeVisible();
});
it("distinguishes waiting for the initiator from an actionable acceptance", () => {
  const author = issue.handler;
  const submission = { id: otherId, issue_id: issue.id, event_seq: "3", lifecycle_epoch: issue.lifecycle_epoch, author_user_id: author.user_id, author,
    created_at: "2026-11-03T00:00:00Z", result: "Done", basis: "Checked", attachment_ids: [], source_comment_id: null, evidence_state: "available" as const, decision: null };
  const value = { ...issue, status: "in_review", status_category: "in_review" as const, handler: issue.creator, delivery: { current: submission, latest: submission, has_history: true } };
  const { rerender } = renderWithI18n(show(value));
  expect(screen.getByText(/awaiting acceptance by Alice/)).toBeVisible();
  rerender(show(value, otherId));
  expect(screen.getByText(/Your acceptance is needed/)).toBeVisible();
  rerender(show({ ...value, capabilities: { ...value.capabilities, complete: false } }, otherId));
  expect(screen.queryByText(/Your acceptance is needed/)).not.toBeInTheDocument();
  expect(screen.queryByText(/awaiting acceptance by Alice/)).not.toBeInTheDocument();
  expect(screen.getByText(/Submitting or accepting a result is currently unavailable/)).toBeVisible();
});
it("aligns todo guidance with Start work and renders the Next step heading semantically", () => {
  const todoIssue = parseCollaborationIssue({ ...collaborationIssueFixture, creator: { ...collaborationIssueFixture.creator, user_id: otherId, name: "Alice" },
    status: "todo", status_category: "todo", write_context: { participant_epoch: "1", account_epoch: "1" },
    capabilities: { ...collaborationIssueFixture.capabilities, change_status: true, submit_acceptance: true, complete: false } })!;
  renderWithI18n(show(todoIssue));
  expect(screen.getByRole("heading", { level: 3, name: "Next step" })).toBeVisible();
  expect(screen.getByText(/click Start work to begin/i)).toBeVisible();
});
