"use client";

import { useId, useState, type ReactNode } from "react";
import type { i18n as I18n } from "i18next";
import { ArrowDown, ArrowLeft, ArrowRight, Bot, Check, Circle, FileText, FolderOpen, Monitor, Server } from "lucide-react";
import { Button } from "@multica/ui/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@multica/ui/components/ui/tabs";
import { useT } from "../i18n";
import type { PageGuideContext } from "./page-guide-catalog";
import { useGuideSummary } from "./content-summary";
import { McpAssignmentExample, McpConfigurationExample, McpServiceExample } from "../mcp/mcp-welcome-examples";
import { AgentAssignmentExample, AgentDeliveryExample, AgentResponsibilityExample } from "../agents/components/agent-welcome-examples";
import { SkillAddingExample, SkillAssignmentExample, SkillReuseExample } from "../skills/components/skill-welcome-examples";
import { SquadDelegationExample, SquadHandoffExample, SquadRolesExample } from "../squads/components/squad-welcome-examples";

interface GuideStep { title: string; description: string }
interface GuideExample { title: string; description?: string; scene: ReactNode }
interface GuideDetails { steps: GuideStep[]; notes?: string[]; examples: GuideExample[] }

function ExampleRows({ items, flow = false }: { items: { title: string; body?: string }[]; flow?: boolean }) {
  return <ul className="space-y-3">
    {items.map((item, index) => <li key={`${index}:${item.title}`} className="min-w-0">
      {flow && index > 0 && <ArrowDown aria-hidden="true" className="mb-3 ml-3 size-4 text-muted-foreground" />}
      <div className="flex min-w-0 gap-3 rounded-lg border border-surface-border bg-surface p-3">
        {flow ? <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" /> : <Circle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
        <div className="min-w-0"><p className="text-body font-medium [overflow-wrap:anywhere]">{item.title}</p>
          {item.body && <p className="mt-1 text-caption leading-5 text-muted-foreground [overflow-wrap:anywhere]">{item.body}</p>}
        </div>
      </div>
    </li>)}
  </ul>;
}

/** Only reads bundled translations and presentation-only examples. */
function guideDetails(context: PageGuideContext, i18n: I18n): GuideDetails {
  const help = i18n.getFixedT(null, "page-guide");
  switch (context.id) {
    case "mcp": {
      const t = i18n.getFixedT(null, "settings");
      return {
        steps: [
          { title: t(($) => $.mcp.welcome.choose_title), description: t(($) => $.mcp.welcome.choose_description) },
          { title: t(($) => $.mcp.welcome.configure_title), description: t(($) => $.mcp.welcome.configure_description) },
          { title: t(($) => $.mcp.welcome.assign_title), description: t(($) => $.mcp.welcome.assign_description) },
        ], notes: [t(($) => $.mcp.welcome.boundary_note), t(($) => $.mcp.welcome.assignment_note)],
        examples: [
          { title: t(($) => $.mcp.welcome.choose_title), scene: <McpServiceExample /> },
          { title: t(($) => $.mcp.welcome.configure_title), scene: <McpConfigurationExample /> },
          { title: t(($) => $.mcp.welcome.assign_title), scene: <McpAssignmentExample /> },
        ],
      };
    }
    case "agents": {
      const t = i18n.getFixedT(null, "agents");
      return { steps: ["setup", "assignment", "delivery"].map((key) => {
        const part = key === "setup" ? "setup" : key === "assignment" ? "assignment" : "delivery";
        return { title: t(($) => $.welcome[part].title), description: t(($) => $.welcome[part].description) };
      }), examples: [
        { title: t(($) => $.welcome.setup.title), scene: <AgentResponsibilityExample /> },
        { title: t(($) => $.welcome.assignment.title), scene: <AgentAssignmentExample /> },
        { title: t(($) => $.welcome.delivery.title), scene: <AgentDeliveryExample /> },
      ] };
    }
    case "skills": {
      const t = i18n.getFixedT(null, "skills");
      return { steps: (["add", "assignment", "reuse"] as const).map((key) => ({ title: t(($) => $.welcome[key].title), description: t(($) => $.welcome[key].description) })), notes: [t(($) => $.welcome.reuse.snapshot)], examples: [
        { title: t(($) => $.welcome.add.title), scene: <SkillAddingExample /> },
        { title: t(($) => $.welcome.assignment.title), scene: <SkillAssignmentExample /> },
        { title: t(($) => $.welcome.reuse.title), scene: <SkillReuseExample /> },
      ] };
    }
    case "squads": {
      const t = i18n.getFixedT(null, "squads");
      return { steps: (["delegation", "roles", "handoff"] as const).map((key) => ({ title: t(($) => $.welcome[key].title), description: t(($) => $.welcome[key].description) })), examples: [
        { title: t(($) => $.welcome.delegation.title), scene: <SquadDelegationExample /> },
        { title: t(($) => $.welcome.roles.title), scene: <SquadRolesExample /> },
        { title: t(($) => $.welcome.handoff.title), scene: <SquadHandoffExample /> },
      ] };
    }
    case "chat": {
      const t = i18n.getFixedT(null, "chat");
      return { steps: [
        { title: t(($) => $.welcome.features.ideas), description: t(($) => $.welcome.features.ideas_description) },
        { title: t(($) => $.welcome.features.context), description: t(($) => $.welcome.features.context_description) },
        { title: t(($) => $.welcome.features.continue), description: t(($) => $.welcome.features.continue_description) },
      ], examples: [{ title: t(($) => $.welcome.example.title), scene: <div className="space-y-5">
        <div className="rounded-lg bg-muted p-4"><p className="text-body leading-6">{t(($) => $.welcome.example.request)}</p><p className="mt-3 flex items-center gap-2 text-caption text-muted-foreground"><FileText aria-hidden="true" className="size-4 shrink-0" />{t(($) => $.welcome.example.attachment)}</p></div>
        <div className="flex gap-3"><Bot aria-hidden="true" className="mt-1 size-5 shrink-0 text-muted-foreground" /><div className="min-w-0"><p className="text-body font-medium">{t(($) => $.welcome.example.agent)}</p><p className="mt-2 text-body">{t(($) => $.welcome.example.reply)}</p><ul className="mt-3 list-disc space-y-2 pl-4 text-caption leading-5 text-muted-foreground"><li>{t(($) => $.welcome.example.goal)}</li><li>{t(($) => $.welcome.example.steps)}</li><li>{t(($) => $.welcome.example.questions)}</li></ul><p className="mt-4 text-body leading-6">{t(($) => $.welcome.example.follow_up)}</p></div></div>
      </div> }] };
    }
    case "inbox": {
      const t = i18n.getFixedT(null, "inbox");
      return { steps: [
        { title: t(($) => $.welcome.features.progress), description: t(($) => $.welcome.features.progress_description) },
        { title: t(($) => $.welcome.features.respond), description: t(($) => $.welcome.features.respond_description) },
        { title: t(($) => $.welcome.features.organize), description: t(($) => $.welcome.features.organize_description) },
      ], examples: [{ title: t(($) => $.welcome.example.title), scene: <ExampleRows items={[
        { title: t(($) => $.welcome.example.assigned_title), body: t(($) => $.welcome.example.assigned_body) },
        { title: t(($) => $.welcome.example.mentioned_title), body: t(($) => $.welcome.example.mentioned_body) },
        { title: t(($) => $.welcome.example.completed_title), body: t(($) => $.welcome.example.completed_body) },
      ]} /> }] };
    }
    case "my-issues": {
      const t = i18n.getFixedT(null, "my-issues");
      return { steps: (["assigned", "created", "agents"] as const).map((key) => ({ title: t(($) => $.welcome.steps[key].title), description: t(($) => $.welcome.steps[key].description) })), examples: [{ title: t(($) => $.welcome.example_title), description: t(($) => $.welcome.example_description), scene: <ExampleRows items={(["member", "agent", "squad"] as const).map((key) => ({ title: t(($) => $.welcome.examples[key].title), body: t(($) => $.welcome.examples[key].assignee) }))} /> }] };
    }
    case "issues": {
      const t = i18n.getFixedT(null, "issues");
      return { steps: (["describe", "assign", "follow"] as const).map((key) => ({ title: t(($) => $.welcome.steps[key].title), description: t(($) => $.welcome.steps[key].description) })), examples: [{ title: t(($) => $.welcome.example_title), description: t(($) => $.welcome.example_description), scene: <div className="space-y-4"><dl className="grid grid-cols-2 gap-3 text-caption"><div><dt className="text-muted-foreground">{t(($) => $.welcome.creator)}</dt><dd className="mt-1">{t(($) => $.welcome.example_creator)}</dd></div><div><dt className="text-muted-foreground">{t(($) => $.welcome.assignee)}</dt><dd className="mt-1">{t(($) => $.welcome.example_assignee)}</dd></div></dl><ExampleRows flow items={(["plan", "build", "verify"] as const).map((key) => ({ title: t(($) => $.welcome.example_steps[key]) }))} /></div> }] };
    }
    case "projects": {
      const t = i18n.getFixedT(null, "projects");
      return { steps: [
        { title: t(($) => $.welcome.steps.goal), description: t(($) => $.welcome.steps.goal_description) },
        { title: t(($) => $.welcome.steps.assign), description: t(($) => $.welcome.steps.assign_description) },
        { title: t(($) => $.welcome.steps.track), description: t(($) => $.welcome.steps.track_description) },
      ], examples: [{ title: t(($) => $.welcome.example_title), description: t(($) => $.welcome.example_goal), scene: <ExampleRows items={[
        { title: t(($) => $.welcome.tasks.flow), body: t(($) => $.welcome.assignees.product_agent) },
        { title: t(($) => $.welcome.tasks.implementation), body: t(($) => $.welcome.assignees.delivery_squad) },
        { title: t(($) => $.welcome.tasks.validation), body: t(($) => $.welcome.assignees.qa_agent) },
      ]} /> }], notes: [t(($) => $.welcome.example_caption)] };
    }
    case "iterations": {
      const t = i18n.getFixedT(null, "projects");
      return { steps: [], notes: [t(($) => $.iterations.welcome.handoff)], examples: [{ title: t(($) => $.iterations.welcome.example_name), description: t(($) => $.iterations.welcome.example_progress), scene: <ExampleRows items={[
        { title: t(($) => $.iterations.welcome.tasks.first), body: t(($) => $.iterations.welcome.done) },
        { title: t(($) => $.iterations.welcome.tasks.second), body: t(($) => $.iterations.welcome.done) },
        { title: t(($) => $.iterations.welcome.tasks.third), body: t(($) => $.iterations.welcome.in_progress) },
        { title: t(($) => $.iterations.welcome.tasks.fourth), body: t(($) => $.iterations.welcome.planned) },
      ]} /> }] };
    }
    case "triage": {
      const t = i18n.getFixedT(null, "triage");
      return { steps: [
        { title: help(($) => $.triage.collect), description: help(($) => $.triage.collect_body) },
        { title: help(($) => $.triage.review), description: help(($) => $.triage.review_body) },
        { title: help(($) => $.triage.accept), description: help(($) => $.triage.accept_body) },
      ], examples: [{ title: t(($) => $.welcome.example_title), scene: <ExampleRows flow items={[
        { title: t(($) => $.welcome.example_task), body: t(($) => $.pending) },
        { title: t(($) => $.welcome.example_task), body: t(($) => $.welcome.example_list) },
      ]} /> }], notes: [t(($) => $.welcome.example_caption)] };
    }
    case "autopilots":
      return { steps: (["trigger", "execution", "review"] as const).map((key) => ({ title: help(($) => $.automation[key].title), description: help(($) => $.automation[key].body) })), notes: [help(($) => $.automation.boundary)], examples: [{ title: help(($) => $.automation.example_title), scene: <ExampleRows flow items={[
        { title: help(($) => $.automation.example_trigger) },
        { title: help(($) => $.automation.example_goal) },
        { title: help(($) => $.automation.example_result) },
      ]} /> }] };
    case "runtimes": {
      const t = i18n.getFixedT(null, "runtimes");
      return { steps: (["desktop", "remote"] as const).map((key) => ({ title: t(($) => $.welcome[key].title), description: t(($) => $.welcome[key].description) })), examples: [
        { title: t(($) => $.welcome.desktop.title), scene: <div className="rounded-lg border border-surface-border p-4"><div className="flex gap-3"><Monitor className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" /><div className="min-w-0"><p className="text-body font-medium">{t(($) => $.welcome.desktop.machine)}</p><p className="mt-1 text-caption text-muted-foreground">{t(($) => $.welcome.desktop.machine_hint)}</p></div></div><p className="mt-5 text-caption text-muted-foreground">{t(($) => $.welcome.desktop.detected)}</p><p className="mt-2 text-body">{"Claude Code · Codex"}</p></div> },
        { title: t(($) => $.welcome.remote.title), scene: <div className="space-y-4 rounded-lg border border-surface-border p-4"><Server className="size-5 text-muted-foreground" aria-hidden="true" /><p className="text-body">{t(($) => $.welcome.remote.install_hint)}</p><p className="flex items-start gap-2 text-caption text-success-foreground"><Check className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{t(($) => $.welcome.remote.connected)}</p></div> },
      ] };
    }
    case "marketplace": {
      const t = i18n.getFixedT(null, "layout");
      const kind = context.variant === "skills" ? "skills" : context.variant === "squad-templates" ? "squad_templates" : context.variant === "agent-templates" ? "agent_templates" : "mcp";
      return { steps: [], examples: [{ title: t(($) => $.marketplace.example.task), description: t(($) => $.marketplace[kind].setup), scene: <div className="space-y-5 rounded-lg border border-surface-border p-4"><div className="flex items-center gap-2 text-body font-medium"><FolderOpen aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />{t(($) => $.marketplace[kind].resource)}</div><p className="text-body leading-6 text-muted-foreground">{t(($) => $.marketplace[kind].outcome)}</p></div> }] };
    }
    case "usage":
      return { steps: [], notes: context.variant === "errors" ? [help(($) => $.usage.rank)] : [], examples: context.variant === "errors" ? [{ title: help(($) => $.usage.example_title), scene: <p className="text-body leading-7">{help(($) => $.usage.example_body)}</p> }] : [] };
    case "settings":
      return { steps: [], examples: [] };
    case "collaboration":
    case "collaboration-notifications": {
      const t = i18n.getFixedT(null, "collaboration");
      const view = context.id === "collaboration-notifications" ? "notifications" : context.variant === "participating" ? "participating" : "current";
      return { steps: (["first", "second", "third"] as const).map((key) => ({ title: t(($) => $.welcome[view].steps[key].title), description: t(($) => $.welcome[view].steps[key].description) })), notes: [t(($) => $.welcome.guide.access), t(($) => $.welcome.guide.third)], examples: [{ title: t(($) => $.welcome.example.title), description: t(($) => $.welcome[view].exampleDescription), scene: <ExampleRows flow items={(["first", "second", "third"] as const).map((key) => ({ title: t(($) => $.welcome[view].example[key].title), body: t(($) => $.welcome[view].example[key].description) }))} /> }] };
    }
  }
}

function GuideExamples({ examples }: { examples: GuideExample[] }) {
  const { t } = useT("page-guide");
  const [index, setIndex] = useState(0);
  const id = useId();
  const active = examples[index] ?? examples[0];
  if (!active) return null;
  return <section aria-label={t(($) => $.examples)} className="space-y-4">
    <div id={id} role="group" aria-label={active.title} className="min-w-0 space-y-4 rounded-xl border border-surface-border p-4">
      <p className="text-caption font-medium text-muted-foreground">{t(($) => $.example)}</p>
      <h3 className="text-title-sm font-semibold [overflow-wrap:anywhere]">{active.title}</h3>
      {active.description && <p className="text-body leading-6 text-muted-foreground">{active.description}</p>}
      <div className="@container min-w-0 [overflow-wrap:anywhere]">{active.scene}</div>
    </div>
    {examples.length > 1 && <div className="flex items-center justify-between gap-3">
      <p role="status" aria-live="polite" aria-atomic="true" className="min-w-0 text-caption text-muted-foreground">{t(($) => $.position, { number: index + 1, total: examples.length, title: active.title })}</p>
      <div className="flex shrink-0 gap-1.5"><Button type="button" variant="outline" size="icon" className="size-11" disabled={index === 0} aria-label={t(($) => $.previous)} aria-controls={id} onClick={() => setIndex((current) => Math.max(0, current - 1))}><ArrowLeft aria-hidden="true" className="size-4" /></Button><Button type="button" variant="outline" size="icon" className="size-11" disabled={index === examples.length - 1} aria-label={t(($) => $.next)} aria-controls={id} onClick={() => setIndex((current) => Math.min(examples.length - 1, current + 1))}><ArrowRight aria-hidden="true" className="size-4" /></Button></div>
    </div>}
    <p className="text-caption leading-5 text-muted-foreground">{t(($) => $.example_note)}</p>
  </section>;
}

export default function PageGuideBody({ context }: { context: PageGuideContext }) {
  const { t, i18n } = useT("page-guide");
  const summary = useGuideSummary(context);
  const details = guideDetails(context, i18n);
  const overview = <div className="space-y-6">
    {details.steps.length > 0 ? <ul className="space-y-5">{details.steps.map((step) => <li key={step.title}><h3 className="text-body font-semibold">{step.title}</h3><p className="mt-1.5 text-body leading-6 text-muted-foreground">{step.description}</p></li>)}</ul>
      : <ul className="list-disc space-y-3 pl-5 text-body leading-6 text-muted-foreground">{summary.points.map((point) => <li key={point}>{point}</li>)}</ul>}
    {summary.distinction && <section className="rounded-lg bg-muted p-4"><h3 className="text-body font-medium">{summary.distinction.title}</h3><p className="mt-2 text-body leading-6 text-muted-foreground">{summary.distinction.body}</p></section>}
    {details.notes && <div className="space-y-3 text-caption leading-5 text-muted-foreground">{details.notes.map((note) => <p key={note}>{note}</p>)}</div>}
  </div>;
  return <div className="min-w-0 space-y-7 [overflow-wrap:anywhere]">
    <div><h2 className="text-title-lg font-semibold">{summary.title}</h2><p className="mt-3 text-body leading-7 text-muted-foreground">{summary.purpose}</p></div>
    {details.examples.length > 0 ? <Tabs defaultValue="overview" className="min-w-0 gap-5"><TabsList variant="line" aria-label={summary.title}><TabsTrigger value="overview" className="min-h-11">{t(($) => $.overview)}</TabsTrigger><TabsTrigger value="examples" className="min-h-11">{t(($) => $.examples)}</TabsTrigger></TabsList><TabsContent value="overview">{overview}</TabsContent><TabsContent value="examples"><GuideExamples key={`${context.id}:${context.variant ?? ""}`} examples={details.examples} /></TabsContent></Tabs> : overview}
  </div>;
}
