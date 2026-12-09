// @vitest-environment node
import { QueryClient } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { workspaceListOptions } from "../workspace/queries";
import { systemNotificationInboxPath } from "./notification-path";

const workspaceId = "11111111-1111-4111-8111-111111111111";
const issueId = "22222222-2222-4222-8222-222222222222";
const itemId = "33333333-3333-4333-8333-333333333333";
const fields = { name: "Inbox fixture", description: null, context: null, settings: {}, repos: [], issue_prefix: "TEST", avatar_url: null, created_at: "2026-12-09T00:00:00Z", updated_at: "2026-12-09T00:00:00Z" };

it("uses the cached source workspace and exact message synchronously without a request", () => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  const fetch = vi.spyOn(client, "fetchQuery");
  client.setQueryData(workspaceListOptions().queryKey, [{ ...fields, id: workspaceId, slug: "original" }, { ...fields, id: issueId, slug: "current" }]);
  expect(systemNotificationInboxPath(client, { slug: "original", itemId, issueKey: issueId })).toBe(
    `/account?view=inbox&source=workspace&workspace=${workspaceId}&filter=all&item=${itemId}&issue=${issueId}`,
  );
  expect(systemNotificationInboxPath(client, { slug: "original", itemId, issueKey: itemId })).toBe(
    `/account?view=inbox&source=workspace&workspace=${workspaceId}&filter=all&item=${itemId}`,
  );
  expect(systemNotificationInboxPath(client, { slug: "removed", itemId, issueKey: issueId })).toBe(`/removed/inbox?issue=${issueId}&item=${itemId}`);
  expect(fetch).not.toHaveBeenCalled();
});

it("opens the original source immediately with both identities when the directory is cold", () => {
  const client = new QueryClient();
  const fetch = vi.spyOn(client, "fetchQuery");
  expect(systemNotificationInboxPath(client, { slug: "original", itemId, issueKey: issueId })).toBe(`/original/inbox?issue=${issueId}&item=${itemId}`);
  expect(systemNotificationInboxPath(client, { slug: "original", itemId, issueKey: itemId })).toBe(`/original/inbox?issue=${itemId}&item=${itemId}`);
  expect(fetch).not.toHaveBeenCalled();
});

it("ignores an unresolved source without reading the directory", () => {
  const client = new QueryClient();
  const read = vi.spyOn(client, "getQueryData");
  expect(systemNotificationInboxPath(client, { slug: "", itemId, issueKey: issueId })).toBeNull();
  expect(read).not.toHaveBeenCalled();
});

it("keeps non-UUID legacy selectors recoverable rather than throwing from a cached account path", () => {
  const client = new QueryClient();
  client.setQueryData(workspaceListOptions().queryKey, [{ ...fields, id: workspaceId, slug: "original" }]);
  expect(systemNotificationInboxPath(client, { slug: "original", itemId, issueKey: "SRC-17" })).toBe(`/original/inbox?issue=SRC-17&item=${itemId}`);
});
