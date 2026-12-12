// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { noopLogger } from "../logger";
import { setCurrentWorkspace } from "../platform/workspace-storage";
import { ApiClient } from "./client";
import { setSchemaLogger } from "./schema";

const input = { mode: "agent" as const, text: "邀请链接 7 天后失效。", title: "邀请成员" };
const criterion = { text: "链接有效期为 7 天", source: "7 天后失效" };
const draft = { title: "邀请成员", description: "支持邀请码链接。", criteria: [criterion] };

function respond(body: unknown, status = 200) {
  const request = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(body), {
    status, headers: { "Content-Type": "application/json" },
  }));
  vi.stubGlobal("fetch", request);
  return request;
}

afterEach(() => {
  vi.unstubAllGlobals();
  setSchemaLogger(noopLogger);
  setCurrentWorkspace(null, null);
});

describe("prepareIssueDraft", () => {
  const client = new ApiClient("https://api.test");
  const options = { workspaceId: "ws-one" };

  it("binds the current input to the captured workspace and cancellation signal", async () => {
    setCurrentWorkspace("other", "ws-other");
    const controller = new AbortController();
    const request = respond({ ...draft, future: true });
    const data = { ...input, extra: "private context" };
    await expect(client.prepareIssueDraft(data, { ...options, signal: controller.signal })).resolves.toEqual(draft);
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith("https://api.test/api/issues/prepare-draft", expect.objectContaining({
      method: "POST",
      headers: expect.objectContaining({ "X-Workspace-ID": "ws-one", "X-Workspace-Slug": "" }),
    }));
    expect(JSON.parse(String(request.mock.calls[0]?.[1]?.body))).toEqual(input);
    controller.abort("closed");
    expect(request.mock.calls[0]?.[1]?.signal?.reason).toBe("closed");
  });

  it("accepts an empty checklist and counts Unicode characters", async () => {
    const result = { ...draft, title: "😀".repeat(500), criteria: [] };
    respond(result);
    await expect(client.prepareIssueDraft({ text: input.text, mode: "manual" }, options)).resolves.toEqual(result);
  });

  it.each([
    null, {}, { ...draft, title: " " }, { ...draft, title: "first\nsecond" },
    { ...draft, description: " " }, { ...draft, description: "字".repeat(30001) },
    { ...draft, criteria: null }, { ...draft, criteria: Array(13).fill(criterion) },
    { ...draft, criteria: [{ ...criterion, source: "90 天" }] },
    { ...draft, criteria: [{ ...criterion, source: " " }] },
    { ...draft, criteria: [{ ...criterion, text: "a\nb" }] },
    { ...draft, criteria: [{ ...criterion, text: "字".repeat(501) }] },
  ])("rejects malformed or ungrounded drafts %#", async (body) => {
    respond(body);
    await expect(client.prepareIssueDraft(input, options)).rejects.toMatchObject({
      status: 502, body: { code: "ai_invalid_output" },
    });
  });

  it("redacts private diagnostics and preserves availability errors", async () => {
    const warn = vi.fn();
    setSchemaLogger({ ...noopLogger, warn });
    respond({ ...draft, description: { private: "private response" } });
    await expect(client.prepareIssueDraft(input, options)).rejects.toThrow();
    expect(warn).toHaveBeenCalled();
    expect(JSON.stringify(warn.mock.calls)).not.toContain("private response");
    respond({ error: "Unavailable", code: "ai_unavailable" }, 503);
    await expect(client.prepareIssueDraft(input, options)).rejects.toMatchObject({
      status: 503, body: { code: "ai_unavailable" },
    });
  });
});
