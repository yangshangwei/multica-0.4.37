// @vitest-environment node
import { describe, expect, it } from "vitest";
import { resolvePageGuideContext } from "./page-guide-context";
import { pageGuideDocsHref } from "./page-guide-catalog";

const context = (path: string, extra: Partial<Parameters<typeof resolvePageGuideContext>[0]> = {}) => {
  const url = new URL(path, "https://test.invalid");
  return resolvePageGuideContext({ pathname: url.pathname, searchParams: url.searchParams, hash: url.hash, workspaceSlug: "acme", ...extra });
};

describe("page introduction context", () => {
  it.each([
    ["chat", "chat"], ["inbox", "inbox"], ["my-issues", "my-issues"], ["issues", "issues"],
    ["projects", "projects"], ["iterations", "iterations"], ["triage", "triage"], ["agents", "agents"],
    ["squads", "squads"], ["autopilots", "autopilots"], ["skills", "skills"], ["mcp", "mcp"],
    ["runtimes", "runtimes"], ["marketplace", "marketplace"], ["usage", "usage"], ["settings", "settings"],
  ])("resolves the real %s menu", (path, id) => {
    expect(context(`/acme/${path}`)?.id).toBe(id);
    expect(context(`/foreign/${path}`)).toBeNull();
  });

  it("provides a module overview on detail routes without prefix collisions", () => {
    expect(context("/acme/issues/ISS-12")?.id).toBe("issues");
    expect(context("/acme/issues-extra")).toBeNull();
    expect(context("/acme/docs")).toBeNull();
    expect(context("/admin")).toBeNull();
  });

  it.each([
    ["/account", "collaboration", "current"],
    ["/account?view=participating", "collaboration", "participating"],
    ["/account?view=notifications&filter=archived", "inbox", "archived"],
    ["/account?view=inbox", "inbox", "inbox"],
    ["/account?view=inbox&source=collaboration&filter=unread", "inbox", "inbox"],
    ["/account?view=inbox&source=workspace&workspace=11111111-1111-4111-8111-111111111111&filter=snoozed", "inbox", "snoozed"],
  ])("is account safe at %s", (path, id, variant) => {
    expect(context(path, { workspaceSlug: null })).toEqual({ id, variant });
  });

  it("does not invent guides for administration, invalid account views or unaffiliated workspace paths", () => {
    expect(context("/account?administration=collaboration")).toBeNull();
    expect(context("/account?view=unknown")).toBeNull();
    expect(context("/acme/mcp", { workspaceSlug: null })).toBeNull();
  });

  it("normalizes semantic variants using existing client state rather than filters", () => {
    expect(context("/acme/my-issues?search=one", { myIssuesScope: "created" })?.variant).toBe("created");
    expect(context("/acme/my-issues", { myIssuesScope: "bad" })?.variant).toBe("assigned");
    expect(context("/acme/issues", { issuesScope: "agents" })?.variant).toBe("agents");
    expect(context("/acme/inbox?view=snoozed")?.variant).toBe("snoozed");
    expect(context("/acme/inbox?view=bogus")?.variant).toBe("inbox");
    expect(context("/acme/marketplace?type=agent-templates")?.variant).toBe("agent-templates");
    expect(context("/acme/marketplace?type=bogus")?.variant).toBe("mcp");
    expect(context("/acme/usage?tab=errors")?.variant).toBe("errors");
    expect(context("/acme/iterations?tab=history")?.variant).toBeUndefined();
    expect(context("/acme/settings?tab=github", { settings: { variant: "integrations" } })).toEqual({ id: "settings", variant: "integrations" });
  });

  it("offers only actual workspace docs destinations", () => {
    expect(pageGuideDocsHref("mcp", "acme")).toBe("/acme/docs/mcp");
    expect(pageGuideDocsHref("mcp", null)).toBeUndefined();
    expect(pageGuideDocsHref("collaboration", "acme")).toBeUndefined();
    expect(pageGuideDocsHref("settings", "acme")).toBeUndefined();
  });
});
