import { afterEach, describe, expect, it, vi } from "vitest";
import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { configStore } from "@multica/core/config";
import { renderWithI18n } from "../../test/i18n";
import { StepWelcome } from "./step-welcome";

afterEach(() => {
  act(() => configStore.setState(configStore.getInitialState()));
});

describe("StepWelcome product introduction", () => {
  it.each([
    {
      locale: "en" as const,
      title: "One goal, one AI team.",
      preview: "Template preview · Create when needed",
      leader: "Feature Delivery Lead",
      roles: ["Product Analyst", "Architect", "Implementer", "QA Engineer", "Code Reviewer"],
      features: ["Triage", "Iterations", "Collaboration", "Capability market"],
    },
    {
      locale: "zh-Hans" as const,
      title: "一个目标，一支 AI 团队。",
      preview: "模板预览 · 按需创建",
      leader: "特性交付负责人",
      roles: ["产品分析师", "架构师", "实现工程师", "测试工程师", "代码审查员"],
      features: ["分拣台", "迭代", "协作任务", "能力市场"],
    },
  ])("introduces templates and the workflow in $locale", ({ locale, title, preview, leader, roles, features }) => {
    renderWithI18n(<StepWelcome onNext={vi.fn()} />, { locale });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(title);
    expect(screen.getByText(preview)).toBeInTheDocument();
    const panel = screen.getByRole("tabpanel");
    expect(within(panel).getByRole("heading", { name: leader })).toBeInTheDocument();
    for (const role of roles) {
      expect(within(panel).getByText(role)).toBeInTheDocument();
    }
    for (const feature of features) {
      expect(screen.getByRole("heading", { name: feature })).toBeInTheDocument();
    }
  });

  it("changes illustrative squads by mouse and manual keyboard activation", async () => {
    const user = userEvent.setup();
    const onNext = vi.fn();
    renderWithI18n(<StepWelcome onNext={onNext} />);
    const bugs = screen.getByRole("tab", { name: "Bug fix" });
    await user.click(bugs);
    expect(bugs).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("heading", { name: "Bug Fix Lead" })).toBeInTheDocument();
    expect(within(screen.getByRole("tabpanel")).getByText("Diagnostician")).toBeInTheDocument();
    expect(screen.queryByText("Code Reviewer")).not.toBeInTheDocument();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Discovery" })).toHaveFocus();
    expect(bugs).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{Enter}");
    expect(screen.getByRole("heading", { name: "Discovery Lead" })).toBeInTheDocument();
    expect(within(screen.getByRole("tabpanel")).getAllByRole("listitem")).toHaveLength(2);
    expect(onNext).not.toHaveBeenCalled();
  });

  it.each([
    {
      locale: "en" as const,
      action: "Explore capability market",
      region: "About the capability market",
      categories: ["MCP", "Skills", "AI squad templates", "Agent templates"],
      close: "Close",
    },
    {
      locale: "zh-Hans" as const,
      action: "先看看能力市场",
      region: "了解能力市场",
      categories: ["MCP", "Skills", "AI小队模板", "智能体模板"],
      close: "关闭",
    },
  ])("opens the informational market before setup in $locale", async ({ locale, action, region, categories, close }) => {
    const user = userEvent.setup();
    const onNext = vi.fn();
    renderWithI18n(<StepWelcome onNext={onNext} />, { locale });
    const trigger = screen.getByRole("button", { name: action });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("region", { name: region })).not.toBeInTheDocument();
    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("heading", { name: region })).toHaveFocus();
    const market = screen.getByRole("region", { name: region });
    for (const category of categories) {
      expect(within(market).getByRole("heading", { name: category })).toBeInTheDocument();
    }
    expect(onNext).not.toHaveBeenCalled();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    await user.click(within(market).getByRole("button", { name: close }));
    expect(screen.queryByRole("region", { name: region })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("also opens the market from the squad preview", async () => {
    const user = userEvent.setup();
    renderWithI18n(<StepWelcome onNext={vi.fn()} />);
    const trigger = screen.getByRole("button", { name: /Grow your team’s capabilities/ });
    await user.click(trigger);
    expect(screen.getByRole("region", { name: "About the capability market" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "About the capability market" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(trigger).toHaveFocus();
  });
});

describe("StepWelcome setup actions", () => {
  it.each(["next", "skip"] as const)("guards all flow actions while %s is pending", async (action) => {
    const user = userEvent.setup();
    let finish!: () => void;
    const promise = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const onNext = vi.fn(() => action === "next" ? promise : undefined);
    const onSkip = vi.fn(() => action === "skip" ? promise : undefined);
    const onCancel = vi.fn();
    renderWithI18n(<StepWelcome onNext={onNext} onSkip={onSkip} onCancel={onCancel} />);
    const next = screen.getByRole("button", { name: "Start setup" });
    const skip = screen.getByRole("button", { name: "I've done this before" });
    const cancel = screen.getByRole("button", { name: "Cancel" });
    await user.click(action === "next" ? next : skip);
    for (const button of [next, skip, cancel]) {
      expect(button).toBeDisabled();
      await user.click(button);
    }
    expect(onNext).toHaveBeenCalledTimes(action === "next" ? 1 : 0);
    expect(onSkip).toHaveBeenCalledTimes(action === "skip" ? 1 : 0);
    expect(onCancel).not.toHaveBeenCalled();
    await act(async () => {
      finish();
      await promise;
    });
    for (const button of [next, skip, cancel]) {
      expect(button).toBeEnabled();
    }
  });

  it("keeps cancel separate from completing setup and only shows provided exits", async () => {
    const user = userEvent.setup();
    const onNext = vi.fn();
    const onCancel = vi.fn();
    const view = renderWithI18n(<StepWelcome onNext={onNext} onCancel={onCancel} />);
    expect(screen.queryByRole("button", { name: "I've done this before" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onNext).not.toHaveBeenCalled();
    view.rerender(<StepWelcome onNext={onNext} />);
    expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument();
  });

  it("links web users to the configured download page and retains web continuation", async () => {
    const user = userEvent.setup();
    const onNext = vi.fn();
    configStore.getState().setDesktopDownloadUrl("http://10.10.10.20:18080/desktop/");
    renderWithI18n(<StepWelcome onNext={onNext} isWeb />);
    const link = screen.getByRole("link", { name: "Download Desktop" });
    expect(link).toHaveAttribute("href", "http://10.10.10.20:18080/desktop/");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByText(/desktop bundles the runtime/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Continue on web" }));
    expect(onNext).toHaveBeenCalledOnce();
  });

  it("offers web setup without advertising an unavailable desktop download", () => {
    renderWithI18n(<StepWelcome onNext={vi.fn()} isWeb />);
    expect(screen.queryByRole("link", { name: "Download Desktop" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue on web" })).toBeInTheDocument();
    expect(screen.queryByText(/desktop bundles the runtime/i)).not.toBeInTheDocument();
    expect(screen.getByText(/connect this computer from the terminal/i)).toBeInTheDocument();
  });

  it("keeps desktop on setup even when a download URL is configured", () => {
    configStore.getState().setDesktopDownloadUrl("https://example.test/desktop");
    renderWithI18n(<StepWelcome onNext={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Start setup" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Download Desktop" })).not.toBeInTheDocument();
  });
});
