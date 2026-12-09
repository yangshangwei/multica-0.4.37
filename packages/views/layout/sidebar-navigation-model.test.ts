// @vitest-environment node
import { describe, expect, it } from "vitest";
import { SIDEBAR_NAVIGATION_ENTRIES, sidebarEntryAvailability, sidebarEntryHref, currentSidebarEntry, sidebarMoreIsActive, personalNav, workNav, aiTeamNav, resourceNav, bottomNav } from "./sidebar-navigation-model";

describe("sidebar navigation catalog", () => {
  it("preserves the complete directory and exposes every customizable module", () => {
    expect(personalNav.map(x => x.key)).toEqual(["myIssues"]);
    expect(workNav.map(x => x.key)).toEqual(["issues", "projects", "iterations", "triage"]);
    expect(aiTeamNav.map(x => x.key)).toEqual(["agents", "squads", "autopilots"]);
    expect(resourceNav.map(x => x.key)).toEqual(["skills", "mcp", "runtimes", "marketplace"]);
    expect(bottomNav.map(x => x.key)).toEqual(["usage", "settings"]);
    expect(Object.keys(SIDEBAR_NAVIGATION_ENTRIES)).toHaveLength(15);
    expect(sidebarEntryHref("projects", "acme")).toBe("/acme/projects");
    expect(sidebarEntryHref("collaboration", "acme")).toBeNull();
  });
  it("never guesses unknown capabilities or requires workspace membership for collaboration", () => {
    expect(sidebarEntryAvailability("collaboration", {hasWorkspace:false})).toBe("available");
    expect(sidebarEntryAvailability("projects", {hasWorkspace:false})).toBe("unavailable");
    expect(sidebarEntryAvailability("iterations", {hasWorkspace:true})).toBe("unknown");
    expect(sidebarEntryAvailability("iterations", {hasWorkspace:true,iterationEnabled:false})).toBe("unavailable");
    expect(sidebarEntryAvailability("triage", {hasWorkspace:true,triageEnabled:true})).toBe("available");
  });
  it("keeps child routes selected and marks unpinned current destinations in More", () => {
    expect(currentSidebarEntry("/acme/projects/one?view=x#anchor", "acme")).toBe("projects");
    expect(sidebarMoreIsActive("/acme/projects/one", "acme", ["myIssues"])).toBe(true);
    expect(sidebarMoreIsActive("/acme/projects/one", "acme", ["myIssues","projects"])).toBe(false);
    expect(sidebarMoreIsActive("/acme/settings", "acme", ["myIssues"])).toBe(false);
  });
  it("respects account query/hash semantics and excludes notifications and administration", () => {
    expect(currentSidebarEntry("/account?view=participating", null)).toBe("collaboration");
    expect(currentSidebarEntry("/account?view=current&issue=11111111-1111-4111-8111-111111111111#description", null)).toBe("collaboration");
    expect(currentSidebarEntry("/account?view=notifications", null)).toBeNull();
    expect(currentSidebarEntry("/account?view=inbox&source=collaboration&filter=all", null)).toBeNull();
    expect(currentSidebarEntry("/account?administration=collaboration", null)).toBeNull();
  });
});
