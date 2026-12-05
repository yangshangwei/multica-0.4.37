// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { defaultStorage } from "../platform/storage";
import { useCollaborationDeliveryForm } from "./delivery-form";
import { clearCollaborationDeliveryDrafts, finishCollaborationDeliveryDraft, newCollaborationDeliveryForm, saveCollaborationDeliveryRecord } from "./delivery-draft";

const scope = { server: "https://server.example", userId: "00000000-0000-4000-8000-000000000001",
  context: { kind: "issue" as const, issueId: "00000000-0000-4000-8000-000000000002", sourceWorkspaceId: "00000000-0000-4000-8000-000000000003" } };
afterEach(() => { cleanup(); clearCollaborationDeliveryDrafts(defaultStorage); });

it("rotates a remounted form when the original request retires its consumed bundle", () => {
  const saved = { ...newCollaborationDeliveryForm(scope, "comment"), content: "Already delivered", selectedAttachmentIds: [scope.context.issueId] };
  saveCollaborationDeliveryRecord(saved);
  const { result } = renderHook(() => useCollaborationDeliveryForm(scope, "comment"));
  expect(result.current.form).toEqual(saved);

  act(() => { finishCollaborationDeliveryDraft(scope, saved.draftId); });

  expect(result.current.form.draftId).not.toBe(saved.draftId);
  expect(result.current.form.content).toBe("");
  expect(result.current.form.selectedAttachmentIds).toEqual([]);
});

it("preserves the reply parent with its draft across remounts and retires both after sending", () => {
  const first = renderHook(() => useCollaborationDeliveryForm(scope, "comment"));
  act(() => { first.result.current.update({ content: "Reply text", parentCommentId: scope.context.sourceWorkspaceId }); });
  first.unmount();
  const second = renderHook(() => useCollaborationDeliveryForm(scope, "comment"));
  expect(second.result.current.form).toMatchObject({ content: "Reply text", parentCommentId: scope.context.sourceWorkspaceId });
  act(() => { second.result.current.reset(); });
  expect(second.result.current.form.content).toBe("");
  expect(second.result.current.form.parentCommentId).toBeUndefined();
});

it("keeps result basis/source snapshot separate from the concurrently mounted discussion form", () => {
  const comment = renderHook(() => useCollaborationDeliveryForm(scope, "comment"));
  const result = renderHook(() => useCollaborationDeliveryForm(scope, "result"));
  act(() => { comment.result.current.update({ content: "Discussion" }); });
  act(() => { result.result.current.update({ content: "Formal result", basis: "Validated independently", sourceCommentId: scope.context.sourceWorkspaceId }); });
  result.unmount();
  const remounted = renderHook(() => useCollaborationDeliveryForm(scope, "result"));
  expect(remounted.result.current.form).toMatchObject({ content: "Formal result", basis: "Validated independently", sourceCommentId: scope.context.sourceWorkspaceId });
  expect(comment.result.current.form.content).toBe("Discussion");
  act(() => { remounted.result.current.reset(); });
  expect(comment.result.current.form.content).toBe("Discussion");
  expect(remounted.result.current.form).toMatchObject({ content: "", basis: "", sourceCommentId: null });
});

it("shares human comment edits without reviving retired execution fields", () => {
  const composer = renderHook(() => useCollaborationDeliveryForm(scope, "comment"));
  const second = renderHook(() => useCollaborationDeliveryForm(scope, "comment"));
  act(() => second.result.current.update({ content: "Existing discussion" }));
  expect(composer.result.current.form.content).toBe("Existing discussion");
  expect(composer.result.current.form).not.toHaveProperty("testSubject");
});

it("keeps ordinary discussion and two information threads separate across remount and retirement", () => {
  const firstId = "00000000-0000-4000-8000-000000000010";
  const secondId = "00000000-0000-4000-8000-000000000011";
  const first = renderHook(() => useCollaborationDeliveryForm(scope, "comment", { informationRequestId: firstId }));
  act(() => first.result.current.update({ content: "First answer", parentCommentId: scope.context.sourceWorkspaceId, selectedAttachmentIds: [firstId] }));
  const ordinary = renderHook(() => useCollaborationDeliveryForm(scope, "comment"));
  expect(ordinary.result.current.form.content).toBe("");
  act(() => ordinary.result.current.update({ content: "General discussion" }));
  const second = renderHook(() => useCollaborationDeliveryForm(scope, "comment", { informationRequestId: secondId }));
  act(() => second.result.current.update({ content: "Second answer", selectedAttachmentIds: [secondId] }));
  expect(new Set([first.result.current.form.draftId, ordinary.result.current.form.draftId, second.result.current.form.draftId]).size).toBe(3);
  first.unmount();
  const remounted = renderHook(() => useCollaborationDeliveryForm(scope, "comment", { informationRequestId: firstId }));
  expect(remounted.result.current.form).toMatchObject({ informationRequestId: firstId, content: "First answer", parentCommentId: scope.context.sourceWorkspaceId, selectedAttachmentIds: [firstId] });
  act(() => finishCollaborationDeliveryDraft(scope, remounted.result.current.form.draftId));
  expect(remounted.result.current.form).toMatchObject({ informationRequestId: firstId, content: "", selectedAttachmentIds: [] });
  expect(remounted.result.current.form.parentCommentId).toBeUndefined();
  expect(second.result.current.form).toMatchObject({ informationRequestId: secondId, content: "Second answer", selectedAttachmentIds: [secondId] });
  expect(ordinary.result.current.form.content).toBe("General discussion");
});

it("switches information targets without redirecting text or attachments", () => {
  const firstId = "00000000-0000-4000-8000-000000000010";
  const secondId = "00000000-0000-4000-8000-000000000011";
  const hook = renderHook(({ informationRequestId }: { informationRequestId: string | null }) =>
    useCollaborationDeliveryForm(scope, "comment", { informationRequestId }), { initialProps: { informationRequestId: firstId } });
  act(() => hook.result.current.update({ content: "Keep with first", selectedAttachmentIds: [firstId] }));
  hook.rerender({ informationRequestId: secondId });
  expect(hook.result.current.form).toMatchObject({ informationRequestId: secondId, content: "", selectedAttachmentIds: [] });
  act(() => hook.result.current.update({ content: "Keep with second" }));
  hook.rerender({ informationRequestId: firstId });
  expect(hook.result.current.form).toMatchObject({ informationRequestId: firstId, content: "Keep with first", selectedAttachmentIds: [firstId] });
});

it("limits persisted information bindings to comment forms with a real request UUID", () => {
  expect(() => newCollaborationDeliveryForm(scope, "result", { informationRequestId: scope.context.issueId })).toThrow();
  expect(() => newCollaborationDeliveryForm(scope, "comment", { informationRequestId: "00000000-0000-0000-0000-000000000000" })).toThrow();
  expect(() => newCollaborationDeliveryForm(scope, "comment", { informationRequestId: "invalid" })).toThrow();
});
