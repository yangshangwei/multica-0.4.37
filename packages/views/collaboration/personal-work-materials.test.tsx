import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiClient, ApiError, setApiInstance } from "@multica/core/api";
import { collaborationScope, collaborationKeys, parseCollaborationIssue, parseCollaborationMemory, parseCollaborationMemoryVersion, parseCollaborationMemoryVersions } from "@multica/core/collaboration";
import { collaborationIssueFixture } from "@multica/core/collaboration/test-fixtures";
import { renderWithI18n } from "../test/i18n";
import { PersonalWorkMaterials } from "./personal-work-materials";
const userId = "00000000-0000-4000-8000-000000000001";
vi.mock("@multica/core/auth", () => ({ useAuthStore: { getState: () => ({ user: { id: "00000000-0000-4000-8000-000000000001" } }) } }));
const issue = parseCollaborationIssue(collaborationIssueFixture)!;
const author = { kind: "member", member: issue.creator, agent: null, resource_owner: null };
const meta = { version: "7", bytes: 12, author, created_at: "2026-12-07T00:00:00Z", restored_from_version: null, purged: false, purged_at: null, purged_by: null, purged_by_admin: false };
let api: ApiClient, client: QueryClient, scope: ReturnType<typeof collaborationScope>;
beforeEach(() => {
  localStorage.clear(); api = new ApiClient("https://materials.example"); setApiInstance(api); scope = collaborationScope(userId);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  vi.spyOn(api, "getCollaborationMemory").mockResolvedValue(parseCollaborationMemory({ issue_id: issue.id, version: "8", content: "Latest body", bytes: 11, max_bytes: 131072,
    author, created_at: meta.created_at, restored_from_version: null, can_edit: true, can_purge: false })!);
  vi.spyOn(api, "getCollaborationMemoryVersions").mockResolvedValue(parseCollaborationMemoryVersions({ issue_id: issue.id, current_version: "8", max_bytes: 131072, can_purge: false, items: [meta], next_cursor: null })!);
  vi.spyOn(api, "getCollaborationMemoryVersion").mockResolvedValue(parseCollaborationMemoryVersion({ ...meta, issue_id: issue.id, current_version: "8", max_bytes: 131072, content: "PRIVATE_OLD_BODY" })!);
});
afterEach(() => { client.clear(); localStorage.clear(); vi.restoreAllMocks(); });
function mount() {
  const confirm = vi.fn(), cancel = vi.fn();
  renderWithI18n(<QueryClientProvider client={client}><PersonalWorkMaterials scope={scope} issue={issue} description="My manual text" sources={[]} observedVersions={[]} disabled={false} onConfirm={confirm} onCancel={cancel} /></QueryClientProvider>);
  return { confirm, cancel, user: userEvent.setup() };
}
it("requires complete source and append preview review before copying text", async () => {
  const { user, confirm } = mount();
  await user.click(await screen.findByRole("checkbox", { name: /Handoff notes.*Version 7/ }));
  await screen.findByText("PRIVATE_OLD_BODY", { selector: "pre" });
  expect(screen.getByText("My manual text PRIVATE_OLD_BODY", { exact: false, selector: "pre" })).toBeVisible();
  expect(screen.getByText(/A newer source version exists/)).toBeVisible();
  expect(confirm).not.toHaveBeenCalled();
  expect(Object.keys(localStorage).some((key) => key.startsWith("multica_personal_work:"))).toBe(false);
  const copy = screen.getByRole("button", { name: "Copy this preview to my requirements" });
  expect(copy).toBeDisabled();
  await user.click(screen.getByRole("checkbox", { name: /I reviewed the complete text/ }));
  await user.click(copy);
  expect(confirm).toHaveBeenCalledWith("My manual text\n\nPRIVATE_OLD_BODY", [expect.objectContaining({ kind: "memory", version: "7" })], ["8"]);
});
it("erases an expanded source preview after access denial without copying it", async () => {
  const { user, confirm } = mount();
  await user.click(await screen.findByRole("checkbox", { name: /Handoff notes.*Version 7/ }));
  await screen.findByText("PRIVATE_OLD_BODY", { selector: "pre" });
  vi.mocked(api.getCollaborationMemoryVersion).mockRejectedValue(new ApiError("Denied", 403, "Forbidden"));
  await act(async () => { await client.invalidateQueries({ queryKey: collaborationKeys.issue(scope, issue.id) }); });
  await waitFor(() => expect(screen.queryByText("PRIVATE_OLD_BODY", { selector: "pre" })).not.toBeInTheDocument());
  expect(screen.getByRole("button", { name: "Copy this preview to my requirements" })).toBeDisabled();
  expect(confirm).not.toHaveBeenCalled();
});
it("can explicitly remove an unavailable copied source without changing text, but never while frozen", async () => {
  vi.mocked(api.getCollaborationMemoryVersion).mockRejectedValue(new Error("Source cleared"));
  const confirm = vi.fn();
  const props = { scope, issue, description: "My manual and already confirmed text", sources: [{ kind: "memory" as const, version: "7", sha256: "a".repeat(64) }], observedVersions: ["8"], onConfirm: confirm, onCancel: vi.fn() };
  const { rerender } = renderWithI18n(<QueryClientProvider client={client}><PersonalWorkMaterials {...props} disabled={false} /></QueryClientProvider>);
  await screen.findByRole("alert");
  await userEvent.click(screen.getByRole("button", { name: "Clear source selections and keep my text" }));
  expect(confirm).toHaveBeenCalledWith(props.description, [], []);
  confirm.mockClear();
  rerender(<QueryClientProvider client={client}><PersonalWorkMaterials {...props} disabled /></QueryClientProvider>);
  expect(screen.getByRole("button", { name: "Clear source selections and keep my text" })).toBeDisabled();
  await userEvent.click(screen.getByRole("button", { name: "Clear source selections and keep my text" }));
  expect(confirm).not.toHaveBeenCalled();
});
