// @vitest-environment node
import { QueryClient } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { ApiError } from "../api/client";
import { failureDiagnosticKeys, failureDiagnosticOptions } from "./queries";
const read = vi.hoisted(() => vi.fn());
vi.mock("../api", async (original) => ({ ...await original<typeof import("../api")>(), getApi: () => ({ getSessionScope: () => "epoch", getBaseUrl: () => "https://server", getFailureDiagnostic: read }) }));
beforeEach(() => { read.mockReset(); });
it("isolates every source of identity", () => {
  const base = failureDiagnosticKeys.detail("server", "session", "viewer", "ws", "task");
  for (let i = 0; i < 5; i++) {
    const args: [string, string, string, string, string] = ["server", "session", "viewer", "ws", "task"];
    args[i] = "different";
    expect(failureDiagnosticKeys.detail(...args)).not.toEqual(base);
  }
});
it.each([401, 403, 404])("clears old diagnostic after %i, without a wider fallback", async (status) => {
  const client = new QueryClient();
  const options = failureDiagnosticOptions("viewer", "ws", "task");
  client.setQueryData([...options.queryKey], { diagnostic: "old secret" });
  read.mockRejectedValue(new ApiError("denied", status, "denied"));
  await expect(client.fetchQuery(options)).rejects.toThrow("denied");
  expect(client.getQueryData(options.queryKey)).toBeUndefined();
  expect(read).toHaveBeenCalledTimes(1);
  expect(read).toHaveBeenCalledWith("task", "ws", expect.any(AbortSignal));
  client.clear();
});
