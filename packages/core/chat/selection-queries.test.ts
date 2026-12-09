// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
const h = vi.hoisted(() => ({ get: vi.fn(), current: true, apiScope: "server:viewer" }));
vi.mock("../api", () => ({ api: { getChatSession: h.get, getSessionScope: () => h.apiScope } }));
vi.mock("../selection-actions", () => ({ isSelectionScopeCurrent: () => h.current }));
import { selectionChatSessionOptions } from "./selection-queries";
const scope = { server: "server", viewerId: "viewer", workspaceId: "workspace", generation: 0 };
const session = { id: "session", creator_id: "viewer", workspace_id: "workspace", status: "active", channel_source: null };
function fetch() { return new QueryClient().fetchQuery(selectionChatSessionOptions(scope, "session")); }
beforeEach(() => { vi.clearAllMocks(); h.current = true; h.apiScope = "server:viewer"; h.get.mockResolvedValue(session); });
describe("selection existing-chat destination", () => {
  it("uses the captured workspace header and validates the private conversation", async () => {
    expect(await fetch()).toEqual(session);
    expect(h.get).toHaveBeenCalledWith("session", expect.objectContaining({ workspaceId: "workspace" }));
  });
  it.each([{ id: "other" }, { workspace_id: "other" }, { creator_id: "other" }, { channel_source: "slack" }, { status: "archived" }])("rejects inaccessible or ineligible target %j", async (patch) => {
    h.get.mockResolvedValue({ ...session, ...patch }); expect(await fetch()).toBeNull();
  });
  it("rejects a stale response after the captured identity changes", async () => {
    h.get.mockImplementation(async () => { h.apiScope = "other"; return session; });
    await expect(fetch()).rejects.toMatchObject({ name: "AbortError" });
  });
});
