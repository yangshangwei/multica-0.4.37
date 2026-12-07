// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { ApiClient, setApiInstance } from "../api";
import { collaborationScope } from "./access";
import { parseCollaborationMemory, parseCollaborationMemoryVersion } from "./memory-schema";
import { personalWorkMaterialsOptions, personalWorkMaterialText, previewPersonalWorkMaterials, type PersonalWorkMaterial } from "./personal-work-materials";
const id = "00000000-0000-4000-8000-000000000001";
vi.mock("../auth", () => ({ useAuthStore: { getState: () => ({ user: { id: "00000000-0000-4000-8000-000000000001" } }) } }));
const clients: QueryClient[] = [];
afterEach(() => { clients.splice(0).forEach((client) => client.clear()); vi.restoreAllMocks(); });
const material = (content: string): PersonalWorkMaterial => ({ reference: { kind: "memory", version: "7", sha256: "a".repeat(64) }, latestVersion: "8", content });
it("strips private navigation, attachments and executable mentions before the copy preview", () => {
  const text = personalWorkMaterialText([material('Useful [source](/account?view=current&issue=private#memory-v7) [file](/api/attachments/private) [@\u0020id="agent" label="Agent"] ![image](https://image.invalid/x) https://server.example/account?issue=private [guide](https://docs.example/guide)')]);
  expect(text).toContain("Useful source file Agent"); expect(text).toContain("https://docs.example/guide");
  for (const privateValue of ["private", "mention:", "id=", "image.invalid", "/account", "/attachments"]) expect(text).not.toContain(privateValue);
});
it("previews append and replacement without silently replacing manually authored text", () => {
  expect(previewPersonalWorkMaterials("My requirements", [material("Selected notes")], "append")).toBe("My requirements\n\nSelected notes");
  expect(previewPersonalWorkMaterials("My requirements", [material("Selected notes")], "replace")).toBe("Selected notes");
  expect(previewPersonalWorkMaterials("My requirements", [], "append")).toBe("My requirements");
});
it("retains exact historical content and reports the independently read latest version", async () => {
  const api = new ApiClient("https://materials.example"); setApiInstance(api);
  const client = new QueryClient(); clients.push(client); const scope = collaborationScope(id);
  const author = { kind: "member", member: { user_id: id, name: "Author", avatar_url: "", external: false } };
  vi.spyOn(api, "getCollaborationMemoryVersion").mockResolvedValue(parseCollaborationMemoryVersion({ issue_id: id, version: "7", current_version: "8", content: "Exact old body", bytes: 14,
    max_bytes: 131072, author, created_at: "2026-12-07T00:00:00Z", restored_from_version: null, purged: false, purged_at: null, purged_by: null, purged_by_admin: false })!);
  vi.spyOn(api, "getCollaborationMemory").mockResolvedValue(parseCollaborationMemory({ issue_id: id, version: "8", content: "New body", bytes: 8, max_bytes: 131072,
    author, created_at: "2026-12-07T00:00:00Z", restored_from_version: null, can_edit: true, can_purge: false })!);
  const options = personalWorkMaterialsOptions(client, scope, id, [{ kind: "memory", issue_id: id, version: "7" }]);
  const result = await client.fetchQuery(options);
  expect(result).toMatchObject([{ content: "Exact old body", latestVersion: "8", reference: { kind: "memory", version: "7" } }]);
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("Exact old body"));
  expect(result[0]?.reference.sha256).toBe(Buffer.from(hash).toString("hex"));
  expect(options.gcTime).toBe(0);
});
