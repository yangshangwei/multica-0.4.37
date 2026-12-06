import type { TriageFields } from "../types/triage";

export type TriageAssignee =
  | { type: "member" | "agent" | "squad"; id: string }
  | { type: null; id: null };

export type SelectionSource =
  | { kind: "initial" }
  | { kind: "project-default"; projectId: string }
  | { kind: "user" };

export interface ExecutorSelection {
  fields: TriageFields;
  source: SelectionSource;
  projectEpoch: number;
}

export type ExecutorSelectionEvent =
  | { type: "user-select"; assignee: TriageAssignee }
  | { type: "project-change"; projectId: string | null }
  | { type: "fields-change"; fields: Omit<TriageFields, "assignee_type" | "assignee_id" | "project_id"> }
  | { type: "default-ready"; projectId: string; projectEpoch: number; squadId: string };

export function assigneeFields(assignee: TriageAssignee): Pick<TriageFields, "assignee_type" | "assignee_id"> {
  return { assignee_type: assignee.type, assignee_id: assignee.id };
}

export function createExecutorSelection(fields: TriageFields): ExecutorSelection {
  return { fields, source: { kind: "initial" }, projectEpoch: 0 };
}

/** The draft owns one identity pair. Defaults can only amend its initial state. */
export function transitionExecutorSelection(
  state: ExecutorSelection,
  event: ExecutorSelectionEvent,
  initial: TriageAssignee,
): ExecutorSelection {
  switch (event.type) {
    case "user-select":
      return { ...state, fields: { ...state.fields, ...assigneeFields(event.assignee) }, source: { kind: "user" } };
    case "fields-change":
      return { ...state, fields: { ...state.fields, ...event.fields } };
    case "project-change":
      if ((state.fields.project_id ?? null) === event.projectId) return state;
      return {
        fields: {
          ...state.fields,
          ...(state.source.kind === "project-default" ? assigneeFields(initial) : {}),
          project_id: event.projectId,
        },
        source: state.source.kind === "project-default" ? { kind: "initial" } : state.source,
        projectEpoch: state.projectEpoch + 1,
      };
    case "default-ready":
      if (
        state.source.kind !== "initial" ||
        initial.type === "agent" || initial.type === "squad" ||
        state.fields.assignee_type === "agent" || state.fields.assignee_type === "squad" ||
        state.fields.project_id !== event.projectId || state.projectEpoch !== event.projectEpoch ||
        !event.squadId
      ) return state;
      return {
        ...state,
        fields: { ...state.fields, assignee_type: "squad", assignee_id: event.squadId },
        source: { kind: "project-default", projectId: event.projectId },
      };
  }
}
