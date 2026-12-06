// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  assigneeFields,
  createExecutorSelection,
  transitionExecutorSelection,
  type TriageAssignee,
} from "./executor-selection";

const member: TriageAssignee = { type: "member", id: "member-1" };
const empty: TriageAssignee = { type: null, id: null };
const initial = (assignee: TriageAssignee = member) => createExecutorSelection({
  ...assigneeFields(assignee), project_id: "project-a", priority: "high",
});
const ready = { type: "default-ready", projectId: "project-a", projectEpoch: 0, squadId: "squad-a" } as const;

describe("triage executor selection", () => {
  it.each([member, empty])("applies a ready project default without changing task fields", (original) => {
    const next = transitionExecutorSelection(initial(original), ready, original);
    expect(next).toMatchObject({ fields: { assignee_type: "squad", assignee_id: "squad-a", priority: "high" }, source: { kind: "project-default", projectId: "project-a" } });
  });
  it.each(["agent", "squad"] as const)("preserves an original %s regardless of its readiness", (type) => {
    const original = { type, id: "original" };
    const state = initial(original);
    expect(transitionExecutorSelection(state, ready, original)).toBe(state);
  });
  it.each([{ type: "agent", id: "chosen" } as const, empty, member])("protects explicit selection, clearing and member restoration from late defaults", (assignee) => {
    const state = transitionExecutorSelection(initial(), { type: "user-select", assignee }, member);
    expect(transitionExecutorSelection(state, ready, member)).toBe(state);
    expect(state.fields).toMatchObject(assigneeFields(assignee));
    expect(state.source.kind).toBe("user");
  });
  it("does not replace an applied default after background order changes", () => {
    const state = transitionExecutorSelection(initial(), ready, member);
    expect(transitionExecutorSelection(state, { ...ready, squadId: "new-first" }, member)).toBe(state);
  });
  it("restores the original member when leaving a project-derived assignment", () => {
    const selected = transitionExecutorSelection(initial(), ready, member);
    const state = transitionExecutorSelection(selected, { type: "project-change", projectId: "project-b" }, member);
    expect(state).toMatchObject({ fields: { project_id: "project-b", ...assigneeFields(member) }, source: { kind: "initial" }, projectEpoch: 1 });
    expect(transitionExecutorSelection(state, ready, member)).toBe(state);
  });
  it("rejects an old A proposal after A to B to A and permits the current proposal", () => {
    let state = transitionExecutorSelection(initial(), { type: "project-change", projectId: "project-b" }, member);
    state = transitionExecutorSelection(state, { type: "project-change", projectId: "project-a" }, member);
    expect(transitionExecutorSelection(state, ready, member)).toBe(state);
    expect(transitionExecutorSelection(state, { ...ready, projectEpoch: 2 }, member).fields.assignee_id).toBe("squad-a");
  });
  it("retains manual AI and clear selections when the project changes", () => {
    for (const assignee of [{ type: "agent", id: "chosen" } as const, empty]) {
      const state = transitionExecutorSelection(initial(), { type: "user-select", assignee }, member);
      expect(transitionExecutorSelection(state, { type: "project-change", projectId: null }, member)).toMatchObject({ fields: { project_id: null, ...assigneeFields(assignee) }, source: { kind: "user" } });
    }
  });
  it("updates scheduling without changing selection provenance or baseline", () => {
    const state = transitionExecutorSelection(initial(), ready, member);
    const next = transitionExecutorSelection(state, { type: "fields-change", fields: { start_date: "2027-01-01", label_ids: ["label"] } }, member);
    expect(next.fields).toMatchObject({ assignee_type: "squad", assignee_id: "squad-a", start_date: "2027-01-01", label_ids: ["label"] });
    expect(next.source).toBe(state.source);
  });
  it("clears both identity fields and leaves same-project events unchanged", () => {
    const state = initial();
    expect(assigneeFields(empty)).toEqual({ assignee_type: null, assignee_id: null });
    expect(transitionExecutorSelection(state, { type: "project-change", projectId: "project-a" }, member)).toBe(state);
  });
});
