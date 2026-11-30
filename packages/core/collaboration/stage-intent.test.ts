// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { clearCollaborationDrafts, retainCollaborationDraftScope } from "./draft";
const saved = vi.hoisted(() => new Map<string, string>());
vi.mock("../platform/storage", () => ({ defaultStorage: {
  keys: () => [...saved.keys()], getItem: (key: string) => saved.get(key) ?? null,
  setItem: (key: string, value: string) => saved.set(key, value), removeItem: (key: string) => saved.delete(key),
} }));
afterEach(() => saved.clear());
const id = "00000000-0000-4000-8000-000000000001";
const scope = { server: "https://server.example", userId: id, issueId: id };
function legacy(userId = id, issueId = id) {
  const key = `multica_collaboration_stage:${encodeURIComponent(JSON.stringify([scope.server, userId, "issue", issueId]))}:${id}`;
  const input = { version: 1, scope: { server: scope.server, userId }, target: { kind: "issue", issueId },
    action: "create_proposal", requestId: id, bodyJSON: '{"private":"body"}', createdAt: 1 };
  saved.set(key, JSON.stringify(input));
  return key;
}
it("retains retired intents byte-for-byte while the original account remains active", () => {
  const key = legacy(); const bytes = saved.get(key);
  retainCollaborationDraftScope(scope);
  expect(saved.get(key)).toBe(bytes);
});
it("strips retired private input on issue access loss without pretending it was completed", () => {
  const key = legacy(); const other = legacy(id, "00000000-0000-4000-8000-000000000002");
  clearCollaborationDrafts(undefined, scope);
  expect(JSON.parse(saved.get(key)!)).toMatchObject({ recoveryOnly: true, requestId: id, action: "create_proposal" });
  expect(saved.get(key)).not.toContain("private");
  expect(saved.get(other)).toContain("private");
});
it("clears retired full and stripped inputs when the account changes or logs out", () => {
  legacy(); clearCollaborationDrafts(undefined, scope);
  const own = legacy("00000000-0000-4000-8000-000000000002");
  saved.set("unrelated", "kept");
  retainCollaborationDraftScope({ ...scope, userId: "00000000-0000-4000-8000-000000000002" });
  expect([...saved.keys()]).toEqual([own, "unrelated"]);
  clearCollaborationDrafts();
  expect([...saved.entries()]).toEqual([["unrelated", "kept"]]);
});
