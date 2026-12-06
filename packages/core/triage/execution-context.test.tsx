// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider, onlineManager } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { api, ApiError } from "../api";
import type { Agent, AgentRuntime, MemberWithUser, Project, Squad, TriageFields } from "../types";
import { workspaceKeys } from "../workspace/queries";
import { useTriageExecutionContext } from "./execution-context";

vi.mock("../auth", () => ({ useAuthStore: (selector: (state: {user:{id:string}}) => unknown) => selector({ user: { id: "user" } }) }));
vi.mock("../api", async (original) => ({
  ...await original<typeof import("../api")>(),
  api: {
    listAgents: vi.fn(), listSquads: vi.fn(), listRuntimes: vi.fn(), listMembers: vi.fn(),
    getProject: vi.fn(), listProjectResources: vi.fn(),
  },
}));

const member = { id: "membership", user_id: "user", workspace_id: "ws", role: "member", name: "Current user" } as MemberWithUser;
const agent = { id: "agent", workspace_id: "ws", name: "Agent", owner_id: "owner", archived_at: null, runtime_id: "runtime", runtime_bound: true, runtime_availability: "online", permission_mode: "public_to", invocation_targets: [{ target_type: "workspace", target_id: null }] } as Agent;
const squad = { id: "squad", workspace_id: "ws", name: "Squad", leader_id: "agent", archived_at: null } as Squad;
const runtime = { id: "runtime", workspace_id: "ws", owner_id: "owner", status: "online", name: "Machine" } as AgentRuntime;
const project = { id: "project", workspace_id: "ws", title: "Project", execution_squads: [{ state: "configured", squad_id: "squad" }] } as Project;
const selected: TriageFields = { project_id: "project", assignee_type: "agent", assignee_id: "agent" };
const clients: QueryClient[] = [];
function setup(fields: TriageFields = selected, enabled = true, configure?: (qc: QueryClient) => void) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  clients.push(qc);
  configure?.(qc);
  const wrapper = ({children}: {children:ReactNode}) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  return { qc, ...renderHook(({wsId, fields: value}) => useTriageExecutionContext(wsId, value, enabled), {initialProps: {wsId:"ws", fields}, wrapper}) };
}
beforeEach(() => {
  vi.mocked(api.listMembers).mockResolvedValue([member]);
  vi.mocked(api.listAgents).mockResolvedValue([agent]);
  vi.mocked(api.listSquads).mockResolvedValue([squad]);
  vi.mocked(api.listRuntimes).mockResolvedValue([runtime]);
  vi.mocked(api.getProject).mockResolvedValue(project);
  vi.mocked(api.listProjectResources).mockResolvedValue({ resources: [], total: 0 });
});
afterEach(() => { cleanup(); for (const qc of clients.splice(0)) qc.clear(); onlineManager.setOnline(true); vi.clearAllMocks(); });

describe("read-only triage execution context", () => {
  it("prechecks the first project squad before selection, independently of priority", async () => {
    const { result } = setup({ ...selected, assignee_type: "member", assignee_id: "user", priority: "none" });
    await waitFor(() => expect(result.current.proposal?.readiness).toBe("ready"));
    expect(result.current.canExecute).toBe(false);
    expect(result.current.selectedAssignment).toBe("valid");
    expect(result.current.projectCandidates).toMatchObject([{ type: "squad", id: "squad", isProjectDefault: true }]);
    expect(result.current.workspaceCandidates.map(row => row.type)).toEqual(["agent"]);
    expect(api.listSquads).toHaveBeenCalledWith(expect.objectContaining({ workspaceId: "ws" }));
    expect(api.listRuntimes).toHaveBeenCalledWith({ workspace_id: "ws" }, undefined, expect.objectContaining({ workspaceId: "ws" }));
  });
  it("does not replace an offline first project squad with a ready second one", async () => {
    vi.mocked(api.listRuntimes).mockResolvedValue([{ ...runtime, status: "offline" }]);
    vi.mocked(api.getProject).mockResolvedValue({ ...project, execution_squads: [{ state: "configured", squad_id: "squad" }, { state: "configured", squad_id: "second" }] });
    vi.mocked(api.listSquads).mockResolvedValue([squad, { ...squad, id: "second", leader_id: "second-agent" }]);
    vi.mocked(api.listAgents).mockResolvedValue([agent, { ...agent, id: "second-agent", runtime_id: "second-runtime" }]);
    const { result } = setup();
    await waitFor(() => expect(result.current.proposal?.readiness).toBe("runtime_unavailable"));
    expect(result.current.proposal?.squadId).toBe("squad");
    expect(result.current.projectCandidates.map(row => row.id)).toEqual(["squad", "second"]);
    expect(result.current.projectCandidates[1]?.runtimeReadiness).toBe("ready");
  });
  it.each(["offline", "unbound"])("keeps %s assignments legal for plain acceptance", async (mode) => {
    if (mode === "offline") vi.mocked(api.listRuntimes).mockResolvedValue([{ ...runtime, status: "offline" }]);
    else vi.mocked(api.listAgents).mockResolvedValue([{ ...agent, runtime_id: "", runtime_bound: false }]);
    const {result} = setup();
    await waitFor(() => expect(result.current.readiness).toBe("runtime_unavailable"));
    expect(result.current.selectedAssignment).toBe("valid");
    expect(result.current.workspaceCandidates[0]).toMatchObject({ assignment: "valid", runtimeReadiness: mode });
  });
  it("permits the owner's private hidden runtime using the current online projection", async () => {
    vi.mocked(api.listRuntimes).mockResolvedValue([]);
    const {result} = setup();
    await waitFor(() => expect(result.current.canExecute).toBe(true));
    expect(result.current.runtime).toBeUndefined();
    expect(result.current.agent?.runtime_availability).toBe("online");
  });
  it("does not apply full-roster health to a squad leader", async () => {
    vi.mocked(api.listAgents).mockResolvedValue([agent, { ...agent, id:"offline-member", runtime_id:"" }]);
    const {result} = setup({ ...selected, assignee_type:"squad", assignee_id:"squad" });
    await waitFor(() => expect(result.current.canExecute).toBe(true));
    expect(result.current.agent?.id).toBe("agent");
  });
  it("does not let a failed unrelated squad list block a selected agent", async () => {
    vi.mocked(api.listSquads).mockRejectedValue(new Error("unavailable"));
    const {result} = setup();
    await waitFor(() => expect(result.current.canExecute).toBe(true));
    expect(result.current.workspaceGroupState).toBe("check_failed");
    expect(result.current.workspaceCandidates).toMatchObject([{ type:"agent", assignment:"valid" }]);
  });
  it("keeps resource failure unknown and separate from plain acceptance", async () => {
    vi.mocked(api.listProjectResources).mockRejectedValue(new Error("unavailable"));
    const {result} = setup();
    await waitFor(() => expect(result.current.readiness).toBe("check_failed"));
    expect(result.current.selectedAssignment).toBe("valid");
    expect(result.current.projectAssignment).toBe("valid");
    expect(result.current.resourcesKnown).toBe(false);
  });
  it("blocks foreign-scope runtime data instead of treating it as a hidden runtime", async () => {
    vi.mocked(api.listRuntimes).mockResolvedValue([{ ...runtime, workspace_id:"other", id:"other-runtime" }]);
    const {result} = setup();
    await waitFor(() => expect(result.current.readiness).toBe("check_failed"));
    expect(result.current.runtime).toBeUndefined();
    expect(result.current.canExecute).toBe(false);
  });
  it("redacts cached details when member authority refresh fails", async () => {
    const {result,qc} = setup();
    await waitFor(() => expect(result.current.canExecute).toBe(true));
    vi.mocked(api.listMembers).mockRejectedValue(new Error("temporarily unavailable"));
    await act(async () => { await qc.refetchQueries({queryKey:workspaceKeys.members("ws")}); });
    await waitFor(() => expect(result.current.selectedAssignment).toBe("check_failed"));
    expect(result.current.canExecute).toBe(false);
    expect(result.current.agent).toBeUndefined();
    expect(result.current.workspaceCandidates).toEqual([]);
  });
  it("does not treat paused cached authority as ready", async () => {
    const {result,qc} = setup();
    await waitFor(() => expect(result.current.canExecute).toBe(true));
    act(() => { onlineManager.setOnline(false); void qc.refetchQueries({queryKey:workspaceKeys.members("ws")}); });
    await waitFor(() => expect(result.current.selectedAssignment).toBe("checking"));
    expect(result.current.canExecute).toBe(false);
  });
  it("does not treat placeholder agent data as current authorization", async () => {
    vi.mocked(api.listAgents).mockImplementation(() => new Promise(() => {}));
    const {result} = setup(selected, true, qc => qc.setQueryDefaults(workspaceKeys.agents("ws"), { placeholderData:[agent] }));
    await waitFor(() => expect(result.current.projectAssignment).toBe("valid"));
    expect(result.current.selectedAssignment).toBe("checking");
    expect(result.current.canExecute).toBe(false);
    expect(result.current.agent).toBeUndefined();
  });
  it("redacts inaccessible agents while keeping an explicit invalid selected identity", async () => {
    vi.mocked(api.listAgents).mockResolvedValue([{ ...agent, permission_mode:"private" }]);
    const {result} = setup();
    await waitFor(() => expect(result.current.selectedAssignment).toBe("invoke_denied"));
    expect(result.current.agent).toBeUndefined();
    expect(result.current.workspaceCandidates[0]).toMatchObject({ id:"agent", assignment:"invoke_denied", name:undefined });
  });
  it("keeps deleted or archived assignment invalid but permits an explicit clear", async () => {
    vi.mocked(api.listAgents).mockResolvedValue([{ ...agent, archived_at:"2026-12-06" }]);
    const {result,rerender} = setup();
    await waitFor(() => expect(result.current.selectedAssignment).toBe("unavailable"));
    rerender({wsId:"ws", fields:{...selected, assignee_type:null,assignee_id:null}});
    await waitFor(() => expect(result.current.selectedAssignment).toBe("valid"));
    expect(result.current.readiness).toBe("choose_executor");
  });
  it("blocks revoked project detail and does not retain its resources or default", async () => {
    vi.mocked(api.getProject).mockRejectedValue(new ApiError("Not found",404,"Not Found"));
    const {result} = setup();
    await waitFor(() => expect(result.current.projectAssignment).toBe("unavailable"));
    expect(result.current.proposal).toBeNull();
    expect(result.current.project).toBeUndefined();
    expect(result.current.resourcesKnown).toBe(false);
  });
  it("uses new workspace query identities and ignores late prior results", async () => {
    let finish!: (value: Agent[]) => void;
    vi.mocked(api.listAgents).mockImplementationOnce(() => new Promise(resolve => {finish=resolve;}));
    const {result,rerender} = setup();
    await waitFor(() => expect(api.listAgents).toHaveBeenCalled());
    vi.mocked(api.listMembers).mockResolvedValue([{...member,workspace_id:"other"}]);
    vi.mocked(api.listAgents).mockResolvedValue([{...agent,workspace_id:"other",name:"New workspace agent"}]);
    vi.mocked(api.listSquads).mockResolvedValue([]);
    vi.mocked(api.listRuntimes).mockResolvedValue([{...runtime,workspace_id:"other"}]);
    rerender({wsId:"other",fields:{assignee_type:"agent",assignee_id:"agent"}});
    await waitFor(() => expect(result.current.canExecute).toBe(true));
    await act(async () => {finish([agent]);});
    expect(result.current.agent?.name).toBe("New workspace agent");
  });
});
