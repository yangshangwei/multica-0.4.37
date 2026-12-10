import { beforeEach, describe, expect, it, vi } from "vitest";
import { setCurrentWorkspace } from "../platform/workspace-storage";

const authState = vi.hoisted(() => ({
  status: "authenticated" as const,
  user: { id: "viewer-1" },
}));

vi.mock("../auth", () => ({
  useAuthStore: {
    getState: () => authState,
  },
}));

vi.mock("../api", () => ({
  api: {
    getBaseUrl: () => "https://example.test",
  },
}));

import {
  bindSelectionHostWorkspace,
  captureSelectionScope,
  isSelectionScopeCurrent,
  useSelectionActionStore,
} from "./runtime";

beforeEach(() => {
  setCurrentWorkspace(null, null);
  useSelectionActionStore.getState().reset();
});

describe("selection action runtime host workspace binding", () => {
  it("captures and invalidates scope using an explicit host workspace when no route workspace is active", () => {
    expect(captureSelectionScope("ws-1")).toBeNull();

    const unbindA = bindSelectionHostWorkspace("ws-1");
    const scopeA = captureSelectionScope("ws-1");
    expect(scopeA).toMatchObject({ workspaceId: "ws-1", viewerId: "viewer-1" });
    expect(isSelectionScopeCurrent(scopeA!)).toBe(true);
    expect(captureSelectionScope("ws-2")).toBeNull();

    const unbindB = bindSelectionHostWorkspace("ws-2");
    expect(isSelectionScopeCurrent(scopeA!)).toBe(false);
    const scopeB = captureSelectionScope("ws-2");
    expect(scopeB).toMatchObject({ workspaceId: "ws-2", viewerId: "viewer-1" });
    expect(isSelectionScopeCurrent(scopeB!)).toBe(true);

    // Stale cleanup from previous host must not clear the active binding.
    unbindA();
    expect(isSelectionScopeCurrent(scopeB!)).toBe(true);

    unbindB();
    expect(isSelectionScopeCurrent(scopeB!)).toBe(false);
    expect(captureSelectionScope("ws-2")).toBeNull();
  });

  it("prefers route workspace over explicit host binding and avoids resetting when route workspace takes over", () => {
    const unbind = bindSelectionHostWorkspace("ws-1");
    setCurrentWorkspace("space-1", "ws-1");
    const routeScope = captureSelectionScope("ws-1");
    expect(routeScope).not.toBeNull();
    expect(isSelectionScopeCurrent(routeScope!)).toBe(true);

    // Unmounting the account inbox host after navigating into the workspace route
    // must not invalidate the active route scope.
    unbind();
    expect(isSelectionScopeCurrent(routeScope!)).toBe(true);
  });
});
