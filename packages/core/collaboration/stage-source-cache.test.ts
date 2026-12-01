// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { ApiClient, ApiError, setApiInstance } from "../api";
import { collaborationScope, collaborationIssueAccessDenied } from "./access";
import { protectCollaborationStageSource, eraseCollaborationStageSource } from "./stage-source-cache";
import { stageIds } from "./stage-test-fixtures";
vi.mock("../auth", () => ({ useAuthStore: { getState: () => ({ user: { id: "00000000-0000-4000-8000-000000000203" } }) } }));
const clients: QueryClient[] = [];
afterEach(() => { clients.splice(0).forEach((c) => c.clear()); vi.restoreAllMocks(); });
it("C02 fences a late error before it can revoke otherwise-readable collaboration identity", async () => {
  setApiInstance(new ApiClient("https://server.example"));const client = new QueryClient();clients.push(client);
  const scope = collaborationScope(stageIds.product);
  let reject!: (error: Error) => void;
  const read = protectCollaborationStageSource(client, scope, stageIds.issue, stageIds.workspace, () => new Promise((_resolve, failure) => { reject = failure; }));
  const outcome = read.catch((error: unknown) => error);
  eraseCollaborationStageSource(client, scope, stageIds.workspace);
  reject(new ApiError("Denied", 404, "Not Found"));
  await expect(outcome).resolves.toMatchObject({ name: "AbortError" });
  expect(collaborationIssueAccessDenied(client, scope, stageIds.issue)).toBe(false);
});
