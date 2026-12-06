"use client";

import { useQuery } from "@tanstack/react-query";
import { api, ApiError } from "../api";
import { useAuthStore } from "../auth";
import { isAgentRuntimeBound } from "../agents/runtime-binding";
import { canAssignAgentToIssue } from "../permissions/rules";
import { getProjectExecutionSquads } from "../projects/execution-squad";
import { projectDetailOptions } from "../projects/queries";
import { projectResourcesOptions } from "../projects/resource-queries";
import { withQueryAccessBoundary } from "../query-access";
import { runtimeListOptions } from "../runtimes/queries";
import { agentListOptions, memberListOptions, squadListOptions } from "../workspace/queries";
import type { Agent, AgentRuntime, MemberWithUser, Project, ProjectResource, Squad, TriageFields } from "../types";

export type TriageAssignmentReadiness = "valid" | "checking" | "check_failed" | "unavailable" | "invoke_denied";
export type TriageCandidateRuntimeReadiness = "ready" | "checking" | "check_failed" | "unbound" | "offline";
export type TriageCandidateGroupState = "ready" | "checking" | "check_failed";
export type ExecutionReadiness = "ready" | "checking" | "check_failed" | "choose_executor" | "executor_unavailable" | "invoke_denied" | "runtime_unavailable" | "project_unavailable" | "resource_unavailable";

export interface TriageExecutorCandidate {
  type: "agent" | "squad";
  id: string;
  name?: string;
  avatarUrl?: string | null;
  assignment: TriageAssignmentReadiness;
  runtimeReadiness: TriageCandidateRuntimeReadiness;
  isProjectDefault: boolean;
}

export interface TriageExecutionContext {
  projectCandidates: TriageExecutorCandidate[];
  workspaceCandidates: TriageExecutorCandidate[];
  projectGroupState: TriageCandidateGroupState;
  workspaceGroupState: TriageCandidateGroupState;
  retryProjectCandidates: () => void;
  retryWorkspaceCandidates: () => void;
  selectedAssignment: TriageAssignmentReadiness;
  projectAssignment: TriageAssignmentReadiness;
  members: MemberWithUser[];
  membersState: TriageCandidateGroupState;
  proposal: { projectId: string; squadId: string; readiness: ExecutionReadiness } | null;
  readiness: ExecutionReadiness;
  canExecute: boolean;
  agent?: Agent;
  squad?: Squad;
  runtime?: AgentRuntime;
  project?: Project;
  resources: ProjectResource[];
  resourcesKnown: boolean;
  hasProject: boolean;
  retry: () => void;
  isFetching: boolean;
}

type ReadQuery<T> = {
  data: T | undefined;
  isError: boolean;
  isSuccess: boolean;
  isPending: boolean;
  isPlaceholderData: boolean;
  fetchStatus: "fetching" | "paused" | "idle";
  error: unknown;
};

function queryState<T>(query: ReadQuery<T>, valid: (data: T) => boolean): TriageCandidateGroupState {
  if (query.isError || (query.data !== undefined && !valid(query.data))) return "check_failed";
  if (!query.isSuccess || query.isPending || query.isPlaceholderData || query.fetchStatus === "paused" || query.data === undefined) return "checking";
  return "ready";
}

function combinedState(...states: TriageCandidateGroupState[]): TriageCandidateGroupState {
  return states.includes("check_failed") ? "check_failed" : states.includes("checking") ? "checking" : "ready";
}

function referenceState(state: TriageCandidateGroupState, error: unknown): TriageAssignmentReadiness {
  if (error instanceof ApiError && [401, 403, 404].includes(error.status)) return "unavailable";
  return state === "ready" ? "valid" : state;
}

function validResource(resource: ProjectResource, wsId: string, projectId: string) {
  if (resource.workspace_id !== wsId || resource.project_id !== projectId) return false;
  const ref: Record<string, unknown> = { ...resource.resource_ref };
  switch (resource.resource_type) {
    case "github_repo": return typeof ref.url === "string" && ref.url.trim().length > 0;
    case "local_directory": return typeof ref.daemon_id === "string" && ref.daemon_id.trim().length > 0 &&
      typeof ref.local_path === "string" && ref.local_path.trim().length > 0 &&
      (ref.execution_mode === undefined || ref.execution_mode === "in_place" || ref.execution_mode === "worktree");
    default: return false;
  }
}

/** Candidate discovery and prospective/default checks share read-only Query data. */
export function useTriageExecutionContext(wsId: string, fields: TriageFields, enabled: boolean): TriageExecutionContext {
  const userId = useAuthStore(state => state.user?.id ?? null);
  const membersQuery = useQuery({ ...memberListOptions(wsId), enabled, staleTime: 15_000 });
  const agentsQuery = useQuery({
    ...agentListOptions(wsId), enabled, staleTime: 15_000,
    queryFn: withQueryAccessBoundary(({ signal }) => api.listAgents({ workspace_id: wsId, include_archived: true }, { workspaceId: wsId, signal })),
  });
  const squadsQuery = useQuery({
    ...squadListOptions(wsId), enabled, staleTime: 15_000,
    queryFn: withQueryAccessBoundary(({ signal }) => api.listSquads({ workspaceId: wsId, signal })),
  });
  const runtimesQuery = useQuery({
    ...runtimeListOptions(wsId), enabled, staleTime: 15_000,
    queryFn: withQueryAccessBoundary(({ signal }) => api.listRuntimes({ workspace_id: wsId }, undefined, { workspaceId: wsId, signal })),
    refetchInterval: enabled ? 15_000 : false,
  });
  const projectId = fields.project_id ?? "";
  const projectQuery = useQuery({ ...projectDetailOptions(wsId, projectId), enabled: enabled && !!projectId, staleTime: 15_000 });
  const resourcesQuery = useQuery({ ...projectResourcesOptions(wsId, projectId), enabled: enabled && !!projectId, staleTime: 15_000 });
  const scoped = (data: readonly { workspace_id: string }[]) => Array.isArray(data) && data.every(entry => entry.workspace_id === wsId);
  const membersState = queryState(membersQuery, scoped);
  const agentsState = queryState(agentsQuery, scoped);
  const squadsState = queryState(squadsQuery, scoped);
  const runtimesState = queryState(runtimesQuery, scoped);
  const projectState = projectId ? queryState(projectQuery, data => data?.id === projectId && data.workspace_id === wsId) : "ready";
  const resourcesState = projectId ? queryState(resourcesQuery, data => scoped(data) && data.every(entry => entry.project_id === projectId)) : "ready";
  const members = membersState === "ready" ? membersQuery.data ?? [] : [];
  const currentMember = userId ? members.find(member => member.user_id === userId) : undefined;
  const membership = membersState !== "ready" ? referenceState(membersState, membersQuery.error) : currentMember ? "valid" : "unavailable";
  const agents = agentsState === "ready" && membership === "valid" ? agentsQuery.data ?? [] : [];
  const squads = squadsState === "ready" && membership === "valid" ? squadsQuery.data ?? [] : [];
  const runtimes = runtimesState === "ready" && membership === "valid" ? runtimesQuery.data ?? [] : [];
  const project = projectId && projectState === "ready" && membership === "valid" ? projectQuery.data : undefined;
  const projectAssignment = !projectId ? "valid" : projectState !== "ready"
    ? referenceState(projectState, projectQuery.error) : project ? "valid" : "unavailable";
  const resourcesKnown = !projectId || (!!project && resourcesState === "ready");
  const resources = resourcesKnown && projectId ? resourcesQuery.data ?? [] : [];

  function target(type: TriageFields["assignee_type"], id: TriageFields["assignee_id"]) {
    let assignment: TriageAssignmentReadiness = membership;
    let squad: Squad | undefined;
    let agent: Agent | undefined;
    if (assignment === "valid") {
      if (!type && !id) assignment = "valid";
      else if (!type || !id) assignment = "unavailable";
      else if (type === "member") assignment = members.some(member => member.user_id === id) ? "valid" : "unavailable";
      else if (type === "agent" || type === "squad") {
        if (type === "squad") {
          squad = squads.find(entry => entry.id === id);
          assignment = squadsState !== "ready" ? referenceState(squadsState, squadsQuery.error) : !squad || squad.archived_at ? "unavailable" : "valid";
        }
        if (assignment === "valid") {
          agent = agents.find(entry => entry.id === (type === "squad" ? squad?.leader_id : id));
          assignment = agentsState !== "ready" ? referenceState(agentsState, agentsQuery.error) : !agent || agent.archived_at ? "unavailable" :
            canAssignAgentToIssue(agent, { userId, role: currentMember?.role ?? null }).allowed ? "valid" : "invoke_denied";
        }
      } else assignment = "unavailable";
    }
    if (assignment !== "valid") { squad = undefined; agent = undefined; }
    const runtime = agent ? runtimes.find(entry => entry.id === agent.runtime_id) : undefined;
    let runtimeReadiness: TriageCandidateRuntimeReadiness = "checking";
    if (agent) runtimeReadiness = !isAgentRuntimeBound(agent) ? "unbound" : runtimesState !== "ready" ? runtimesState :
      (runtime ? runtime.status === "online" && !!runtime.owner_id : agent.runtime_availability === "online") ? "ready" : "offline";
    return { assignment, agent, squad, runtime, runtimeReadiness };
  }

  function execution(targetValue: ReturnType<typeof target>, type: TriageFields["assignee_type"]): ExecutionReadiness {
    if (type !== "agent" && type !== "squad") return "choose_executor";
    switch (targetValue.assignment) {
      case "checking": case "check_failed": case "invoke_denied": return targetValue.assignment;
      case "unavailable": return "executor_unavailable";
      case "valid": break;
    }
    if (projectAssignment !== "valid") return projectAssignment === "checking" || projectAssignment === "check_failed" ? projectAssignment : "project_unavailable";
    if (targetValue.runtimeReadiness === "checking" || targetValue.runtimeReadiness === "check_failed") return targetValue.runtimeReadiness;
    if (targetValue.runtimeReadiness !== "ready") return "runtime_unavailable";
    if (resourcesState !== "ready") return resourcesState;
    if (projectId && resources.some(resource => !validResource(resource, wsId, projectId))) return "resource_unavailable";
    return "ready";
  }

  function candidate(type: "agent" | "squad", id: string, isProjectDefault = false): TriageExecutorCandidate {
    const value = target(type, id);
    const actor = type === "squad" ? value.squad : value.agent;
    return { type, id, name: actor?.name, avatarUrl: actor?.avatar_url, assignment: value.assignment, runtimeReadiness: value.runtimeReadiness, isProjectDefault };
  }

  const configured = project ? getProjectExecutionSquads(project) : [];
  const seen = new Set<string>();
  const projectCandidates: TriageExecutorCandidate[] = [];
  for (const [index, config] of configured.entries()) {
    if (!config.squad_id || seen.has(`squad:${config.squad_id}`)) continue;
    seen.add(`squad:${config.squad_id}`);
    projectCandidates.push(candidate("squad", config.squad_id, index === 0));
  }
  const workspaceCandidates: TriageExecutorCandidate[] = [];
  for (const value of squads) {
    if (!seen.has(`squad:${value.id}`)) { seen.add(`squad:${value.id}`); workspaceCandidates.push(candidate("squad", value.id)); }
  }
  for (const value of agents) {
    if (!seen.has(`agent:${value.id}`)) { seen.add(`agent:${value.id}`); workspaceCandidates.push(candidate("agent", value.id)); }
  }
  const selected = target(fields.assignee_type, fields.assignee_id);
  const readiness = execution(selected, fields.assignee_type);
  const first = configured[0];
  const proposal = first?.squad_id ? {
    projectId, squadId: first.squad_id,
    readiness: first.state === "configured" ? execution(target("squad", first.squad_id), "squad") : "executor_unavailable" as const,
  } : null;
  const candidateQueries = [membersQuery, agentsQuery, squadsQuery];
  const activeQueries = [membersQuery, agentsQuery, runtimesQuery,
    ...(fields.assignee_type === "squad" || proposal ? [squadsQuery] : []),
    ...(projectId ? [projectQuery, resourcesQuery] : []),
  ];
  const retryQueries = (queries: readonly { refetch: () => unknown }[]) => { for (const query of queries) void query.refetch(); };
  return {
    projectCandidates, workspaceCandidates,
    projectGroupState: projectId ? combinedState(projectState, membersState, agentsState, squadsState) : "ready",
    workspaceGroupState: combinedState(membersState, agentsState, squadsState),
    retryProjectCandidates: () => retryQueries([...candidateQueries, ...(projectId ? [projectQuery] : [])]),
    retryWorkspaceCandidates: () => retryQueries(candidateQueries),
    selectedAssignment: selected.assignment, projectAssignment,
    members: membership === "valid" ? members : [], membersState,
    proposal, readiness, canExecute: enabled && readiness === "ready",
    agent: selected.agent, squad: selected.squad, runtime: selected.runtime,
    project, resources, resourcesKnown, hasProject: !!projectId,
    retry: () => retryQueries(activeQueries),
    isFetching: activeQueries.some(query => query.isFetching),
  };
}
