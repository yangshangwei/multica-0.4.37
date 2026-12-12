import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DesktopEndpointSetupPage } from "./endpoint-setup";

afterEach(cleanup);

describe("DesktopEndpointSetupPage locale", () => {
  it.each(["en-US", "ja-JP", "ko-KR"])("uses English connection controls for %s", (systemLocale) => {
    const testRuntimeConfig = vi.fn().mockResolvedValue({ ok: true, latencyMs: 3 });
    Object.defineProperty(window, "desktopAPI", {
      configurable: true,
      value: { systemLocale, testRuntimeConfig },
    });
    render(<DesktopEndpointSetupPage initialApiUrl="http://localhost:18080" />);
    expect(screen.getByRole("heading", { name: "Connect to your Multica server" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Test connection" }));
    expect(testRuntimeConfig).toHaveBeenCalledWith("http://localhost:18080");
  });

  it("ignores the first address's late success while the second test is still pending", async () => {
    let first!: (result: unknown) => void;
    let second!: (result: unknown) => void;
    const testRuntimeConfig = vi.fn()
      .mockReturnValueOnce(new Promise((resolve) => { first = resolve; }))
      .mockReturnValueOnce(new Promise((resolve) => { second = resolve; }));
    Object.defineProperty(window, "desktopAPI", { configurable: true, value: { systemLocale: "en", testRuntimeConfig } });
    render(<DesktopEndpointSetupPage initialApiUrl="https://first.test" />);
    fireEvent.click(screen.getByRole("button", { name: "Test connection" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "https://second.test" } });
    expect(screen.getByRole("status")).toHaveTextContent("Test the connection again");
    fireEvent.click(screen.getByRole("button", { name: "Test connection" }));
    await act(async () => first({ ok: true, latencyMs: 42 }));
    expect(screen.queryByText("Connected in 42 ms")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Testing..." })).toBeDisabled();
    await act(async () => second({ ok: true, latencyMs: 3 }));
    expect(screen.getByText("Connected in 3 ms")).toBeVisible();
  });

  it("retains Chinese connection controls and invalid-address protection", () => {
    const testRuntimeConfig = vi.fn();
    Object.defineProperty(window, "desktopAPI", {
      configurable: true,
      value: { systemLocale: "zh-CN", testRuntimeConfig },
    });
    render(<DesktopEndpointSetupPage initialApiUrl="file:///tmp/server" />);
    expect(screen.getByRole("heading", { name: "连接到 Multica 服务器" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "测试连接" }));
    expect(testRuntimeConfig).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "保存并继续" })).toBeDisabled();
  });

  it("omits duplicate page heading in settings variant", () => {
    Object.defineProperty(window, "desktopAPI", {
      configurable: true,
      value: { systemLocale: "en-US", testRuntimeConfig: vi.fn() },
    });
    render(<DesktopEndpointSetupPage variant="settings" initialApiUrl="http://localhost:18080" />);
    expect(screen.queryByRole("heading", { name: "Connect to your Multica server" })).not.toBeInTheDocument();
    expect(screen.getByRole("textbox")).toHaveValue("http://localhost:18080");
    expect(screen.getByRole("button", { name: "Test connection" })).toBeInTheDocument();
  });
});
