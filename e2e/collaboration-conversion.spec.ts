import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { ConversionOptionsSchema, ConversionPreparationSchema, ConversionResultSchema } from "../packages/core/collaboration/conversion-schema";
import { CollaborationAttachmentsSchema, parseCollaborationAttachmentCapability } from "../packages/core/collaboration/attachment-schema";
import { CollaborationCommentsSchema } from "../packages/core/collaboration/content-schema";
import { dispatchFixture, openDispatchSession, openConversion, prepareMaterials, confirmConversion, captureDispatch, dispatchFailureEvidence,
  readDispatchIssue, dispatchIssuePath, dispatchAPI, downloadDispatchFile, selectDispatchRecipient, revealDispatchMaterials, captureDispatchDialogLayouts, switchDispatchAccount, captureRecoveryLayouts, transferDispatch, createOtherServerActor, pendingDispatchFingerprint, type DispatchSession } from "./fixtures/collaboration-conversion";
import { openJourneyAction, submitJourneyAction, journeyCopy } from "./fixtures/collaboration-detail-journey";
import { gapWorkflowObservations } from "./fixtures/collaboration-human-workflow";
import { selectHandoffRecipient } from "./fixtures/collaboration-offline-handoff";

test.skip(!process.env.DISPATCH_E2E_DATABASE, "Requires an explicitly allocated conversion database and password API");
test.describe.configure({ mode: "default" });
test.setTimeout(180_000);

for (const platform of ["web", "desktop"] as const) {
  test(`${platform}: iteration conversion preserves identity, commitment and formal self acceptance`, async ({ browser }, info) => {
    const f = await dispatchFixture(); let session: DispatchSession | undefined;
    try {
      const period = await f.createPeriod(`Conversion ${platform} iteration`);
      const project = await f.api.requestJSON<{ id: string }>("/api/projects", { method: "POST", body: { title: `Dispatch ${platform} project` } });
      const issue = await f.createIssue(`Conversion ${platform}`, { description: "Original context to share", current_iteration_id: period.id, expected_iteration_revision: period.revision, project_id: project.id });
      const started = await f.startPeriod(period.id);
      expect(started.statistics).toMatchObject({ original: 1, current: 1, completed: 0 });
      const count = await f.countIssues();
      const participation = (await f.db.query("SELECT * FROM iteration_participation WHERE issue_id=$1", [issue.id])).rows;
      session = await openDispatchSession(browser, f, platform);
      const dialog = await openConversion(session, f, issue);
      await expect(dialog.getByText("Original context to share", { exact: true })).toBeVisible();
      await expect(dialog.getByText(`Iteration: ${period.name}`, { exact: true })).toBeVisible();
      await captureDispatchDialogLayouts(session, dialog, info);
      await prepareMaterials(dialog);
      const result = await confirmConversion(session, dialog, f, issue);
      expect(result.after).toMatchObject({ project_id: project.id, current_iteration_id: period.id });
      if (platform === "web") {
        await session.page.setViewportSize({ width: 430, height: 850 });
        await expect(dialog.getByRole("button", { name: "Open collaboration", exact: true })).toBeInViewport({ ratio: 1 });
        await captureDispatch(session, info, "web-conversion-success-narrow");
        await session.page.setViewportSize({ width: 1280, height: 900 });
      }
      expect(await f.countIssues()).toBe(count);
      const { calculated_at: _beforeClock, ...beforeStats } = started.statistics as typeof started.statistics & { calculated_at: string };
      const { calculated_at: _afterClock, ...afterStats } = (await f.periodDetail(period.id)).statistics as typeof started.statistics & { calculated_at: string };
      expect(afterStats).toEqual(beforeStats);
      const afterParticipation = (await f.db.query("SELECT * FROM iteration_participation WHERE issue_id=$1", [issue.id])).rows;
      expect(afterParticipation).toEqual(participation);
      expect(Number((await f.db.query("SELECT count(*) FROM collaboration_notification WHERE issue_id=$1 AND kind='assigned'", [issue.id])).rows[0].count)).toBe(0);
      await expect(dialog.getByText("You will handle the task, record the result, and complete formal self-acceptance.", { exact: true })).toBeVisible();
      await captureDispatch(session, info, `${platform}-iteration-converted`);
      await dialog.getByRole("button", { name: "Open collaboration", exact: true }).click();
      await session.openSource(issue.id, issue.title);
      await expect(session.page.getByRole("heading", { name: issue.title, exact: true })).toBeVisible();
      const form = await openJourneyAction(session, issue.id, "complete", { self: true });
      const note = "Verified original identity and iteration commitment; recorded formal self acceptance.";
      await form.form.getByLabel(journeyCopy("en").completionNote, { exact: true }).fill(note);
      const completed = await submitJourneyAction(form);
      expect(completed.receipt.code).toBe("completed");
      const current = await readDispatchIssue(f.api, issue.id);
      expect(current).toMatchObject({ status_category: "done", creator: { user_id: f.actor.id }, delivery: { latest: { result: note, decision: { kind: "accepted", actor_user_id: f.actor.id } } } });
      expect((await f.periodDetail(period.id)).statistics).toMatchObject({ original: 1, current: 1, completed: 1 });
      expect(await f.countIssues()).toBe(count);
      expect(await f.api.countIssueDispatches(issue.id)).toBe(0);
      await captureDispatch(session, info, `${platform}-self-accepted`);
      expect(session.errors).toEqual([]);
    } catch (error) { if (session) await dispatchFailureEvidence(session, info); throw error; }
    finally { await session?.close(); await f.close(); }
  });

  test(`${platform}: triage accepts once with optional iteration and external delivery returns to dispatcher`, async ({ browser }, info) => {
    const f = await dispatchFixture(); const sessions: DispatchSession[] = [];
    try {
      const recipient = await f.createActor("recipient");
      expect(await recipient.api.getWorkspaces()).toEqual([]);
      const period = await f.createPeriod(`Accepted ${platform} iteration`);
      const session = await openDispatchSession(browser, f, platform); sessions.push(session);
      for (const withIteration of [false, true]) {
        const issue = await f.pending(`Triage ${platform} ${withIteration ? "planned" : "unplanned"}`);
        const count = await f.countIssues();
        const dialog = await openConversion(session, f, issue, true);
        await dialog.getByRole("combobox", { name: "Priority", exact: true }).click();
        await session.page.getByRole("option", { name: "High", exact: true }).click();
        await expect(dialog.getByRole("combobox", { name: "Priority", exact: true })).toContainText("High");
        await dialog.getByRole("combobox", { name: "Iteration", exact: true }).selectOption(withIteration ? period.id : "");
        const dates = dialog.locator("details > summary").filter({ hasText: "Dates and labels" });
        await dates.click();
        await dialog.getByLabel("Start date", { exact: true }).fill("2026-12-04");
        await dialog.getByLabel("Due date", { exact: true }).fill("2026-12-18");
        await dates.click();
        await expect(dialog.getByLabel("Start date", { exact: true })).toBeHidden();
        await dates.click();
        await expect(dialog.getByLabel("Start date", { exact: true })).toHaveValue("2026-12-04");
        await expect(dialog.getByLabel("Due date", { exact: true })).toHaveValue("2026-12-18");
        await selectDispatchRecipient(session.page, dialog, { id: recipient.id, name: recipient.name });
        await prepareMaterials(dialog);
        const result = await confirmConversion(session, dialog, f, issue);
        expect(result.after).toMatchObject({ admission_status: "accepted", current_iteration_id: withIteration ? period.id : null });
        expect(await f.countIssues()).toBe(count);
        await expect(dialog.getByText(withIteration ? `The original task number is preserved. Joined iteration: ${period.name}.` : "The original task number is preserved. No iteration was scheduled.", { exact: true })).toBeVisible();
        const facts = await f.db.query("SELECT count(*) FROM collaboration_notification WHERE issue_id=$1 AND recipient_user_id=$2 AND kind='assigned'", [issue.id, recipient.id]);
        expect(Number(facts.rows[0].count)).toBe(1);
        await dialog.getByRole("button", { name: "Open collaboration", exact: true }).click();
        const handler = await openDispatchSession(browser, f, platform, recipient); sessions.push(handler);
        await handler.openAccount(issue.id);
        if (withIteration) {
          await transferDispatch(handler, issue.id, f.actor);
          await session.openAccount(issue.id);
          await transferDispatch(session, issue.id, recipient);
          expect((await readDispatchIssue(recipient.api, issue.id)).creator.user_id).toBe(f.actor.id);
          const information = await openJourneyAction(handler, issue.id, "request_information");
          await selectHandoffRecipient(handler.page, information.form, { id: f.actor.id, name: f.actor.name });
          await information.form.getByLabel(journeyCopy("en").informationNote, { exact: true }).fill("Confirm the acceptance condition for the converted task.");
          expect((await submitJourneyAction(information)).receipt.code).toBe("information_requested");
          await session.openAccount(issue.id);
          const returned = await openJourneyAction(session, issue.id, "return_information");
          await returned.form.getByLabel(journeyCopy("en").note, { exact: true }).fill("Keep the original identity and deliver the verified result.");
          expect((await submitJourneyAction(returned)).receipt.code).toBe("information_returned");
          expect((await readDispatchIssue(recipient.api, issue.id)).handler.user_id).toBe(recipient.id);
        }
        const submission = await openJourneyAction(handler, issue.id, "submit_acceptance");
        await submission.form.getByLabel(journeyCopy("en").result, { exact: true }).fill(`Delivered ${issue.title}`);
        await submission.form.getByLabel(journeyCopy("en").basis, { exact: true }).fill("Verified the accepted original task and requested output.");
        const submitted = await submitJourneyAction(submission);
        const submissionId = submitted.receipt.delivery_confirmation!.submission_id;
        await session.openSource(issue.id, issue.title);
        const acceptance = await openJourneyAction(session, issue.id, "complete");
        await expect(acceptance.form.locator(`[data-submission-id="${submissionId}"]`)).toHaveCount(1);
        const completed = await submitJourneyAction(acceptance);
        expect(completed.receipt.delivery_confirmation?.submission_id).toBe(submissionId);
        expect(await readDispatchIssue(recipient.api, issue.id)).toMatchObject({ status_category: "done", creator: { user_id: f.actor.id }, delivery: { latest: { author_user_id: recipient.id, decision: { actor_user_id: f.actor.id } } } });
        expect(await recipient.api.getWorkspaces()).toEqual([]);
        expect((await f.periodDetail(period.id)).statistics.current).toBe(withIteration ? 1 : 0);
        await captureDispatch(session, info, `${platform}-triage-${withIteration ? "planned" : "unplanned"}-accepted`);
        await handler.close(); sessions.pop();
      }
      expect(session.errors).toEqual([]);
    } catch (error) { for (const session of sessions) await dispatchFailureEvidence(session, info); throw error; }
    finally { for (const session of sessions.reverse()) await session.close(); await f.close(); }
  });

  test(`${platform}: iteration creation preserves draft until explicit period selection`, async ({ browser }, info) => {
    const f = await dispatchFixture(); let session: DispatchSession | undefined;
    try {
      const first = await f.createPeriod(`Draft ${platform} original period`);
      const second = await f.createPeriod(`Draft ${platform} destination period`);
      const project = await f.api.requestJSON<{ id: string }>("/api/projects", { method: "POST", body: { title: "Draft source project" } });
      const parent = await f.createIssue("Draft parent reference", { project_id: project.id });
      const label = await f.api.requestJSON<{ id: string }>("/api/labels", { method: "POST", body: { name: "Draft retained label", color: "#2563eb" } });
      const property = await f.api.requestJSON<{ id: string }>("/api/properties", { method: "POST", body: { name: "Draft delivery notes", type: "text" } });
      session = await openDispatchSession(browser, f, platform);
      const open = async (period: typeof first) => {
        await session!.navigateWorkspace("iterations", period.id, period.name);
        await session!.page.getByRole("button", { name: "New collaboration task", exact: true }).click();
        const dialog = session!.page.getByRole("dialog", { name: "New collaboration issue", exact: true });
        await expect(dialog.getByLabel("Title", { exact: true })).toBeFocused();
        await dialog.getByRole("button", { name: /Advanced settings/ }).click();
        await expect(dialog.getByRole("combobox", { name: "Iteration", exact: true })).toBeVisible();
        return dialog;
      };
      const count = await f.countIssues();
      let dialog = await open(first);
      await expect(dialog.getByRole("combobox", { name: "Iteration", exact: true })).toHaveValue(first.id);
      const title = `Retained iteration draft ${platform}`;
      await dialog.getByLabel("Title", { exact: true }).fill(title);
      await dialog.getByLabel("Description", { exact: true }).fill("Retained complete collaboration draft");
      await dialog.getByRole("combobox", { name: "Priority", exact: true }).selectOption("high");
      await dialog.getByRole("combobox", { name: "Project", exact: true }).selectOption(project.id);
      await dialog.getByRole("button", { name: "Parent issue", exact: true }).click();
      await session.page.getByRole("button", { name: `${parent.identifier} ${parent.title}`, exact: true }).click();
      await dialog.getByLabel("Subtask stage number (optional)", { exact: true }).fill("2");
      await dialog.getByLabel("Start date", { exact: true }).fill("2026-12-04");
      await dialog.getByLabel("Due date", { exact: true }).fill("2026-12-18");
      await dialog.getByRole("button", { name: "Labels", exact: true }).click();
      await session.page.getByRole("button", { name: "Draft retained label", exact: true }).click();
      await session.page.keyboard.press("Escape");
      await expect(session.page.getByPlaceholder("Find a label", { exact: true })).toBeHidden();
      await dialog.getByRole("button", { name: /^Draft delivery notes\s/ }).click();
      const propertyInput = session.page.getByPlaceholder("Enter value…", { exact: true });
      await propertyInput.fill("Retained custom property"); await propertyInput.press("Enter"); await expect(propertyInput).toBeHidden();
      const [uploaded] = await Promise.all([
        session.page.waitForResponse(response => new URL(response.url()).pathname === "/api/collaboration/attachments/drafts" && response.request().method() === "POST"),
        dialog.getByLabel("Attach files", { exact: true }).setInputFiles({ name: "retained-draft.txt", mimeType: "text/plain", buffer: Buffer.from("Retained pre-issue attachment") }),
      ]);
      expect(uploaded.status()).toBe(201);
      const attachment = await uploaded.json();
      await dialog.getByRole("combobox", { name: "Iteration", exact: true }).selectOption("");
      await session.page.keyboard.press("Escape"); await expect(dialog).toBeHidden();
      expect(await f.countIssues()).toBe(count);
      dialog = await open(second);
      await expect(dialog.getByLabel("Title", { exact: true })).toHaveValue(title);
      await expect(dialog.getByLabel("Description", { exact: true })).toHaveValue("Retained complete collaboration draft");
      await expect(dialog.getByRole("combobox", { name: "Priority", exact: true })).toHaveValue("high");
      await expect(dialog.getByRole("combobox", { name: "Iteration", exact: true })).toHaveValue("");
      await dialog.getByRole("button", { name: "Apply this iteration", exact: true }).click();
      await expect(dialog.getByRole("combobox", { name: "Iteration", exact: true })).toHaveValue(second.id);
      const [response] = await Promise.all([
        session.page.waitForResponse(response => new URL(response.url()).pathname === "/api/collaboration/issues" && response.request().method() === "POST"),
        dialog.getByRole("button", { name: "Create collaboration issue", exact: true }).click(),
      ]);
      expect(response.status()).toBe(201);
      const created = await response.json();
      expect(response.request().postDataJSON()).toMatchObject({ title, current_iteration_id: second.id, priority: "high", project_id: project.id,
        parent_issue_id: parent.id, stage: 2, label_ids: [label.id], properties: { [property.id]: "Retained custom property" },
        start_date: "2026-12-04", due_date: "2026-12-18", attachment_ids: [attachment.id] });
      expect(await readDispatchIssue(f.api, created.id)).toMatchObject({ source_structure: { project: { id: project.id }, parent_issue: { id: parent.id }, stage: 2 }, properties: { [property.id]: "Retained custom property" } });
      await expect(session.page.getByRole("heading", { name: title, exact: true })).toBeVisible();
      expect(await f.countIssues()).toBe(count + 1);
      expect((await f.periodDetail(first.id)).statistics.current).toBe(0);
      expect((await f.periodDetail(second.id)).statistics.current).toBe(1);
      expect(await f.issue(created.id)).toMatchObject({ current_iteration_id: second.id });
      const form = await openJourneyAction(session, created.id, "complete", { self: true });
      await form.form.getByLabel(journeyCopy("en").completionNote, { exact: true }).fill("Created in selected iteration and formally accepted.");
      expect((await submitJourneyAction(form)).receipt.code).toBe("completed");
      await captureDispatch(session, info, `${platform}-iteration-created`);
      expect(session.errors).toEqual([]);
    } catch (error) { if (session) await dispatchFailureEvidence(session, info); throw error; }
    finally { await session?.close(); await f.close(); }
  });

  test(`${platform}: converted history uses protected native files and lost commit recovers once after reload`, async ({ browser }, info) => {
    const f = await dispatchFixture(); const sessions: DispatchSession[] = [];
    try {
      const recipient = await f.createActor("reader");
      const author = await f.createActor("author");
      // Password-only accounts have no invitation email. Seed only this exact source membership;
      // task/comment/file creation and all conversion/authority changes use public APIs.
      await f.db.query("INSERT INTO member (workspace_id,user_id,role) VALUES ($1,$2,'member')", [f.workspace.id, author.id]);
      author.api.setWorkspaceId(f.workspace.id);
      const issue = await author.api.requestJSON<import("./fixtures/collaboration-conversion").DispatchIssue>("/api/issues", { method: "POST", body: { title: `Historical files ${platform}`, status: "todo", description: "Original requirements with historical evidence" } });
      const comment = await author.api.requestJSON<{ id: string }>(`/api/issues/${issue.id}/comments`, { method: "POST", body: { content: "Original historical comment with author preserved" } });
      const bytes = Buffer.from(`Protected historical file ${platform} ${randomUUID()}`);
      const filename = `historical-${platform}.txt`;
      const upload = new FormData(); upload.set("file", new Blob([bytes], { type: "text/plain" }), filename); upload.set("issue_id", issue.id); upload.set("comment_id", comment.id);
      const uploadedResponse = await fetch(`${dispatchAPI}/api/upload-file`, { method: "POST", headers: { Authorization: `Bearer ${author.api.getToken()}`, "X-Workspace-ID": f.workspace.id }, body: upload });
      expect(uploadedResponse.status).toBe(200);
      const uploaded = await uploadedResponse.json();
      let session = await openDispatchSession(browser, f, platform); sessions.push(session);
      let dialog = await openConversion(session, f, issue);
      await revealDispatchMaterials(dialog, "Historical comments");
      await expect(dialog.getByText("Original historical comment with author preserved", { exact: true })).toBeVisible();
      await revealDispatchMaterials(dialog, "Attachments");
      await expect(dialog.getByText(filename, { exact: true })).toBeVisible();
      await selectDispatchRecipient(session.page, dialog, { id: recipient.id, name: recipient.name });
      await prepareMaterials(dialog);
      let committed: { key: string; receipt: unknown } | undefined;
      let posts = 0;
      const prefix = `/api/issues/${issue.id}/collaboration-conversion`;
      session.page.on("request", request => { if (new URL(request.url()).pathname === prefix && request.method() === "POST") posts++; });
      let settleInterception!: () => void;
      let rejectInterception!: (error: Error) => void;
      const intercepted = new Promise<void>((resolve, reject) => { settleInterception = resolve; rejectInterception = reject; });
      await session.page.route(`**${prefix}`, async route => {
        try {
          const response = await route.fetch();
          if (response.status() !== 200) throw new Error("Conversion commit did not succeed before response loss");
          committed = { key: route.request().headers()["idempotency-key"]!, receipt: await response.json() };
          await route.abort("connectionreset"); settleInterception();
        } catch {
          // Playwright's route errors include request headers; keep credentials out of artifacts.
          rejectInterception(new Error("The controlled commit response-loss interception failed"));
        }
      });
      await Promise.all([intercepted, dialog.getByRole("button", { name: "Confirm and dispatch", exact: true }).click()]);
      await expect(dialog.getByRole("button", { name: "Check original result", exact: true })).toBeVisible();
      expect(committed).toBeDefined();
      await session.page.unroute(`**${prefix}`);
      if (platform === "web") await session.page.keyboard.press("Escape");
      else await dialog.getByRole("button", { name: "Close", exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect(session.page.getByRole("button", { name: "Check original result", exact: true })).toBeVisible();
      await expect(session.page.getByRole("heading", { name: issue.title, exact: true })).toBeVisible();
      await expect(session.page.getByText("Information reply", { exact: true })).toHaveCount(0);
      await expect(session.page.getByRole("button", { name: "View reply", exact: true })).toHaveCount(0);
      await captureDispatch(session, info, `${platform}-closed-recovery`);
      await captureRecoveryLayouts(session, info);
      const recoveryReadsByOtherActor: string[] = [];
      const observeOtherActor = (request: import("@playwright/test").Request) => {
        if (new URL(request.url()).pathname === `${prefix}/operations/${committed!.key}/result`) recoveryReadsByOtherActor.push(request.method());
      };
      await switchDispatchAccount(session, f.actor, recipient);
      session.page.on("request", observeOtherActor);
      await expect(session.page.getByRole("dialog", { name: "Dispatch as collaboration", exact: true })).toHaveCount(0);
      await expect(session.page.getByRole("button", { name: "Check original result", exact: true })).toHaveCount(0);
      await session.page.reload();
      await expect(session.page.getByRole("button", { name: recipient.name, exact: true }).first()).toBeVisible();
      expect(recoveryReadsByOtherActor).toEqual([]);
      session.page.off("request", observeOtherActor);
      await switchDispatchAccount(session, recipient, f.actor);
      let serverRoundTrip: { profile_retained: boolean; pending_sha256: string; other_server_id: string; other_api_requests: number } | undefined;
      if (platform === "desktop") {
        const profile = session.nativeProfile!;
        const fingerprint = await pendingDispatchFingerprint(session.page, committed!.key);
        await session.close(); sessions.pop();
        const other = await createOtherServerActor();
        session = await openDispatchSession(browser, f, platform, f.actor, { profile, api: other.origin, token: other.token }); sessions.push(session);
        const runtime = await session.page.evaluate(() => (window as unknown as { desktopAPI: { runtimeConfig: { config: { apiUrl: string; wsUrl: string } } } }).desktopAPI.runtimeConfig);
        expect(runtime.config).toMatchObject({ apiUrl: other.origin, wsUrl: `${other.origin.replace("http", "ws")}/ws` });
        await expect(session.page.getByRole("button", { name: other.name, exact: true }).first()).toBeVisible();
        await expect(session.page.getByRole("dialog", { name: "Dispatch as collaboration", exact: true })).toHaveCount(0);
        await expect(session.page.getByRole("button", { name: "Check original result", exact: true })).toHaveCount(0);
        expect(await pendingDispatchFingerprint(session.page, committed!.key)).toBe(fingerprint);
        expect(session.requests.some(request => request.path.includes(issue.id) || request.path.includes(committed!.key))).toBe(false);
        expect(session.requests.filter(request => request.origin !== other.origin)).toEqual([]);
        expect(session.requests.length).toBeGreaterThan(0);
        serverRoundTrip = { profile_retained: true, pending_sha256: fingerprint, other_server_id: other.id, other_api_requests: session.requests.length };
        await session.close(); sessions.pop();
        session = await openDispatchSession(browser, f, platform, f.actor, { profile, api: dispatchAPI }); sessions.push(session);
        expect(await pendingDispatchFingerprint(session.page, committed!.key)).toBe(fingerprint);
        const restoredRuntime = await session.page.evaluate(() => (window as unknown as { desktopAPI: { runtimeConfig: { config: { apiUrl: string } } } }).desktopAPI.runtimeConfig);
        expect(restoredRuntime.config.apiUrl).toBe(dispatchAPI);
      }
      await session.page.reload();
      dialog = session.page.getByRole("dialog", { name: "Dispatch as collaboration", exact: true });
      await expect(dialog).toBeVisible();
      const recover = dialog.getByRole("button", { name: "Check original result", exact: true });
      if (await recover.isVisible()) await recover.click();
      await expect(dialog.getByRole("heading", { name: "Dispatched as collaboration", exact: true })).toBeVisible();
      expect(posts).toBe(1);
      if (serverRoundTrip) expect(session.requests.filter(request => request.path === prefix && request.method === "POST")).toEqual([]);
      expect(ConversionResultSchema.parse(await f.api.requestJSON(`${prefix}/operations/${committed!.key}/result`))).toEqual(committed!.receipt);
      expect((await f.issue(issue.id)).creator_id).toBe(author.id);
      expect((await readDispatchIssue(f.api, issue.id)).creator.user_id).toBe(f.actor.id);
      expect((await readDispatchIssue(author.api, issue.id)).capabilities.complete).toBe(false);
      const imported = CollaborationAttachmentsSchema.parse(await recipient.api.requestJSON(`${dispatchIssuePath(issue.id)}/attachments`));
      expect(imported.attachments).toHaveLength(1);
      const file = imported.attachments[0]!;
      expect(file.import_origin).toMatchObject({ source_attachment_id: uploaded.id, original_uploader: { id: author.id } });
      const comments = CollaborationCommentsSchema.parse(await recipient.api.requestJSON(`${dispatchIssuePath(issue.id)}/comments?limit=100`));
      const historical = comments.items.find(item => item.id === comment.id);
      expect(historical).toMatchObject({ id: comment.id, type: "comment", author: { user_id: author.id }, content: "Original historical comment with author preserved" });
      expect(historical?.information_request_id ?? null).toBeNull();
      expect(Number((await f.db.query("SELECT count(*) FROM collaboration_notification WHERE issue_id=$1 AND recipient_user_id=$2 AND kind='assigned'", [issue.id, recipient.id])).rows[0].count)).toBe(1);
      await dialog.getByRole("button", { name: "Open collaboration", exact: true }).click();
      const reader = await openDispatchSession(browser, f, platform, recipient); sessions.push(reader); await reader.openAccount(issue.id);
      await expect(reader.page.locator(`#comment-${comment.id}`)).toContainText("Original historical comment with author preserved");
      const downloaded = await downloadDispatchFile(reader, info, filename, bytes);
      const cap = parseCollaborationAttachmentCapability(await recipient.api.requestJSON(`${dispatchIssuePath(issue.id)}/attachments/${file.id}/capabilities`, { method: "POST", body: { intent: "download" } }), dispatchAPI, issue.id, file.id, file.version);
      expect(cap).not.toBeNull();
      const current = await readDispatchIssue(f.api, issue.id);
      await f.api.requestJSON(`${dispatchIssuePath(issue.id)}/participants/${recipient.id}/remove`, { method: "POST", headers: { "Idempotency-Key": randomUUID() }, body: gapWorkflowObservations(current) });
      await expect(reader.page.getByRole("heading", { name: issue.title, exact: true })).toHaveCount(0);
      await expect(reader.page.getByText("You no longer have access to this issue.", { exact: true })).toBeVisible();
      expect(Date.now()).toBeLessThan(Date.parse(cap!.expires_at));
      expect((await fetch(cap!.url)).status).toBe(404);
      expect(await recipient.api.getWorkspaces()).toEqual([]);
      writeFileSync(info.outputPath("history-recovery-evidence.json"), JSON.stringify({ issue_id: issue.id, comment_id: comment.id, attachment_id: file.id, original_attachment_id: uploaded.id, request_id: committed!.key, posts, downloaded, capability_after_revoke: 404, server_round_trip: serverRoundTrip }, null, 2));
      expect(reader.errors).toEqual([]); expect(session.errors).toEqual([]);
    } catch (error) { for (const session of sessions) await dispatchFailureEvidence(session, info); throw error; }
    finally { for (const session of sessions.reverse()) await session.close(); await f.close(); }
  });
}

test("real API receipts are strict and source loss preserves only original result", async () => {
  const f = await dispatchFixture();
  try {
    const issue = await f.createIssue("Receipt conversion");
    const prefix = `/api/issues/${issue.id}/collaboration-conversion`;
    const options = ConversionOptionsSchema.parse(await f.api.requestJSON(`${prefix}/options`));
    const key = randomUUID();
    const created = ConversionResultSchema.parse(await f.api.requestJSON(`${prefix}/preparations`, { method: "POST", headers: { "Idempotency-Key": key }, body: { expected_issue_revision: options.expected_issue_revision, snapshot_token: options.snapshot_token } }));
    expect("outcome" in created && created.outcome).toBe("preparation_created");
    if (!("preparation_id" in created)) throw new Error("Missing preparation");
    expect(ConversionPreparationSchema.parse(await f.api.requestJSON(`${prefix}/preparations/${created.preparation_id}`)).state).toBe("ready");
    await f.db.query("DELETE FROM member WHERE workspace_id=$1 AND user_id=$2", [f.workspace.id, f.actor.id]);
    expect(ConversionResultSchema.parse(await f.api.requestJSON(`${prefix}/operations/${key}/result`))).toEqual(created);
    const response = await fetch(`${dispatchAPI}${prefix}/preparations/${created.preparation_id}`, { headers: { Authorization: `Bearer ${f.api.getToken()}`, "X-Workspace-ID": f.workspace.id } });
    expect([403, 404]).toContain(response.status);
  } finally { await f.close(); }
});
