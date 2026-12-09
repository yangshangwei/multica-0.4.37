import { randomUUID } from "node:crypto";
import pg from "pg";
import { expect } from "@playwright/test";
import { seedCollaborationNotifications } from "./collaboration-notifications";
import { parseInboxEntryResponse } from "../../packages/core/api/inbox-entry-schema";

async function taskDatabase() {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 });
  await db.connect();
  try {
    expect((await db.query<{ database: string }>("SELECT current_database() AS database")).rows[0]?.database).toBe(process.env.TASK_DATABASE_NAME);
  } catch (error) {
    await db.end();
    throw error;
  }
  return db;
}

/** Retained fixture history on the explicitly verified task API database only. */
export async function seedUnifiedInbox() {
  const fixture = await seedCollaborationNotifications();
  const { viewer, viewerId } = fixture.records;
  const key = randomUUID().slice(0, 8);
  const secondWorkspace = await viewer.requestJSON<{ id: string; slug: string; name: string }>("/api/workspaces", {
    method: "POST", body: { name: `Second inbox ${key}`, slug: `second-inbox-${key}` },
  });
  viewer.setWorkspaceId(secondWorkspace.id); viewer.setWorkspaceSlug(secondWorkspace.slug);
  const secondIssue = await viewer.createIssue(`Second workspace message ${key}`);
  viewer.setWorkspaceId(fixture.workspace.id); viewer.setWorkspaceSlug(fixture.workspace.slug);
  const nextIssue = await viewer.createIssue(`Next unread stays unselected ${key}`);
  const db = await taskDatabase();
  const oldestId = randomUUID(), firstNotice = randomUUID(), siblingNotice = randomUUID(), secondNotice = randomUUID(), nextNotice = randomUUID();
  try {
    await db.query("BEGIN");
    await db.query("UPDATE collaboration_notification SET read_at=now(), archived_at=now() WHERE recipient_user_id=$1", [viewerId]);
    const seq = await db.query<{ seq: string }>("UPDATE collaboration_session SET event_seq=event_seq+120 WHERE issue_id=$1 RETURNING event_seq::text AS seq", [fixture.issue.id]);
    const end = BigInt(seq.rows[0]!.seq);
    for (let i = 0; i < 120; i++) {
      await db.query(`INSERT INTO collaboration_notification (id,recipient_user_id,issue_id,event_seq,kind,source_kind,source_id,created_at)
        VALUES ($1,$2,$3,$4,'comment_created','comment',$5,now()-interval '2 hours'+$6::int*interval '1 second')`,
      [i === 0 ? oldestId : randomUUID(), viewerId, fixture.issue.id, (end - 119n + BigInt(i)).toString(), fixture.commentId, i]);
    }
    await db.query("UPDATE inbox_item SET read=true,archived=true WHERE recipient_type='member' AND recipient_id=$1", [viewerId]);
    for (const [id, workspaceId, issue, offset] of [
      [firstNotice, fixture.workspace.id, fixture.ordinary, "0.000100 seconds"],
      [siblingNotice, fixture.workspace.id, fixture.ordinary, "0.000900 seconds"],
      [nextNotice, fixture.workspace.id, nextIssue, "2 minutes"],
      [secondNotice, secondWorkspace.id, secondIssue, "3 minutes"],
    ] as const) {
      await db.query(`INSERT INTO inbox_item (id,workspace_id,recipient_type,recipient_id,type,issue_id,title,body,created_at)
        VALUES ($1,$2,'member',$3,'issue_assigned',$4,$5,'Retained unified inbox fixture',date_trunc('second',now()-interval '1 hour')+$6::interval)`,
      [id, workspaceId, viewerId, issue.id, issue.title, offset]);
    }
    await db.query("COMMIT");
  } catch (error) { await db.query("ROLLBACK"); throw error; }
  finally { await db.end(); }
  const entry = await readUnifiedEntry(viewer, fixture.workspace.id);
  expect(entry.collaboration.unread_count).toBe(120);
  expect(entry.collaboration.oldest_unread?.id).toBe(oldestId);
  expect(entry.workspace.unread_count).toBe(2);
  expect(entry.workspace.oldest_unread?.id).toBe(siblingNotice);
  return { ...fixture, secondWorkspace, secondIssue, nextIssue, oldestId, firstNotice, siblingNotice, secondNotice, nextNotice };
}

/** Isolate the workspace-only entry case by processing only this fixture's collaboration issue. */
export async function clearUnifiedCollaborationUnread(fixture: Awaited<ReturnType<typeof seedUnifiedInbox>>) {
  const db = await taskDatabase();
  try {
    const result = await db.query(
      `UPDATE collaboration_notification SET read_at=now()
       WHERE recipient_user_id=$1 AND issue_id=$2 AND read_at IS NULL AND archived_at IS NULL`,
      [fixture.records.viewerId, fixture.issue.id],
    );
    return result.rowCount ?? 0;
  } finally {
    await db.end();
  }
}

export async function readUnifiedEntry(viewer: Awaited<ReturnType<typeof seedCollaborationNotifications>>["records"]["viewer"], workspaceId: string) {
  const entry = parseInboxEntryResponse(await viewer.requestJSON(`/api/me/inbox-entry?workspace_id=${workspaceId}`), workspaceId);
  if (!entry) throw new Error("Task API did not return a valid unified inbox entry");
  return entry;
}
