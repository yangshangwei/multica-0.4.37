import { fireEvent, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ApiError } from "@multica/core/api";
import { renderWithI18n } from "../../test/i18n";
import { FailureDetails } from "./failure-details";
import { FailureSummary } from "./failure-summary";
const state = vi.hoisted(() => ({ query: {} as Record<string, unknown>, copy: vi.fn(), refetch: vi.fn(), canEdit: false, permissionsLoading: false, push: vi.fn() }));
vi.mock("@multica/core/task-failure", async (original) => ({ ...await original<typeof import("@multica/core/task-failure")>(), useFailureDiagnostic: () => state.query }));
vi.mock("@multica/core/paths", () => ({ useCurrentWorkspace: () => ({ id: "ws" }), useWorkspacePaths: () => ({ agentDetail: (id: string) => `/ws/agents/${id}` }) }));
vi.mock("../../navigation", () => ({ useNavigation: () => ({ push: state.push }) }));
vi.mock("@multica/core/permissions", () => ({ useAgentPermissions: () => ({ canEdit: { allowed: state.canEdit }, isLoading: state.permissionsLoading }) }));
vi.mock("@multica/core/api", async (original) => ({ ...await original<typeof import("@multica/core/api")>(), api: { getAgent: async () => ({ id: "agent" }) } }));
vi.mock("@multica/ui/lib/clipboard", () => ({ copyText: state.copy }));
vi.mock("../task-transcript/transcript-button", () => ({ TranscriptButton: ({ task }: { task: { id: string } }) => <button>record {task.id}</button> }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
import { toast } from "sonner";
const diagnostic = { version: 1, reason: "agent_error.missing_config", detail_code: "provider_not_configured", evidence_source: "configuration_probe", stage: "model_resolution", model_source: "runtime_default", resolved_model: "provider/" + "long-model".repeat(20), raw_message: "safe evidence" } as const;
const response = { task_id: "task", status: "failed", diagnostic, task: { id: "task", agent_id: "agent" } };
beforeEach(() => { state.query = { data: response, refetch: state.refetch }; state.refetch.mockResolvedValue({ data: response }); state.copy.mockResolvedValue(true); state.canEdit = false; state.permissionsLoading = false; vi.clearAllMocks(); });
afterEach(cleanup);
function renderDetails() { return renderWithI18n(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><FailureDetails taskId="task" showTranscript /></QueryClientProvider>); }
it.each(["en", "zh-Hans"] as const)("renders the shared explanation and advice in %s", (locale) => {
  renderWithI18n(<FailureSummary summary={diagnostic} advice />, { locale });
  expect(screen.getByRole("status")).toHaveTextContent(locale === "en" ? "The model provider is not configured" : "当前模型的提供商尚未配置");
});
it("opens an accessible disclosure, keeps long text readable, and uses the authorized task for records", () => {
  renderDetails(); const toggle = screen.getByRole("button", { name: "Diagnostic details" });
  expect(toggle).toHaveAttribute("aria-expanded", "false"); fireEvent.click(toggle);
  expect(toggle).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByText(/resolved_model:/)).toHaveClass("whitespace-pre-wrap", "break-all");
  expect(screen.getByRole("button", { name: "record task" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Open agent details" })).toBeNull();
});
it("revalidates before copy and reports clipboard failure", async () => {
  state.copy.mockResolvedValue(false); renderDetails(); fireEvent.click(screen.getByRole("button", { name: "Diagnostic details" }));
  fireEvent.click(screen.getByRole("button", { name: "Copy diagnostic information" }));
  await waitFor(() => expect(state.refetch).toHaveBeenCalledTimes(1));
  expect(state.copy).toHaveBeenCalledWith(expect.stringContaining("safe evidence"));
  expect(toast.error).toHaveBeenCalledWith("Could not copy diagnostic information");
});
it("never copies the previous snapshot when access is revoked", async () => {
  state.refetch.mockResolvedValue({ isError: true, error: new ApiError("denied", 403, "Forbidden") });
  renderDetails(); fireEvent.click(screen.getByRole("button", { name: "Diagnostic details" }));
  fireEvent.click(screen.getByRole("button", { name: "Copy diagnostic information" }));
  await waitFor(() => expect(state.refetch).toHaveBeenCalled()); expect(state.copy).not.toHaveBeenCalled();
});
it("hides stale diagnostics on denial and offers a read retry", () => {
  state.query = { data: response, isError: true, error: new ApiError("denied", 403, "Forbidden"), refetch: state.refetch };
  renderDetails(); fireEvent.click(screen.getByRole("button", { name: "Diagnostic details" }));
  expect(screen.getByRole("alert")).toHaveTextContent("You no longer have access");
  expect(screen.queryByText(/safe evidence/)).toBeNull(); expect(screen.queryByRole("button", { name: "Copy diagnostic information" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Retry reading" })); expect(state.refetch).toHaveBeenCalled();
});
it("offers agent navigation only with current edit permission", async () => {
  state.canEdit = true; renderDetails(); fireEvent.click(screen.getByRole("button", { name: "Diagnostic details" }));
  fireEvent.click(await screen.findByRole("button", { name: "Open agent details" })); expect(state.push).toHaveBeenCalledWith("/ws/agents/agent");
});

it("does not duplicate an explanation already shown by the host", () => {
  renderWithI18n(<QueryClientProvider client={new QueryClient()}><FailureSummary summary={diagnostic} advice /><FailureDetails taskId="task" showExplanation={false} /></QueryClientProvider>);
  fireEvent.click(screen.getByRole("button", { name: "Diagnostic details" }));
  expect(screen.getAllByText("The model provider is not configured")).toHaveLength(1);
});
it("does not invent a runtime failure for completed quick-create with no snapshot", () => {
  state.query = { data: { ...response, status: "completed", diagnostic: null }, refetch: state.refetch };
  renderDetails(); fireEvent.click(screen.getByRole("button", { name: "Diagnostic details" }));
  expect(screen.getByText("No diagnostic snapshot was saved for this execution.")).toBeVisible();
  expect(screen.queryByText("The runtime failed without a confirmed cause")).toBeNull();
  expect(screen.getByRole("button", { name: "record task" })).toBeVisible();
});
it("waits for permissions and removes edit navigation after permission loss", async () => {
  state.canEdit = true; state.permissionsLoading = true;
  const client = new QueryClient();
  const ui = <QueryClientProvider client={client}><FailureDetails taskId="task" /></QueryClientProvider>;
  const view = renderWithI18n(ui);
  fireEvent.click(screen.getByRole("button", { name: "Diagnostic details" }));
  expect(screen.queryByRole("button", { name: "Open agent details" })).toBeNull();
  state.permissionsLoading = false;
  view.rerender(<QueryClientProvider client={client}><FailureDetails taskId="task" /></QueryClientProvider>);
  expect(await screen.findByRole("button", { name: "Open agent details" })).toBeVisible();
  state.canEdit = false;
  view.rerender(<QueryClientProvider client={client}><FailureDetails taskId="task" /></QueryClientProvider>);
  expect(screen.queryByRole("button", { name: "Open agent details" })).toBeNull();
});
