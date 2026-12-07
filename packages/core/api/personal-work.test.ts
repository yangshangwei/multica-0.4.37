// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClient } from "./client";
import { collaborationIssueFixture } from "../collaboration/test-fixtures";
import { PersonalWorkCreationInputSchema, PersonalWorkInputsCreationInputSchema, PersonalWorkSourceSchema, type PersonalWorkCreationInput } from "../collaboration/personal-work-schema";
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
const input: PersonalWorkCreationInput = { request_id: id(5), target_workspace_id: id(3), agent_id: id(6), title: "Confirmed", description: "Selected text", status: "backlog", priority: "none", allow_duplicate: false,
  expected_collaboration_revision: "1", expected_lifecycle_epoch: "1", expected_participant_epoch: "1", expected_account_epoch: "1" };
const available = { personal_work_issue_version: 1, state: "available", request_id: id(5), work_issue: { id: id(4), workspace_id: id(3), workspace_slug: "development", identifier: "DEV-142", title: "Confirmed" } };
afterEach(() => vi.unstubAllGlobals());

const expandedInput = { ...input, project_id: id(8), source_refs: [{ kind: "memory" as const, version: "7", sha256: "a".repeat(64) }] };
const sealed = { personal_work_issue_version: 1, personal_work_inputs_version: 1, state: "create", request_id: input.request_id, code: "source_unavailable",
  inputs_receipt: { version: 1, issue_id: id(1), request_id: input.request_id, outcome: "refused", code: "source_unavailable" } };
it("negotiates the independent inputs header and keeps the v1 body strict", async () => {
  expect(PersonalWorkCreationInputSchema.safeParse(expandedInput).success).toBe(false);
  expect(PersonalWorkInputsCreationInputSchema.safeParse(expandedInput).success).toBe(true);
  const result = { ...available, personal_work_inputs_version: 1, work_issue: { ...available.work_issue, project_id: id(8) },
    inputs_receipt: { ...sealed.inputs_receipt, outcome: "created", code: "work_issue_created" } };
  const fetcher = vi.fn().mockResolvedValueOnce(json({ ...collaborationIssueFixture, personal_work_issue_version: 1, personal_work_inputs_version: 1 }))
    .mockResolvedValueOnce(json({ human_delivery_version: 1 })).mockResolvedValueOnce(json(result, 201)); vi.stubGlobal("fetch", fetcher);
  expect(await new ApiClient("https://server.example").createPersonalWorkIssue(id(1), expandedInput, 1)).toEqual(result);
  const init = fetcher.mock.calls.at(-1)?.[1];
  expect(new Headers(init.headers).get("X-Multica-Personal-Work-Inputs-Version")).toBe("1");
  expect(JSON.parse(init.body)).toEqual(expandedInput);
});
it("never downgrades selected inputs on an old server", async () => {
  const fetcher = vi.fn().mockResolvedValue(json({ ...collaborationIssueFixture, personal_work_issue_version: 1 })); vi.stubGlobal("fetch", fetcher);
  await expect(new ApiClient("https://server.example").createPersonalWorkIssue(id(1), expandedInput, 1)).rejects.toMatchObject({ body: { code: "personal_work_inputs_upgrade_required" } });
  expect(fetcher).toHaveBeenCalledOnce();
});
it("recovers a sealed refusal through GET while ordinary create remains unknown", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(json(sealed)).mockResolvedValueOnce(json({ personal_work_issue_version: 1, state: "create" })); vi.stubGlobal("fetch", fetcher);
  const api = new ApiClient("https://server.example");
  expect(await api.getPersonalWorkCreation(id(1), input.request_id)).toEqual(sealed);
  expect(await api.getPersonalWorkCreation(id(1), input.request_id)).toBeNull();
  expect(fetcher.mock.calls.every(([, init]) => (init.method ?? "GET") === "GET")).toBe(true);
});
it.each([
  { ...sealed, inputs_receipt: { ...sealed.inputs_receipt, issue_id: id(9) } },
  { ...sealed, inputs_receipt: { ...sealed.inputs_receipt, request_id: id(9) } },
  { ...sealed, inputs_receipt: { ...sealed.inputs_receipt, code: "future_refusal" } },
  { ...sealed, code: "project_unavailable" },
])("rejects a mismatched or unknown sealed recovery", async (value) => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(value)));
  expect(await new ApiClient("https://server.example").getPersonalWorkCreation(id(1), input.request_id)).toBeNull();
});
it("does not treat an HTTP 202 with a plausible created receipt as committed", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(json({ ...collaborationIssueFixture, personal_work_issue_version: 1, personal_work_inputs_version: 1 }))
    .mockResolvedValueOnce(json({ human_delivery_version: 1 })).mockResolvedValueOnce(json({ ...available, personal_work_inputs_version: 1,
      inputs_receipt: { ...sealed.inputs_receipt, outcome: "created", code: "work_issue_created" } }, 202)); vi.stubGlobal("fetch", fetcher);
  await expect(new ApiClient("https://server.example").createPersonalWorkIssue(id(1), expandedInput, 1)).resolves.toBeNull();
});

it("accepts an authorized empty reverse lookup as a valid null response", async () => {
  expect(PersonalWorkSourceSchema.safeParse(null).success).toBe(true);
  const fetcher = vi.fn().mockResolvedValue(json(null)); vi.stubGlobal("fetch", fetcher);
  expect(await new ApiClient("https://server.example").getPersonalWorkSource(id(3), id(4))).toBeNull();
  expect(fetcher).toHaveBeenCalledOnce();
});

it.each([{ personal_work_issue_version: 2 }, { personal_work_issue_version: 1, collaboration_issue_id: "invalid", identifier: "COL-28" }])("rejects malformed reverse references without exposing them", async (value) => {
  expect(PersonalWorkSourceSchema.safeParse(value).success).toBe(false);
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(value)));
  expect(await new ApiClient("https://server.example").getPersonalWorkSource(id(3), id(4))).toBeNull();
});

it("validates Go UTF-8 limits and encoded JSON size before any request is sent", async () => {
  expect(PersonalWorkCreationInputSchema.safeParse({ ...input, title: "修".repeat(341) }).success).toBe(true);
  const oversized = [
    { ...input, title: "修".repeat(342) },
    { ...input, description: "😀".repeat(262145) },
    { ...input, description: "\u0001".repeat(400_000) },
  ];
  const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
  for (const value of oversized) await expect(new ApiClient("https://server.example").createPersonalWorkIssue(id(1), value)).rejects.toThrow();
  expect(fetcher).not.toHaveBeenCalled();
  expect(PersonalWorkCreationInputSchema.safeParse({ ...input, description: "a".repeat(1_048_576) }).success).toBe(true);
});

it.each([undefined, 0, 2, "1", true])("does not POST without personal capability %s; human contract remains usable", async (version) => {
  const fetcher = vi.fn().mockResolvedValue(json({ ...collaborationIssueFixture, personal_work_issue_version: version })); vi.stubGlobal("fetch", fetcher);
  await expect(new ApiClient("https://server.example").createPersonalWorkIssue(id(1), input)).rejects.toMatchObject({ body: { code: "personal_work_issue_upgrade_required" } });
  expect(fetcher).toHaveBeenCalledOnce();
});
it("sends only the confirmed strict input and parses the original receipt", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(json({ ...collaborationIssueFixture, personal_work_issue_version: 1 })).mockResolvedValueOnce(json({ human_delivery_version: 1 })).mockResolvedValueOnce(json(available, 201)); vi.stubGlobal("fetch", fetcher);
  const result = await new ApiClient("https://server.example").createPersonalWorkIssue(id(1), input);
  expect(result).toEqual(available);
  expect(JSON.parse(fetcher.mock.calls[2]?.[1].body)).toEqual(input);
});
it.each([
  { personal_work_issue_version: 1, state: "available", request_id: id(5) },
  { ...available, request_id: id(9) },
  { ...available, work_issue: { ...available.work_issue, workspace_id: 9 } },
  { ...available, state: "unknown" },
])("does not accept malformed or different recovery receipt", async (value) => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(value)));
  expect(await new ApiClient("https://server.example").getPersonalWorkCreation(id(1), id(5))).toBeNull();
});
it("treats absent original receipt as unknown and never POSTs during recovery", async () => {
  const fetcher = vi.fn().mockResolvedValue(json({ code: "not_found" }, 404)); vi.stubGlobal("fetch", fetcher);
  expect(await new ApiClient("https://server.example").getPersonalWorkCreation(id(1), id(5))).toBeNull();
  expect(fetcher.mock.calls[0]?.[1].method ?? "GET").toBe("GET");
});
it("reverse read and trigger preview use explicit workspace rather than active context", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(json({ personal_work_issue_version: 1, collaboration_issue_id: id(1), identifier: "COL-28" })).mockResolvedValueOnce(json({ triggers: [], total_count: 0 })); vi.stubGlobal("fetch", fetcher);
  const api = new ApiClient("https://server.example");
  expect(await api.getPersonalWorkSource(id(3), id(4))).toMatchObject({ collaboration_issue_id: id(1) });
  await api.previewIssueTrigger({ isCreate: true, status: "backlog" }, { workspaceId: id(3) });
  for (const [, init] of fetcher.mock.calls) expect(new Headers(init?.headers).get("X-Workspace-ID")).toBe(id(3));
});
it("refuses a write when credentials change during capability read", async () => {
  let finish!: (response: Response) => void;
  const fetcher = vi.fn().mockImplementation(() => new Promise<Response>((resolve) => { finish = resolve; })); vi.stubGlobal("fetch", fetcher);
  const api = new ApiClient("https://server.example"), pending = api.createPersonalWorkIssue(id(1), input);
  api.setToken("another-identity"); finish(json({ ...collaborationIssueFixture, personal_work_issue_version: 1 }));
  await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  expect(fetcher).toHaveBeenCalledOnce();
});

describe("confirmed creation previews", () => {
  const params = { isCreate: true, assigneeType: "agent" as const, assigneeId: id(6), status: "todo" };
  const options = { workspaceId: id(3), requireValidResult: true };
  const trigger = { issue_id: "", agent_id: id(6), source: "assignment", handoff_supported: false };
  const blocked = { issue_id: id(4), reason_code: "future_reason" };

  it.each([
    ["empty object", {}],
    ["null", null],
    ["missing count", { triggers: [] }],
    ["missing triggers", { total_count: 0 }],
    ["negative count", { triggers: [], total_count: -1 }],
    ["fractional count", { triggers: [trigger], total_count: 1.5 }],
    ["string count", { triggers: [], total_count: "0" }],
    ["null count", { triggers: [], total_count: null }],
    ["count exceeds length", { triggers: [], total_count: 1 }],
    ["count below length", { triggers: [trigger], total_count: 0 }],
    ["invalid collection", { triggers: {}, total_count: 0 }],
    ["null collection", { triggers: null, total_count: 0 }],
    ["invalid trigger", { triggers: [{}], total_count: 1 }],
    ["invalid trigger issue id", { triggers: [{ ...trigger, issue_id: 3 }], total_count: 1 }],
    ["invalid blocked collection", { triggers: [], total_count: 0, blocked: {} }],
    ["invalid blocked reason", { triggers: [], total_count: 0, blocked: [{ ...blocked, reason_code: 3 }] }],
    ["missing blocked identity", { triggers: [], total_count: 0, blocked: [{ reason_code: "future_reason" }] }],
    ["contradictory single creation", { triggers: [trigger], total_count: 1, blocked: [blocked] }],
  ])("rejects %s rather than confirming zero execution", async (_name, response) => {
    const fetcher = vi.fn().mockResolvedValue(json(response));
    vi.stubGlobal("fetch", fetcher);
    await expect(new ApiClient("https://server.example").previewIssueTrigger(params, options)).rejects.toThrow(/preview/i);
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it.each([
    { triggers: [], total_count: 0 },
    { triggers: [trigger], total_count: 1 },
    { triggers: [{ ...trigger, future_field: true }], total_count: 1, future_metadata: {} },
    { triggers: [], total_count: 0, blocked: [{ ...blocked, future_detail: "kept" }] },
  ])("accepts a complete preview without requiring a saved issue UUID", async (response) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(response)));
    expect(await new ApiClient("https://server.example").previewIssueTrigger(params, options)).toEqual(response);
  });

  it.each([{}, null, { triggers: "invalid" }])("preserves the legacy fallback without confirmation mode", async (response) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(response)));
    expect(await new ApiClient("https://server.example").previewIssueTrigger(params)).toMatchObject({ triggers: [], total_count: 0 });
  });

  it("keeps valid mixed batch results outside the single-creation contract", async () => {
    const response = { triggers: [trigger], total_count: 1, blocked: [blocked] };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(response)));
    expect(await new ApiClient("https://server.example").previewIssueTrigger({ issueIds: [id(4), id(7)] }, options)).toEqual(response);
  });

  it("propagates HTTP failure instead of confirming zero execution", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ error: "Unavailable" }, 503)));
    await expect(new ApiClient("https://server.example").previewIssueTrigger(params, options)).rejects.toMatchObject({ status: 503 });
  });

  it("forwards cancellation and only sends server preview fields", async () => {
    const controller = new AbortController();
    const fetcher = vi.fn().mockResolvedValue(json({ triggers: [], total_count: 0 }));
    vi.stubGlobal("fetch", fetcher);
    await new ApiClient("https://server.example").previewIssueTrigger(params, { ...options, signal: controller.signal });
    const init = fetcher.mock.calls[0]?.[1];
    expect(JSON.parse(init.body)).toEqual({ is_create: true, assignee_type: "agent", assignee_id: id(6), status: "todo" });
    expect(new Headers(init.headers).get("X-Workspace-ID")).toBe(id(3));
    expect(new Headers(init.headers).get("X-Workspace-Slug")).toBe("");
    expect(init.signal.aborted).toBe(false);
    controller.abort();
    expect(init.signal.aborted).toBe(true);
  });
});
