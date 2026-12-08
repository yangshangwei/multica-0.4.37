import { createHash, randomUUID } from "node:crypto";
import type pg from "pg";
import { expect } from "@playwright/test";
import type { CollaborationIssue, CollaborationKnowledgeDetail } from "@multica/core/collaboration";
import type { TestApiClient } from "../fixtures";

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

/** Human resources use their public API; only the explicitly labelled retained
 * execution document is synthetic. No daemon or model runs in this fixture. */
export async function prepareHandoffKnowledgeHistory(client: TestApiClient, db: pg.Client, scope: {
  workspaceId: string; actorId: string; runtimeId: string; agentId: string; marker: string;
  historyKind?: "superseded" | "expiring";
}) {
  const source = await client.requestJSON<CollaborationIssue>("/api/collaboration/issues", { method: "POST", headers: { "Idempotency-Key": randomUUID() }, body: {
    source_workspace_id: scope.workspaceId, handler_user_id: scope.actorId, title: `History source ${scope.marker}`, description: "Controlled historical projection fixture.", attachment_ids: [],
  } });
  const sourceRoot = `/api/collaboration/issues/${source.id}`;
  const sourceText = `Historical source material ${scope.marker}`;
  await client.requestJSON(`${sourceRoot}/memory`, { method: "PUT", headers: { "Idempotency-Key": randomUUID() }, body: { expected_version: "0", content: sourceText } });
  const issue = await client.createIssue(`Controlled knowledge record ${scope.marker}`, { status: "backlog", parent_issue_id: source.id });
  // Start the short lease only after unrelated resource setup has completed.
  // Never update immutable expiry columns to force this boundary.
  const expiresAt = scope.historyKind === "expiring"
    ? new Date((await db.query<{ expiry: Date }>("SELECT clock_timestamp() + interval '12 seconds' AS expiry")).rows[0]!.expiry).toISOString()
    : null;
  async function propose(summary: string, supersedes: string | null, expiry: string | null = null) {
    const candidateId = randomUUID();
    await client.requestJSON(`${sourceRoot}/knowledge-candidates`, { method: "POST", body: {
      protocol_version: 1, candidate_id: candidateId, request_id: randomUUID(), summary, content: `Versioned conclusion: ${summary}`,
      target: { kind: "workspace", workspace_id: scope.workspaceId }, sources: [{ kind: "memory", issue_id: source.id, version: "1", sha256: sha256(sourceText) }],
      evidence: [], applicability: { surfaces: ["issue"] }, expires_at: expiry, supersedes_candidate_id: supersedes, derived_from_candidate_id: null,
    } });
    const detail = await client.requestJSON<CollaborationKnowledgeDetail>(`/api/collaboration/knowledge-candidates/${candidateId}`);
    const candidate = detail.candidate;
    if (candidate.availability !== "available") throw new Error("History fixture requires readable exact candidate");
    await client.requestJSON(`/api/collaboration/knowledge-candidates/${candidateId}/approve`, { method: "POST", body: {
      protocol_version: 1, request_id: randomUUID(), expected_version: candidate.version, expected_state_revision: candidate.state_revision, expected_content_sha256: candidate.content_sha256,
    } });
    return candidate;
  }
  const original = await propose(`Exact old conclusion ${scope.marker}`, null, expiresAt);
  const latest = expiresAt === null ? await propose(`New conclusion must not replace history ${scope.marker}`, original.candidate_id) : null;
  const taskId = randomUUID();
  const session = { provider: "claude", runtime_id: scope.runtimeId, agent_id: scope.agentId, configuration_id: "controlled-history", scope_kind: "issue", scope_id: issue.id, generation: randomUUID() };
  const manifest = { protocol_version: 1, entries: [{ candidate_id: original.candidate_id, version: original.version, content_sha256: original.content_sha256,
    source_issue_id: source.id, target: { kind: "workspace", workspace_id: scope.workspaceId } }] };
  const preparedId = randomUUID(), invocation = "c".repeat(64), nonce = randomUUID();
  const at = new Date().toISOString();
  const observation = { protocol_version: 1, prepare_id: preparedId, claim_generation: "1", dispatched_at: at, attempt_seq: 1, attempt_nonce: nonce };
  const claim = {
    phase: "disclosed", daemon_id: "controlled-history-daemon", runtime_owner_user_id: scope.actorId, configuration_digest: "d".repeat(64),
    descriptor: { protocol_version: 1, task_id: taskId, runtime_id: scope.runtimeId, claim_generation: "1", dispatched_at: at, provider: "claude", mode: "local", configuration_id: "controlled-history", preparation_required: true, session },
    prepared: { id: preparedId, request_id: randomUUID(), request_hash: "b".repeat(64), invocation_fingerprint: invocation, manifest, manifest_sha256: sha256(JSON.stringify(manifest)), targets: [], disclosed_at: at },
    attempts: [{ request_id: randomUUID(), request_hash: "e".repeat(64), authorization: { invocation_fingerprint: invocation, protocol_version: 1, prepare_id: preparedId, attempt_seq: 1, attempt_nonce: nonce,
      manifest_sha256: sha256(JSON.stringify(manifest)), prompt_sha256: "f".repeat(64), session },
    observations: [
      { ...observation, request_id: randomUUID(), kind: "started", process_instance_id: "controlled-private-process", process_id: 12345 },
      { ...observation, request_id: randomUUID(), kind: "native_session", native_session_id: "controlled-private-native", source: "system" },
      { ...observation, request_id: randomUUID(), kind: "terminated", termination_kind: "managed_launch_ended", wait_observed: true },
    ], bound_session_id: "controlled-private-native", started: true, terminated: true, refused: false }],
  };
  const record = { version: 1, scope_kind: "issue", scope_id: issue.id, claims: [claim] };
  await db.query(`INSERT INTO agent_task_queue (id,agent_id,runtime_id,issue_id,status,created_at,started_at,completed_at,knowledge_context_version,knowledge_delivery)
    VALUES ($1,$2,$3,$4,'completed',now()-interval '1 minute',now()-interval '1 minute',now(),1,$5)`, [taskId, scope.agentId, scope.runtimeId, issue.id, JSON.stringify(record)]);
  const endpoint = `/api/issues/${issue.id}/tasks/${taskId}/knowledge-preparation`;
  const read = () => client.requestJSON<Record<string, unknown>>(endpoint);
  expect(await read()).toMatchObject({ record_state: "recorded", preparations: [{ state: "prepared", entries_access: "available", entries: [{ candidate_id: original.candidate_id, version: "1", summary: original.summary, current_status: latest ? "superseded" : "active" }], attempts: [{ authorized: true, process_started: true, session_observed: true, outcome: "ended" }] }] });
  return { source, sourceRoot, original, latest, expiresAt, issue, taskId, endpoint, read,
    async waitForExpiry() {
      if (expiresAt === null) throw new Error("Expiry requires the expiring history fixture");
      let databaseTime = "";
      await expect.poll(async () => {
        databaseTime = (await db.query<{ observed: Date }>("SELECT clock_timestamp() AS observed")).rows[0]!.observed.toISOString();
        return Date.parse(databaseTime) > Date.parse(expiresAt) && Date.now() > Date.parse(expiresAt);
      }, { timeout: 15_000 }).toBe(true);
      return { expires_at: expiresAt, database_observed_at: databaseTime, host_observed_at: new Date().toISOString() };
    },
    async restrict() {
      await client.requestJSON(`${sourceRoot}/memory`, { method: "PUT", headers: { "Idempotency-Key": randomUUID() }, body: { expected_version: "1", content: "Replacement source text" } });
      await client.requestJSON(`${sourceRoot}/memory/versions/1/purge`, { method: "POST", headers: { "Idempotency-Key": randomUUID() }, body: { reason: "Controlled source removal privacy check" } });
    },
    async state(kind: "empty" | "claimed" | "invalid" | "absent") {
      let value: unknown = record;
      if (kind === "empty") { const emptyManifest = { protocol_version: 1, entries: [] }; value = { ...record, claims: [{ ...claim, prepared: { ...claim.prepared, manifest: emptyManifest, manifest_sha256: sha256(JSON.stringify(emptyManifest)) }, attempts: [] }] }; }
      if (kind === "claimed") value = { ...record, claims: [{ phase: "claimed", daemon_id: claim.daemon_id, runtime_owner_user_id: scope.actorId, configuration_digest: claim.configuration_digest, descriptor: claim.descriptor, attempts: [] }] };
      if (kind === "invalid") value = { version: 99, private_marker: "DO_NOT_EXPOSE" };
      await db.query("UPDATE agent_task_queue SET knowledge_context_version=$2,knowledge_delivery=$3 WHERE id=$1", [taskId, kind === "absent" ? null : 1, kind === "absent" ? null : JSON.stringify(value)]);
    },
  };
}
