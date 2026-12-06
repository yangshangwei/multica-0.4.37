import { randomUUID } from "node:crypto";
import { expect, type ElectronApplication, type Page, type TestInfo } from "@playwright/test";
import type { TestApiClient } from "../fixtures";
import { p1DB, p1EnableTriage } from "./project-p1";

export type QuickConfirmLocale = "en" | "zh-Hans";
export type QuickConfirmSession = { api: TestApiClient; workspace: { id: string; slug: string }; desktop?: ElectronApplication };
type Item = { issue: { id: string; title: string; admission_status: string; revision: number; assignee_type: string | null; assignee_id: string | null; start_date: string | null; due_date: string | null } };
type Action = { id: string; action: string; execution_status: string; task_id: string | null; reason: string | null };
type Receipt = { item: Item; action: Action };

export function quickConfirmCopy(locale: QuickConfirmLocale) {
  const zh = locale === "zh-Hans";
  return {
    triage: zh ? "分拣台" : "Triage", queue: zh ? "分拣队列" : "Triage queue",
    options: zh ? "接受选项" : "Acceptance options", execute: zh ? "接受并执行" : "Accept and execute",
    executor: zh ? "交给谁执行" : "Who should execute?", choose: zh ? "选择智能体或 AI小队" : "Choose an agent or AI squad",
    search: zh ? "筛选选项" : "Filter options",
    acceptOnly: zh ? "仅接受，稍后执行" : "Accept only, execute later",
    note: zh ? "分拣说明（可选）" : "Triage note (optional)", arrangement: zh ? "任务安排" : "Task scheduling",
    start: zh ? "开始日期" : "Start date", due: zh ? "截止日期" : "Due date",
    retryOriginal: zh ? "核对原请求" : "Check original request",
  };
}

export async function assertQuickConfirmDatabase() {
  const expected = process.env.TASK_DATABASE_NAME;
  if (!expected || !process.env.DATABASE_URL || decodeURIComponent(new URL(process.env.DATABASE_URL).pathname.slice(1)) !== expected)
    throw new Error("Quick-confirm fixtures require an explicit matching task database");
  const [row] = await p1DB<{ database: string }>("SELECT current_database() AS database");
  expect(row?.database).toBe(expected);
}

export async function seedQuickConfirm(session: QuickConfirmSession) {
  await assertQuickConfirmDatabase();
  const { api } = session;
  await p1EnableTriage(api);
  const owner = await api.requestJSON<{ id: string; name: string }>("/api/me");
  const defaultRuntime = await api.seedProjectRuntime();
  const otherRuntime = await api.seedProjectRuntime();
  const offlineRuntime = await api.seedProjectRuntime();
  const createAgent = (name: string, runtimeId: string) => api.requestJSON<{ id: string; name: string }>("/api/agents", {
    method: "POST", body: { name, runtime_id: runtimeId, permission_mode: "private" },
  });
  const leader = await createAgent("Quick-confirm project leader", defaultRuntime.id);
  const other = await createAgent("Quick-confirm alternative leader", otherRuntime.id);
  const offline = await createAgent("Offline executor 离线执行者", offlineRuntime.id);
  const first = await api.requestJSON<{ id: string; name: string }>("/api/squads", { method: "POST", body: { name: "Project default delivery squad 项目默认交付小队", leader_id: leader.id } });
  const second = await api.requestJSON<{ id: string; name: string }>("/api/squads", { method: "POST", body: { name: "Alternative delivery squad 备选交付小队", leader_id: other.id } });
  const project = await api.requestJSON<{ id: string }>("/api/projects", { method: "POST", body: { title: "Quick-confirm delivery", execution_squads: [{ squad_id:first.id }, { squad_id:second.id }] } });
  await setFixtureRuntime(session, offlineRuntime.id, false);
  const pending = async (title: string) => api.requestJSON<Item>("/api/triage/items", {
    method:"POST", body:{ request_id:randomUUID(), title, candidate_project_id:project.id, candidate_assignee_type:"member", candidate_assignee_id:owner.id },
  });
  return { owner, defaultRuntime, otherRuntime, offlineRuntime, leader, other, offline, first, second, project, pending };
}

export async function setFixtureRuntime(session: QuickConfirmSession, runtimeId: string, online: boolean) {
  const rows = await p1DB<{id:string}>(`UPDATE agent_runtime SET status=$3,last_seen_at=CASE WHEN $3='online' THEN now() ELSE now()-interval '1 day' END WHERE id=$1 AND workspace_id=$2 RETURNING id`, [runtimeId,session.workspace.id,online?"online":"offline"]);
  expect(rows).toEqual([{id:runtimeId}]);
}

export async function openQuickConfirm(page: Page, session: QuickConfirmSession, item: Item, locale: QuickConfirmLocale, reload = false) {
  const copy = quickConfirmCopy(locale);
  if (session.desktop) {
    if (reload) await page.reload();
    // The second journey is already on Triage; at 680px the sidebar is closed.
    else await page.getByRole("link", {name:new RegExp(copy.triage)}).and(page.locator('[data-sidebar="menu-button"]')).click();
    await page.getByRole("region", {name:copy.queue, exact:true}).getByRole("button", {name:new RegExp(item.issue.title)}).click();
  } else await page.goto(`/${session.workspace.slug}/triage?issue=${item.issue.id}`);
  await page.getByRole("button", {name:copy.options, exact:true}).click();
  await page.getByRole("menuitem", {name:copy.execute, exact:true}).click();
  return page.getByRole("dialog", {name:copy.execute, exact:true});
}

async function capture(page: Page, session: QuickConfirmSession, info: TestInfo, locale: QuickConfirmLocale, width: number, suffix: string) {
  if (session.desktop) await session.desktop.evaluate(({BrowserWindow}, width) => BrowserWindow.getAllWindows()[0]!.setContentSize(width,900),width);
  else await page.setViewportSize({width,height:900});
  await page.evaluate(() => document.fonts.ready);
  const dialog = page.getByRole("dialog", {name:quickConfirmCopy(locale).execute,exact:true});
  await expect(dialog).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  expect(await dialog.evaluate(element => element.scrollWidth<=element.clientWidth+1)).toBe(true);
  await expect(dialog.getByRole("button",{name:quickConfirmCopy(locale).acceptOnly,exact:true})).toBeInViewport();
  await expect(dialog.getByRole("button",{name:quickConfirmCopy(locale).execute,exact:true})).toBeInViewport();
  const path = info.outputPath(`quick-confirm-${session.desktop?"native":"web"}-${locale}-${width}-${suffix}.png`);
  await page.screenshot({path,animations:"disabled"});
  await info.attach(`quick confirmation ${locale} ${width} ${suffix}`,{path,contentType:"image/png"});
}

export async function readQuickConfirmReceipt(api: TestApiClient, item: Item) {
  const current = await api.requestJSON<Item>(`/api/triage/items/${item.issue.id}`);
  const history = await api.requestJSON<{events:Action[]}>(`/api/triage/items/${item.issue.id}/history`);
  return { current, history };
}

// Core owns pure precedence/readiness matrices. This journey exercises the real
// picker, compiled layout, acceptance API, queue rows and original action replay.
export async function quickConfirmJourney(page: Page, session: QuickConfirmSession, info: TestInfo, locale: QuickConfirmLocale) {
  const copy = quickConfirmCopy(locale);
  const fixture = await seedQuickConfirm(session);
  if (session.desktop) {
    await session.api.requestJSON("/api/me",{method:"PATCH",body:{language:locale}});
    await page.evaluate(locale=>localStorage.setItem("multica-locale",locale),locale);
    await page.reload();
  }
  const writes: string[] = [];
  page.on("request",request=>{ if (!["GET","HEAD","OPTIONS"].includes(request.method()) && /\/api\/(triage|agents|squads|projects)/.test(request.url())) writes.push(request.url()); });
  const item = await fixture.pending("Quick confirmation accepts offline work");
  let dialog = await openQuickConfirm(page,session,item,locale);
  let trigger = dialog.getByRole("button",{name:copy.executor,exact:true});
  await expect(trigger).toContainText(fixture.first.name);
  await expect(dialog.getByText(new RegExp(fixture.owner.name)).first()).toBeVisible();
  await expect(dialog.getByRole("button",{name:copy.execute,exact:true})).toBeEnabled();
  expect(await session.api.countIssueDispatches(item.issue.id)).toBe(0);
  expect((await readQuickConfirmReceipt(session.api,item)).history.events).toEqual([]);
  await capture(page,session,info,locale,session.desktop?680:1280,"default");
  if (!session.desktop) await capture(page,session,info,locale,320,"default");
  await trigger.focus();
  await page.keyboard.press("Enter");
  const search = page.getByRole("textbox",{name:copy.search,exact:true});
  await expect(search).toBeFocused();
  await expect(page.getByRole("option").filter({hasText:fixture.owner.name})).toHaveCount(0);
  await search.fill("Offline executor");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await trigger.press("Enter");
  await search.fill("Offline executor");
  await search.press("ArrowUp");
  await search.press("ArrowDown");
  await search.press("Enter");
  await expect(trigger).toContainText(fixture.offline.name);
  await expect(dialog.getByRole("button",{name:copy.execute,exact:true})).toBeDisabled();
  await expect(dialog.getByRole("button",{name:copy.acceptOnly,exact:true})).toBeEnabled();
  await dialog.getByRole("button",{name:new RegExp(copy.arrangement)}).click();
  await dialog.getByLabel(copy.start,{exact:true}).fill("2030-01-02");
  await dialog.getByLabel(copy.due,{exact:true}).fill("2030-01-05");
  await dialog.getByRole("textbox",{name:copy.note,exact:true}).fill("Keep the selected offline executor for later");
  await capture(page,session,info,locale,session.desktop?680:320,"offline");
  expect(writes).toEqual([]);
  await dialog.getByRole("button",{name:copy.acceptOnly,exact:true}).click();
  await expect(dialog).toHaveCount(0);
  const accepted = await readQuickConfirmReceipt(session.api,item);
  expect(accepted.current.issue).toMatchObject({admission_status:"accepted",assignee_type:"agent",assignee_id:fixture.offline.id,start_date:"2030-01-02",due_date:"2030-01-05"});
  expect(accepted.history.events).toEqual([expect.objectContaining({action:"accept",execution_status:"not_requested",reason:"Keep the selected offline executor for later"})]);
  expect(await session.api.countIssueDispatches(item.issue.id)).toBe(0);

  await setFixtureRuntime(session,fixture.defaultRuntime.id,false);
  await setFixtureRuntime(session,fixture.otherRuntime.id,true);
  const secondItem = await fixture.pending("Quick confirmation explicitly chooses an alternative");
  dialog = await openQuickConfirm(page,session,secondItem,locale,true);
  trigger = dialog.getByRole("button",{name:copy.executor,exact:true});
  await expect(dialog.getByRole("button",{name:copy.acceptOnly,exact:true})).toBeEnabled();
  await expect(trigger).not.toContainText(fixture.second.name);
  await expect(trigger).not.toContainText(fixture.first.name);
  await expect(dialog.getByRole("button",{name:copy.execute,exact:true})).toBeDisabled();
  await trigger.click();
  await page.getByRole("textbox",{name:copy.search,exact:true}).fill("Alternative delivery");
  await page.getByRole("option").filter({hasText:fixture.second.name}).click();
  const execute = dialog.getByRole("button",{name:copy.execute,exact:true});
  await expect(execute).toBeEnabled();
  const executeButton = await execute.elementHandle();
  if (!executeButton) throw new Error("Execution submit button missing");
  const commands: unknown[] = [];
  let release!: () => void;
  const gate = new Promise<void>(resolve=>{release=resolve;});
  const path = `**/api/triage/items/${secondItem.issue.id}/actions`;
  await page.route(path,async route=>{ commands.push(route.request().postDataJSON()); await gate; await route.continue(); });
  try {
    await execute.click();
    await expect(dialog.getByRole("button",{name:copy.acceptOnly,exact:true})).toBeDisabled();
    await expect(trigger).toBeDisabled();
    await dialog.getByRole("button",{name:copy.acceptOnly,exact:true}).evaluate(button=>(button as HTMLButtonElement).click());
    // The same native button is renamed while pending; do not re-resolve its old label.
    await executeButton.evaluate(element=>{
      const button = element as HTMLButtonElement;
      if (!button.disabled) throw new Error("Pending execution button must be disabled");
      button.click();
    });
    await expect.poll(()=>commands.length).toBe(1);
  } finally { release(); }
  await expect(dialog).toHaveCount(0);
  await page.unroute(path);
  expect(commands).toEqual([expect.objectContaining({action:"accept_and_execute",fields:expect.objectContaining({assignee_type:"squad",assignee_id:fixture.second.id})})]);
  await expect.poll(()=>session.api.countIssueDispatches(secondItem.issue.id)).toBe(1);
  const queued = await readQuickConfirmReceipt(session.api,secondItem);
  expect(queued.current.issue.admission_status).toBe("accepted");
  expect(queued.history.events).toHaveLength(1);
  const action = queued.history.events[0]!;
  expect(action).toMatchObject({action:"accept_and_execute",execution_status:"queued",task_id:expect.any(String)});
  const rows = await p1DB<{id:string;agent_id:string;squad_id:string}>("SELECT id,agent_id,squad_id FROM agent_task_queue WHERE issue_id=$1",[secondItem.issue.id]);
  expect(rows).toEqual([{id:action.task_id,agent_id:fixture.other.id,squad_id:fixture.second.id}]);
  const retry = await session.api.requestJSON<Receipt>(`/api/triage/actions/${action.id}/retry-execution`,{method:"POST",body:{}});
  expect(retry.action.task_id).toBe(action.task_id);
  expect(await session.api.countIssueDispatches(secondItem.issue.id)).toBe(1);
  await info.attach("durable quick-confirm receipts",{body:JSON.stringify({accepted,queued,retry,commands},null,2),contentType:"application/json"});
}
