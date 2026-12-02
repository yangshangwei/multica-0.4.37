import { afterEach, expect, it, vi } from "vitest";
import { screen, fireEvent } from "@testing-library/react";
import { consumePersonalWorkTransfer, newCollaborationDeliveryForm, preparePersonalWorkTransfer, readCollaborationDeliveryRecords, readPersonalWorkTransfers, saveCollaborationDeliveryRecord } from "@multica/core/collaboration";
import { renderWithI18n } from "../test/i18n";
import { PersonalWorkResultMerge } from "./personal-work-merge";
const id = "00000000-0000-4000-8000-000000000001";
const scope = { server: "test", userId: id, issueId: id };
const deliveryScope = { server: "test", userId: id, context: { kind: "issue" as const, issueId: id, sourceWorkspaceId: id } };
afterEach(() => { localStorage.clear(); });
it("preserves the original result until explicit append and never copies a source comment identity", () => {
  const form = { ...newCollaborationDeliveryForm(deliveryScope, "result"), content: "Original result", basis: "Original evidence", sourceCommentId: id };
  saveCollaborationDeliveryRecord(form);
  const proposal = preparePersonalWorkTransfer(scope, { kind: "delivery", target: { workspaceId: id, issueId: id }, result: "Selected fix", basis: "Selected tests" });
  const done = vi.fn();
  renderWithI18n(<PersonalWorkResultMerge proposal={proposal} form={form} locked={false} done={done} />);
  expect(readCollaborationDeliveryRecords(deliveryScope)[0]).toMatchObject({ content: "Original result", basis: "Original evidence" });
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(done).toHaveBeenCalledTimes(1);
  expect(readCollaborationDeliveryRecords(deliveryScope)[0]).toMatchObject({ content: "Original result", basis: "Original evidence" });
  expect(readPersonalWorkTransfers(scope)).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Confirm append" }));
  expect(readCollaborationDeliveryRecords(deliveryScope)[0]).toMatchObject({ content: "Original result\n\nSelected fix", basis: "Original evidence\n\nSelected tests", sourceCommentId: null });
  expect(readPersonalWorkTransfers(scope)).toHaveLength(0);
});
it("keeps a proposal pending while the original delivery is unresolved", () => {
  const form = newCollaborationDeliveryForm(deliveryScope, "result");
  const proposal = preparePersonalWorkTransfer(scope, { kind: "delivery", target: { workspaceId: id, issueId: id }, result: "Selected", basis: "Test" });
  renderWithI18n(<PersonalWorkResultMerge proposal={proposal} form={form} locked done={() => {}} />);
  expect(screen.getByRole("button", { name: "Confirm append" })).toBeDisabled();
  expect(readPersonalWorkTransfers(scope)).toHaveLength(1);
  consumePersonalWorkTransfer(proposal);
});

it("refreshes a changed durable draft for confirmation before appending", () => {
  const form = { ...newCollaborationDeliveryForm(deliveryScope, "result"), content: "Old draft" };
  saveCollaborationDeliveryRecord(form);
  const proposal = preparePersonalWorkTransfer(scope, { kind: "delivery", target: { workspaceId: id, issueId: id }, result: "Selected fix", basis: "" });
  renderWithI18n(<PersonalWorkResultMerge proposal={proposal} form={form} locked={false} done={() => {}} />);
  saveCollaborationDeliveryRecord({ ...form, content: "Changed in another tab" });
  fireEvent.click(screen.getByRole("button", { name: "Confirm append" }));
  expect(readCollaborationDeliveryRecords(deliveryScope)[0]).toMatchObject({ content: "Changed in another tab" });
  expect(screen.getByText("Changed in another tab")).toBeVisible();
  expect(readPersonalWorkTransfers(scope)).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Confirm append" }));
  expect(readCollaborationDeliveryRecords(deliveryScope)[0]).toMatchObject({ content: "Changed in another tab\n\nSelected fix" });
});
it("retires a pending transfer after reload without appending its already saved text twice", () => {
  const proposal = preparePersonalWorkTransfer(scope, { kind: "delivery", target: { workspaceId: id, issueId: id }, result: "Selected fix", basis: "" });
  const form = { ...newCollaborationDeliveryForm(deliveryScope, "result"), content: "Original\n\nSelected fix", personalWorkTransferIds: [proposal.transferId] };
  saveCollaborationDeliveryRecord(form);
  renderWithI18n(<PersonalWorkResultMerge proposal={proposal} form={form} locked={false} done={() => {}} />);
  fireEvent.click(screen.getByRole("button", { name: "Confirm append" }));
  expect(readCollaborationDeliveryRecords(deliveryScope)[0]).toMatchObject({ content: "Original\n\nSelected fix" });
  expect(readPersonalWorkTransfers(scope)).toHaveLength(0);
});
