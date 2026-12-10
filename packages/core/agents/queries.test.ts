import { describe, expect, it, vi } from "vitest";

const snapshot = vi.hoisted(() => vi.fn(async () => []));

vi.mock("../api", () => ({ api: { getAgentTaskSnapshot: snapshot } }));

import { agentTaskSnapshotOptions } from "./queries";

describe("agent task snapshot query", () => {
  it("passes its workspace key to the API request", async () => {
    const workspaceId = "workspace-1";
    const signal = new AbortController().signal;
    const options = agentTaskSnapshotOptions(workspaceId);
    const queryFn = options.queryFn;
    if (typeof queryFn !== "function") throw new Error("Snapshot query function is required");

    await queryFn({ signal } as never);

    expect(options.queryKey).toContain(workspaceId);
    expect(snapshot).toHaveBeenCalledWith({ workspaceId, signal });
  });
});
