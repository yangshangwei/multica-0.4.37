import { parseAccountPath, paths } from "@multica/core/paths";
import { pageGuideDocsHref, type GuideId, type PageGuideContext } from "./page-guide-catalog";

export interface PageGuideRouteContext {
  pathname: string;
  searchParams: URLSearchParams;
  hash?: string;
  workspaceSlug: string | null;
  myIssuesScope?: string;
  issuesScope?: string;
  settings?: { variant: string; label?: string };
}

/** Recognize real menu routes, never the sidebar's preview workspace. */
export function resolvePageGuideContext(input: PageGuideRouteContext): PageGuideContext | null {
  const { pathname, searchParams, workspaceSlug } = input;
  const account = parseAccountPath(`${pathname}${searchParams.size ? `?${searchParams}` : ""}${input.hash ?? ""}`);
  if (account) {
    if (account.administration) return null;
    if (account.view === "inbox") return { id: "inbox", variant: account.inboxFilter === "snoozed" || account.inboxFilter === "archived" ? account.inboxFilter : "inbox" };
    return account.view === "notifications"
      ? { id: "inbox", variant: account.notificationView === "archived" || account.notificationView === "snoozed" ? account.notificationView : "inbox" }
      : { id: "collaboration", variant: account.view };
  }
  if (!workspaceSlug) return null;
  const ws = paths.workspace(workspaceSlug);
  const candidates: readonly [GuideId, string][] = [
    ["chat", ws.chat()], ["inbox", ws.inbox()], ["my-issues", ws.myIssues()],
    ["issues", ws.issues()], ["projects", ws.projects()], ["iterations", ws.iterations()],
    ["triage", ws.triage()], ["agents", ws.agents()], ["squads", ws.squads()],
    ["autopilots", ws.autopilots()], ["skills", ws.skills()], ["mcp", ws.mcp()],
    ["runtimes", ws.runtimes()], ["marketplace", ws.marketplace()],
    ["usage", ws.usage()], ["settings", ws.settings()],
  ];
  const match = candidates.find(([, href]) => pathname === href || pathname.startsWith(`${href}/`));
  if (!match) return null;
  const [id] = match;
  let variant: string | undefined;
  switch (id) {
    case "my-issues": variant = ["all", "assigned", "created", "agents"].includes(input.myIssuesScope ?? "") ? input.myIssuesScope : "assigned"; break;
    case "issues": variant = input.issuesScope === "members" || input.issuesScope === "agents" ? input.issuesScope : "all"; break;
    case "inbox": variant = searchParams.get("view") === "archived" || searchParams.get("view") === "snoozed" ? searchParams.get("view")! : "inbox"; break;
    case "marketplace": variant = ["skills", "squad-templates", "agent-templates"].includes(searchParams.get("type") ?? "") ? searchParams.get("type")! : "mcp"; break;
    case "usage": variant = searchParams.get("tab") === "errors" ? "errors" : "usage"; break;
    case "settings": return { id, ...input.settings ?? { variant: "overview" } };
  }
  return { id, ...(variant ? { variant } : {}), docsHref: pageGuideDocsHref(id, workspaceSlug) };
}
