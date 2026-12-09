// @vitest-environment node
import { expect, it } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { denyInboxWorkspace } from "./realtime";

it("clears every held workspace detail projection on membership denial without touching another workspace", async () => {
  const client = new QueryClient();
  const denied = "workspace-a", other = "workspace-b";
  const keys = [["inbox", denied, "list"], ["issues", denied, "detail", "issue"], ["issues", "timeline", "issue", denied], ["chat", "task-messages", "task", denied]];
  for (const key of keys) client.setQueryData(key, { private: true });
  client.setQueryData(["issues", other, "detail", "issue"], { private: "other" });
  denyInboxWorkspace(client, denied);
  for (const key of keys) {
    expect(client.getQueryData(key)).toBeUndefined();
    expect(client.getQueryState(key)?.error).toMatchObject({ status: 403 });
  }
  expect(client.getQueryData(["issues", other, "detail", "issue"])).toEqual({ private: "other" });
  client.clear();
});
