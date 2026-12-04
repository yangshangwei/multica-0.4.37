// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClient } from "./client";
import { withHumanDeliveryContract } from "../collaboration/test-server";
import { setCurrentWorkspace } from "../platform/workspace-storage";

const id = (value: number) => `00000000-0000-4000-8000-${String(value).padStart(12, "0")}`;
const empty = { protocol_version: 1, issue_id: id(1), collaboration_revision: "3", lifecycle_epoch: "1",
  state: "none", selected_handoff_id: null, request: null, response: null, accounts: [] };
const unavailable = { ...empty, state: "unavailable", selected_handoff_id: id(2) };
const response = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });
afterEach(() => { vi.unstubAllGlobals(); setCurrentWorkspace(null, null); });

describe("information exchange transport", () => {
  it("reads current/default without ambient workspace headers or a handoff selector", async () => {
    setCurrentWorkspace("ambient", id(9));
    const fetch = vi.fn().mockResolvedValue(response(empty));
    vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
    expect(await new ApiClient("https://server.example").getCollaborationInformationExchange(id(1))).toEqual(empty);
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe(`https://server.example/api/collaboration/issues/${id(1)}/information-exchange`);
    expect(new Headers(init.headers).has("X-Workspace-ID")).toBe(false);
    expect(new Headers(init.headers).has("X-Workspace-Slug")).toBe(false);
    expect(init.cache).toBe("no-store");
  });

  it("binds the exact requested handoff, issue and cancellation signal", async () => {
    const fetch = vi.fn().mockResolvedValue(response(unavailable));
    vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
    const controller = new AbortController();
    expect(await new ApiClient("https://server.example").getCollaborationInformationExchange(id(1), id(2), { signal: controller.signal })).toEqual(unavailable);
    const [url, init] = fetch.mock.calls[0]!;
    expect(new URL(url).searchParams.get("handoff_id")).toBe(id(2));
    expect(init.signal.aborted).toBe(false); controller.abort(); expect(init.signal.aborted).toBe(true);
  });

  it.each([
    { ...unavailable, issue_id: id(9) },
    { ...unavailable, selected_handoff_id: id(9) },
    empty,
    { ...unavailable, protocol_version: 2 },
    { ...unavailable, request: "PRIVATE_SENTINEL" },
    { ...unavailable, unexpected: "x".repeat(262_144) },
  ])("rejects wrong identities, malformed or oversized bodies", async (wire) => {
    vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn().mockResolvedValue(response(wire))));
    expect(await new ApiClient("https://server.example").getCollaborationInformationExchange(id(1), id(2))).toBeNull();
  });

  it("treats an old server's absent endpoint as unavailable", async () => {
    vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn().mockResolvedValue(new Response("404 page not found", { status: 404 }))));
    expect(await new ApiClient("https://server.example").getCollaborationInformationExchange(id(1))).toBeNull();
  });
});
