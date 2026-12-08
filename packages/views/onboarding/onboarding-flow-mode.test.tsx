import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import { StrictMode } from "react";
import userEvent from "@testing-library/user-event";
import { I18nProvider } from "@multica/core/i18n/react";
import enCommon from "../locales/en/common.json";
import enOnboarding from "../locales/en/onboarding.json";
import enWorkspace from "../locales/en/workspace.json";

const TEST_RESOURCES = {
  en: { common: enCommon, onboarding: enOnboarding, workspace: enWorkspace },
};

const mocks = vi.hoisted(() => ({
  questionnaire: {} as Record<string, unknown>,
  saveQuestionnaire: vi.fn(),
  sessionScope: "session-1",
  logout: vi.fn(),
}));

vi.mock("../auth", () => ({ useLogout: () => mocks.logout }));

vi.mock("@multica/core/config", () => ({
  useConfigStore: (
    selector: (s: { workspaceCreationDisabled: boolean; daemonAppUrl: string }) => unknown,
  ) => selector({ workspaceCreationDisabled: false, daemonAppUrl: "" }),
}));

vi.mock("@multica/core/api", () => ({
  api: { getBaseUrl: () => "https://multica.ai", getSessionScope: () => mocks.sessionScope },
}));

vi.mock("@multica/core/workspace/mutations", () => ({
  useCreateWorkspace: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock("@multica/core/auth", () => ({
  useAuthStore: Object.assign(
    (selector: (s: { user: unknown }) => unknown) =>
      selector({ user: { id: "u-1", onboarding_questionnaire: mocks.questionnaire } }),
    { getState: () => ({ user: { id: "u-1" } }) },
  ),
}));

// Returning one workspace proves new-workspace mode does not offer to
// continue with it.
vi.mock("@multica/core/workspace", () => {
  return {
    useWorkspaceList: () => ({
      workspaces: [{ id: "ws-1", name: "Existing", slug: "existing" }],
      ready: true,
    }),
  };
});

vi.mock("@multica/core/onboarding", async () => {
  const actual = await vi.importActual<Record<string, unknown>>(
    "@multica/core/onboarding",
  );
  return {
    ...actual,
    useBootstrapMika: () => ({ mutateAsync: vi.fn() }),
    saveQuestionnaire: mocks.saveQuestionnaire,
  };
});

import { OnboardingFlow } from "./onboarding-flow";

function renderFlow(props: Record<string, unknown>) {
  return render(
    <I18nProvider locale="en" resources={TEST_RESOURCES}>
      <OnboardingFlow onComplete={vi.fn()} {...props} />
    </I18nProvider>,
  );
}

describe("OnboardingFlow — new-workspace mode", () => {
  beforeEach(() => {
    mocks.questionnaire = {};
    mocks.sessionScope = "session-1";
    mocks.saveQuestionnaire.mockReset().mockResolvedValue(undefined);
    mocks.logout.mockReset();
  });

  it.each(["first_run", "new_workspace"])("keeps one logout in the welcome header for %s", async (mode) => {
    const user = userEvent.setup();
    renderFlow({ mode, onCancel: vi.fn() });
    const header = screen.getByRole("banner");
    const logout = within(header).getByRole("button", { name: "Log out" });
    expect(screen.getAllByRole("button", { name: "Log out" })).toHaveLength(1);
    expect(logout).not.toHaveClass("fixed");
    if (mode === "new_workspace") {
      const cancel = within(header).getByRole("button", { name: "Cancel" });
      expect(cancel.parentElement).toBe(logout.parentElement);
    }
    await user.click(logout);
    expect(mocks.logout).toHaveBeenCalledOnce();
  });

  it("does not send queued answers using a replacement session", async () => {
    let release!: () => void;
    mocks.saveQuestionnaire.mockImplementationOnce(() => new Promise<void>((resolve) => { release = resolve; }));
    const user = userEvent.setup();
    renderFlow({ mode: "new_workspace", onCancel: vi.fn() });
    await user.click(screen.getByRole("button", { name: "Start setup" }));
    await user.click(screen.getByRole("radio", { name: "Engineer" }));
    await user.click(screen.getByRole("checkbox", { name: /code & test with agents/i }));
    mocks.sessionScope = "replacement-session";
    await act(async () => { release(); });
    expect(mocks.saveQuestionnaire).toHaveBeenCalledTimes(1);
  });

  it("serializes whole-questionnaire snapshots so later answers cannot be overwritten", async () => {
    let releaseFirst!: () => void;
    const persisted: Record<string, unknown>[] = [];
    mocks.saveQuestionnaire.mockImplementationOnce(async (answers) => {
      await new Promise<void>((resolve) => { releaseFirst = resolve; });
      persisted.push(answers);
    }).mockImplementation(async (answers) => { persisted.push(answers); });
    const user = userEvent.setup();
    renderFlow({ mode: "new_workspace", onCancel: vi.fn() });
    await user.click(screen.getByRole("button", { name: "Start setup" }));
    await user.click(screen.getByRole("radio", { name: "Engineer" }));
    await user.click(screen.getByRole("checkbox", { name: /code & test with agents/i }));
    await user.click(screen.getByRole("radio", { name: enOnboarding.questions.role.designer }));
    expect(mocks.saveQuestionnaire).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("checkbox", { name: /code & test with agents/i })).toBeChecked();
    await act(async () => { releaseFirst(); });
    await waitFor(() => expect(persisted).toHaveLength(3));
    expect(persisted.at(-1)).toMatchObject({ role: "designer", use_case: ["ship_code"] });
  });

  it("persists each selection once when React checks state updater purity", async () => {
    const user = userEvent.setup();
    render(<StrictMode><I18nProvider locale="en" resources={TEST_RESOURCES}>
      <OnboardingFlow mode="new_workspace" onComplete={vi.fn()} />
    </I18nProvider></StrictMode>);
    await user.click(screen.getByRole("button", { name: "Start setup" }));
    await user.click(screen.getByRole("radio", { name: "Engineer" }));
    await user.click(screen.getByRole("checkbox", { name: /code & test with agents/i }));
    expect(mocks.saveQuestionnaire).toHaveBeenCalledTimes(2);
  });

  it("starts at Welcome and advances to About you", async () => {
    const user = userEvent.setup();
    const { container } = renderFlow({ mode: "new_workspace", onCancel: vi.fn() });

    expect(screen.getByRole("button", { name: "Start setup" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: enOnboarding.welcome.skip_existing })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Start setup" }));

    expect(screen.getByRole("radiogroup", {
      name: "What's your role in the development process?",
    })).toBeInTheDocument();
    expect(container.querySelector('[aria-current="step"]')).toHaveTextContent("About you");
    expect(
      screen.queryByRole("heading", { name: /Name your workspace/i }),
    ).not.toBeInTheDocument();
  });

  it("pre-fills saved answers and continues to workspace creation", async () => {
    const user = userEvent.setup();
    mocks.questionnaire = { role: "engineer", use_case: ["ship_code"] };
    renderFlow({ mode: "new_workspace", onCancel: vi.fn() });
    await user.click(screen.getByRole("button", { name: "Start setup" }));

    expect(screen.getByRole("radio", { name: "Engineer" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: /code & test with agents/i })).toBeChecked();
    await user.click(screen.getByRole("button", { name: /^Continue$/i }));

    expect(screen.getByLabelText("Workspace name")).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: /Existing/i })).not.toBeInTheDocument();
  });

  it("allows explicitly skipping About you before creating a workspace", async () => {
    const user = userEvent.setup();
    renderFlow({ mode: "new_workspace", onCancel: vi.fn() });
    await user.click(screen.getByRole("button", { name: "Start setup" }));

    await user.click(screen.getByRole("button", { name: /^Skip$/i }));

    expect(screen.getByLabelText("Workspace name")).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: /Existing/i })).not.toBeInTheDocument();
    expect(mocks.saveQuestionnaire).toHaveBeenCalledWith(expect.objectContaining({
      role_skipped: true,
      use_case_skipped: true,
    }));
  });

  it("does not offer cancellation without a return destination", () => {
    renderFlow({ mode: "new_workspace" });
    expect(screen.getByRole("button", { name: "Start setup" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument();
  });

  it("cancels from Welcome", async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    renderFlow({ mode: "new_workspace", onCancel });

    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it.each(["back", "rail"])("returns from workspace to About you via %s and keeps answers", async (navigation) => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    renderFlow({ mode: "new_workspace", onCancel });
    await user.click(screen.getByRole("button", { name: "Start setup" }));
    await user.click(screen.getByRole("radio", { name: "Engineer" }));
    await user.click(screen.getByRole("button", { name: /^Continue$/i }));

    await user.click(navigation === "back"
      ? screen.getAllByRole("button", { name: "Back" })[0]!
      : screen.getByRole("button", { name: /About you/i }));

    expect(screen.getByRole("radio", { name: "Engineer" })).toBeChecked();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it.each(["first_run", "new_workspace"])("returns to Welcome from About you in %s mode", async (mode) => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    renderFlow({ mode, onCancel });

    const skipExisting = screen.queryByRole("button", { name: enOnboarding.welcome.skip_existing });
    if (mode === "first_run") {
      expect(skipExisting).toBeInTheDocument();
    } else {
      expect(skipExisting).not.toBeInTheDocument();
    }
    await user.click(screen.getByRole("button", { name: "Start setup" }));
    expect(screen.getByRole("radio", { name: "Engineer" })).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "Back" })[0]!);

    expect(screen.getByRole("button", { name: "Start setup" })).toBeInTheDocument();
    expect(onCancel).not.toHaveBeenCalled();
  });
});
