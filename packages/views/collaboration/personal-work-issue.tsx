"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, api } from "@multica/core/api";
import { personalWorkIssueOptions, preparePersonalWorkCreation, executePersonalWorkCreation, personalWorkPlainText, preparePersonalWorkTransfer, readPersonalWorkCreations, readPersonalWorkForm, savePersonalWorkForm, personalWorkDraftRevision, subscribePersonalWorkDrafts, isCollaborationScopeCurrent, type PersonalWorkCreationDraft, type PersonalWorkIssue, type PersonalWorkForm, type CollaborationIssue, type CollaborationScope } from "@multica/core/collaboration";
import { workspaceListOptions, agentListOptions, memberListOptions } from "@multica/core/workspace/queries";
import { useIssueDraftStore } from "@multica/core/issues/stores/draft-store";
import { isAgentRuntimeBound } from "@multica/core/agents";
import { canAssignAgentToIssue } from "@multica/core/permissions";
import { WorkspaceSlugProvider, paths } from "@multica/core/paths";
import type { Workspace } from "@multica/core/types";
import { Button } from "@multica/ui/components/ui/button";
import { Input } from "@multica/ui/components/ui/input";
import { Textarea } from "@multica/ui/components/ui/textarea";
import { Dialog, DialogContent, DialogTitle } from "@multica/ui/components/ui/dialog";
import { ArrowUpRight } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@multica/ui/components/ui/select";
import { StatusPicker } from "../issues/components/pickers/status-picker";
import { useNavigation } from "../navigation";
import { useT } from "../i18n";

export function PersonalWorkIssueEntry({ scope, issue }: { scope: CollaborationScope; issue: CollaborationIssue }) {
  if (issue.personal_work_issue_version !== 1 || issue.human_delivery_version !== 1 || issue.handler.user_id !== scope.userId) return null;
  return <PersonalWorkIssueContent key={`${scope.apiScope}:${scope.userId}:${issue.id}`} scope={scope} issue={issue} />;
}

function PersonalWorkIssueContent({ scope, issue }: { scope: CollaborationScope; issue: CollaborationIssue }) {
  const { t } = useT("collaboration");
  const navigation = useNavigation();
  const client = useQueryClient();
  const query = useQuery(personalWorkIssueOptions(client, scope, issue.id));
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [conflict, setConflict] = useState(false);
  useSyncExternalStore(subscribePersonalWorkDrafts, personalWorkDraftRevision, () => 0);
  let retained: PersonalWorkCreationDraft[] = [];
  try { retained = readPersonalWorkCreations({ ...scope, issueId: issue.id }); } catch { /* The creation dialog shows storage failure. */ }
  const decision = issue.delivery?.latest?.decision;
  function navigate(result: PersonalWorkIssue) {
    if (isCollaborationScopeCurrent(scope) && result.state === "available") navigation.push(paths.workspace(result.work_issue.workspace_slug).issueDetail(result.work_issue.id));
  }
  async function continueWork(withRevision: boolean) {
    setBusy(true); setFailed(false);
    try {
      const fresh = await query.refetch();
      if (fresh.error || !fresh.data || fresh.data.state !== "available" || !isCollaborationScopeCurrent(scope)) throw new Error("Work issue unavailable");
      if (withRevision && decision?.kind === "returned" && decision.target_user_id === scope.userId && decision.reason) {
        preparePersonalWorkTransfer({ ...scope, issueId: issue.id }, { kind: "revision", target: { workspaceId: fresh.data.work_issue.workspace_id, issueId: fresh.data.work_issue.id }, decisionId: `${decision.submission_id}:${decision.event_seq}`, content: decision.reason });
      }
      navigate(fresh.data);
    } catch { setFailed(true); } finally { setBusy(false); }
  }
  if (query.error) return <p role="status" className="text-caption text-muted-foreground">{t(($) => $.personalWork.failed)} <Button variant="link" onClick={() => void query.refetch()}>{t(($) => $.personalWork.refresh)}</Button></p>;
  if (!query.data) return null;
  return <div className="space-y-2">
    {retained.length > 0 && !open && retained.map((draft) => <PersonalWorkRecovery key={draft.input.request_id} scope={scope} draft={draft} navigate={navigate} />)}
    {conflict && <p role="status">{t(($) => $.personalWork.existing)}</p>}
    {query.data.state === "create" && <Button variant="outline" className="h-auto min-h-8 max-w-full whitespace-normal py-1.5 pointer-coarse:min-h-11" onClick={() => setOpen(true)}>{t(($) => $.personalWork.useAgent)}</Button>}
    {query.data.state === "unavailable" && <p role="status" className="text-caption text-muted-foreground">{t(($) => $.personalWork.unavailable)}</p>}
    {query.data.state === "available" && <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2"><span className="min-w-0 text-body [overflow-wrap:anywhere]">{t(($) => $.personalWork.linked, { identifier: query.data.work_issue.identifier })}</span><div className="flex min-w-0 flex-wrap items-center gap-2"><Button variant="outline" className="h-auto min-h-8 max-w-full whitespace-normal py-1.5 pointer-coarse:min-h-11" disabled={busy} onClick={() => void continueWork(false)}>{t(($) => $.personalWork.continue)}<ArrowUpRight aria-hidden="true" className="size-3.5" /></Button>
      {decision?.kind === "returned" && decision.target_user_id === scope.userId && decision.reason && <Button variant="outline" className="h-auto min-h-8 max-w-full whitespace-normal py-1.5 pointer-coarse:min-h-11" disabled={busy} onClick={() => void continueWork(true)}>{t(($) => $.personalWork.revision)}</Button>}
      </div>
    </div>}
    {failed && <p role="alert">{t(($) => $.personalWork.failed)}</p>}
    <Dialog open={open} onOpenChange={setOpen}>{open && <PersonalWorkCreation scope={scope} issue={issue} close={() => setOpen(false)} navigate={navigate} onConflict={() => { setConflict(true); setOpen(false); }} />}</Dialog>
  </div>;
}

function PersonalWorkCreation({ scope, issue, close, navigate, onConflict }: { scope: CollaborationScope; issue: CollaborationIssue; close: () => void; navigate: (result: PersonalWorkIssue) => void; onConflict: () => void }) {
  const { t } = useT("collaboration");
  const workspaces = useQuery(workspaceListOptions());
  const [workspaceId, setWorkspaceId] = useState("");
  const workspace = workspaces.data?.find((item) => item.id === workspaceId);
  useSyncExternalStore(subscribePersonalWorkDrafts, personalWorkDraftRevision, () => 0);
  const draftScope = { server: scope.server, userId: scope.userId, issueId: issue.id };
  let pending: PersonalWorkCreationDraft[] = [];
  let storageFailed = false;
  try { pending = readPersonalWorkCreations(draftScope); } catch { storageFailed = true; }
  return <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden sm:max-w-2xl" style={{ WebkitAppRegion: "no-drag" } as CSSProperties}>
    <DialogTitle className="shrink-0 pr-24">{t(($) => $.personalWork.title)}</DialogTitle>
    <div className="shrink-0 space-y-4">
    {storageFailed && <p role="alert">{t(($) => $.personalWork.storageError)}</p>}
    {pending.map((draft) => <PersonalWorkRecovery key={draft.input.request_id} scope={scope} draft={draft} navigate={navigate} />)}
    <label className="block space-y-2 text-body">{t(($) => $.personalWork.workspace)}
      <Select value={workspaceId} onValueChange={(value) => setWorkspaceId(value ?? "")} disabled={pending.length > 0 || storageFailed} items={(workspaces.data ?? []).map((item) => ({ value: item.id, label: item.name }))}>
        <SelectTrigger aria-label={t(($) => $.personalWork.workspace)}><SelectValue placeholder={t(($) => $.personalWork.chooseWorkspace)} /></SelectTrigger>
        <SelectContent>{workspaces.data?.map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent>
      </Select>
    </label>
    {workspaces.error && <p role="alert">{t(($) => $.personalWork.failed)} <Button variant="link" onClick={() => void workspaces.refetch()}>{t(($) => $.personalWork.refresh)}</Button></p>}
    {workspaces.isSuccess && workspaces.data.length === 0 && <p role="status">{t(($) => $.personalWork.noWorkspace)}</p>}
    </div>
    {workspace ? <WorkspaceSlugProvider slug={workspace.slug}><PersonalWorkCreationFields key={workspace.id} scope={scope} issue={issue} workspace={workspace} locked={pending.length > 0 || storageFailed} navigate={navigate} onConflict={onConflict} onCancel={close} /></WorkspaceSlugProvider>
      : <Button variant="outline" onClick={close}>{t(($) => $.personalWork.cancel)}</Button>}
  </DialogContent>;
}

function PersonalWorkRecovery({ scope, draft, navigate }: { scope: CollaborationScope; draft: PersonalWorkCreationDraft; navigate: (result: PersonalWorkIssue) => void }) {
  const { t } = useT("collaboration");
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function run(recovery: boolean) {
    setBusy(true); setFailed(false);
    try { navigate(await executePersonalWorkCreation(client, scope, draft, recovery)); } catch { setFailed(true); } finally { setBusy(false); }
  }
  return <div className="space-y-2"><p role="status">{t(($) => $.personalWork.unknown)}</p><div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={() => void run(true)}>{t(($) => $.personalWork.recover)}</Button><Button variant="outline" disabled={busy} onClick={() => void run(false)}>{t(($) => $.personalWork.retry)}</Button></div>{failed && <p role="alert">{t(($) => $.personalWork.failed)}</p>}</div>;
}

function PersonalWorkCreationFields({ scope, issue, workspace, locked, navigate, onConflict, onCancel }: { scope: CollaborationScope; issue: CollaborationIssue; workspace: Workspace; locked: boolean; navigate: (result: PersonalWorkIssue) => void; onConflict: () => void; onCancel: () => void }) {
  const { t } = useT("collaboration");
  const client = useQueryClient();
  const agents = useQuery(agentListOptions(workspace.id));
  const members = useQuery(memberListOptions(workspace.id));
  const role = members.data?.find((member) => member.user_id === scope.userId)?.role ?? null;
  const callable = (agents.data ?? []).filter((agent) => !agent.archived_at && isAgentRuntimeBound(agent) && canAssignAgentToIssue(agent, { userId: scope.userId, role }).allowed);
  const [storageError, setStorageError] = useState(false);
  const [form, setForm] = useState<PersonalWorkForm>(() => {
    const draftScope = { server: scope.server, userId: scope.userId, issueId: issue.id };
    const initial: PersonalWorkForm = { kind: "form", scope: draftScope, targetWorkspaceId: workspace.id, agentId: "", title: personalWorkPlainText(issue.title), description: personalWorkPlainText(issue.description), status: "todo", priority: "none" };
    try { return readPersonalWorkForm(draftScope, workspace.id) ?? initial; }
    catch { setStorageError(true); return initial; }
  });
  useEffect(() => { useIssueDraftStore.getState().beginIsolatedDraft(); return () => useIssueDraftStore.getState().endIsolatedDraft(); }, []);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const selectedAgent = callable.find((agent) => agent.id === form.agentId);
  const preview = useQuery({ queryKey: ["personal-work-preview", scope.apiScope, scope.userId, workspace.id, form.agentId, form.status], queryFn: ({ signal }) => api.previewIssueTrigger({ isCreate: true, assigneeType: "agent", assigneeId: form.agentId, status: form.status }, { workspaceId: workspace.id, signal }), enabled: Boolean(selectedAgent), retry: false });
  function update(patch: Partial<PersonalWorkForm>) {
    const next = { ...form, ...patch }; setForm(next); setErrorCode(null);
    try { savePersonalWorkForm(next); setStorageError(false); } catch { setStorageError(true); }
  }
  async function create(allowDuplicate = false) {
    if (sending.current || locked || !selectedAgent) return;
    sending.current = true; setBusy(true); setErrorCode(null);
    try {
      const draft = preparePersonalWorkCreation(scope, issue, { target_workspace_id: workspace.id, agent_id: selectedAgent.id, title: form.title, description: form.description, status: form.status, priority: form.priority, allow_duplicate: allowDuplicate });
      const result = await executePersonalWorkCreation(client, scope, draft);
      navigate(result);
    } catch (error) {
      const code = error instanceof ApiError && error.body && typeof error.body === "object" && "code" in error.body ? String(error.body.code) : "unknown";
      setErrorCode(code);
      if (code === "work_issue_exists") { onConflict(); void client.invalidateQueries({ queryKey: personalWorkIssueOptions(client, scope, issue.id).queryKey }); }
    } finally { sending.current = false; setBusy(false); }
  }
  const disabled = busy || locked || storageError || !selectedAgent || !form.title.trim() || !preview.data || Boolean(preview.error) || preview.isFetching;
  return <div className="flex min-h-0 flex-1 flex-col gap-4">
    <div className="-m-1 min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-1">
    <label className="block space-y-2 text-body">{t(($) => $.personalWork.agent)}<Select value={selectedAgent?.id ?? ""} onValueChange={(value) => update({ agentId: value ?? "" })} disabled={locked || busy} items={callable.map((agent) => ({ value: agent.id, label: agent.name }))}><SelectTrigger aria-label={t(($) => $.personalWork.agent)}><SelectValue placeholder={t(($) => $.personalWork.chooseAgent)} /></SelectTrigger><SelectContent>{callable.map((agent) => <SelectItem key={agent.id} value={agent.id}>{agent.name}</SelectItem>)}</SelectContent></Select></label>
    {agents.isSuccess && members.isSuccess && callable.length === 0 && <p role="status">{t(($) => $.personalWork.noAgent)}</p>}
    <label className="block space-y-2 text-body">{t(($) => $.personalWork.issueTitle)}<Input aria-label={t(($) => $.personalWork.issueTitle)} disabled={locked || busy} value={form.title} onChange={(event) => update({ title: event.target.value })} /></label>
    <label className="block space-y-2 text-body">{t(($) => $.personalWork.requirements)}<Textarea aria-label={t(($) => $.personalWork.requirements)} disabled={locked || busy} value={form.description} onChange={(event) => update({ description: event.target.value })} className="min-h-60 group-data-[maximized=true]/popup:min-h-[45dvh]" /></label>
    <div className={locked || busy ? "pointer-events-none opacity-60" : ""}><StatusPicker status={form.status} onUpdate={(patch) => { if (!locked && !busy && patch.status) update({ status: patch.status }); }} /></div>
    <p className="text-caption text-muted-foreground">{t(($) => $.personalWork.audience, { workspace: workspace.name })}</p>
    {selectedAgent && <p role="status" className="text-caption text-muted-foreground">{preview.isFetching ? t(($) => $.personalWork.previewLoading) : preview.error ? t(($) => $.personalWork.previewFailed) : preview.data ? preview.data.total_count > 0 ? t(($) => $.personalWork.willRun) : t(($) => $.personalWork.parked) : ""}</p>}
    {(preview.error || agents.error || members.error) && <Button variant="outline" onClick={() => { void preview.refetch(); void agents.refetch(); void members.refetch(); }}>{t(($) => $.personalWork.refresh)}</Button>}
    {storageError && <p role="alert">{t(($) => $.personalWork.storageError)}</p>}
    {errorCode && <p role="alert">{errorCode === "active_duplicate_issue" ? t(($) => $.personalWork.duplicate) : errorCode === "work_issue_exists" ? t(($) => $.personalWork.existing) : t(($) => $.personalWork.failed)}</p>}
    </div>
    <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-border pt-4">
      <Button variant="outline" onClick={onCancel}>{t(($) => $.personalWork.cancel)}</Button>
      <Button disabled={disabled} onClick={() => void create(errorCode === "active_duplicate_issue")}>{errorCode === "active_duplicate_issue" ? t(($) => $.personalWork.confirmDuplicate) : t(($) => $.personalWork.create)}</Button>
    </div>
  </div>;
}
