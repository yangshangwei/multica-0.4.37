import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import { ApiError } from "@multica/core/api";
import { I18nProvider } from "@multica/core/i18n/react";
import enModals from "../locales/en/modals.json";
import { IssueDescriptionAssist } from "./issue-description-assist";

const optimize = vi.hoisted(() => vi.fn());
vi.mock("@multica/core/issues/mutations", () => ({
  useOptimizeIssueDescription: () => ({ mutateAsync: optimize }),
}));
vi.mock("../editor/readonly-content", () => ({
  ReadonlyContent: ({ content }: { content: string }) => <div data-testid="ai-readonly">{content}</div>,
}));

function deferred() {
  let resolve!: (value: { text: string; questions: string[] }) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<{ text: string; questions: string[] }>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

function setup(overrides: Partial<ComponentProps<typeof IssueDescriptionAssist>> = {}) {
  let markdown = overrides.value ?? "Original request";
  const onChange = vi.fn();
  const editorRef = { current: {
    getMarkdown: () => markdown,
    focus: vi.fn(),
    flushPendingUpdate: vi.fn((): string | null => markdown),
    adoptContent: vi.fn((value: string) => { markdown = overrides.textFormat === "plain" ? value : value.replace(/\n+$/, ""); }),
  } };
  const props = {
    wsId: "workspace-1", mode: "manual" as const, value: markdown,
    editorRef, onChange, uploading: false, isBlocked: () => false, submitting: false,
    ...overrides,
  };
  const element = (next = props) => (
    <I18nProvider locale="en" resources={{ en: { modals: enModals } }}>
      <IssueDescriptionAssist {...next} />
    </I18nProvider>
  );
  const view = render(element());
  return { ...view, onChange, editorRef, props, element, read: () => markdown, type: (text: string) => { markdown = text; } };
}

beforeEach(() => {
  optimize.mockReset();
  optimize.mockResolvedValue({ text: "Improved request\n", questions: ["Which version?"] });
});

describe("IssueDescriptionAssist", () => {
  it("reveals draft and refine actions only when useful on the compact create form", async () => {
    const pending = deferred();
    optimize.mockReturnValueOnce(pending.promise);
    const view = setup({ compact: true, draftAction: <button>Prepare draft</button> });
    const draft = () => screen.queryByRole("button", { name: "Prepare draft" });
    view.rerender(view.element({ ...view.props, value: " " }));
    expect(screen.queryByRole("button", { name: "Refine description" })).not.toBeInTheDocument();
    expect(draft()).not.toBeInTheDocument();
    view.rerender(view.element({ ...view.props, uploading: true }));
    expect(draft()).not.toBeInTheDocument();
    view.rerender(view.element());
    const refine = screen.getByRole("button", { name: "Refine description" });
    expect(draft()!.compareDocumentPosition(refine) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.click(refine);
    expect(draft()).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(draft()).toBeEnabled();
  });

  it("keeps an unmerged answer available before opening the separate review editor", async () => {
    setup({ compact: true, draftAction: <button>Prepare draft</button> });
    await userEvent.click(screen.getByRole("button", { name: "Refine description" }));
    await userEvent.type(await screen.findByLabelText("Which version?"), "v2");
    expect(screen.queryByRole("button", { name: "Prepare draft" })).not.toBeInTheDocument();
    const hint = "Add your answers to the draft or clear them before preparing a preview.";
    expect(screen.getByText(hint)).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Add answers to draft" }));
    expect(screen.queryByText(hint)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Prepare draft" })).toBeEnabled();
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByLabelText("Which version?")).toHaveValue("v2");
    expect(screen.getByText(hint)).toBeVisible();
    await userEvent.clear(screen.getByLabelText("Which version?"));
    expect(screen.getByRole("button", { name: "Prepare draft" })).toBeEnabled();
  });

  it("preserves plain-text whitespace through adoption, clarification merging and undo", async () => {
    const original = "  Original request\n\n";
    const improved = " Improved request\n";
    optimize.mockResolvedValue({ text: improved, questions: ["Which version?"] });
    const view = setup({ textFormat: "plain", actionLabel: "Help me improve", value: original });
    await userEvent.click(screen.getByRole("button", { name: "Help me improve" }));
    expect(optimize).toHaveBeenCalledWith(expect.objectContaining({ text: original, mode: "manual" }));
    expect(view.read()).toBe(improved);
    expect(view.onChange).toHaveBeenLastCalledWith(improved);
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(view.read()).toBe(original);
    await userEvent.click(screen.getByRole("button", { name: "Help me improve" }));
    await userEvent.type(screen.getByRole("textbox", { name: "Which version?" }), "Version 2");
    await userEvent.click(screen.getByRole("button", { name: "Add answers to draft" }));
    expect(view.read()).toMatch(/^ Improved request\n/);
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(view.read()).toBe(improved);
  });

  it("treats whitespace-only newer edits as stale and keeps plain suggestions inert", async () => {
    const response = deferred();
    optimize.mockReturnValueOnce(response.promise);
    const view = setup({ textFormat: "plain" });
    await userEvent.click(screen.getByRole("button", { name: "Refine description" }));
    view.type("Original request ");
    const suggestion = "![private file](/uploads/private.png)\n[Open](https://example.test)";
    await act(async () => { response.resolve({ text: suggestion, questions: [] }); });
    expect(view.read()).toBe("Original request ");
    expect(view.editorRef.current.adoptContent).not.toHaveBeenCalled();
    expect(screen.getByText(suggestion, { exact: true, normalizer: (text) => text })).toBeInTheDocument();
    expect(screen.queryByTestId("ai-readonly")).not.toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it.each(["delta", "done", "error"])("discards %s from a no-longer-current owner", async (event) => {
    const response = deferred();
    optimize.mockReturnValueOnce(response.promise);
    let current = true;
    const view = setup({ isCurrent: () => current });
    await userEvent.click(screen.getByRole("button", { name: "Refine description" }));
    const { onText, signal } = optimize.mock.calls[0]![0] as { onText: (text: string) => void; signal: AbortSignal };
    act(() => { onText("Private provisional text"); });
    current = false;
    if (event === "delta") act(() => { onText("Private late delta"); });
    await act(async () => {
      if (event === "error") response.reject(new Error("Provider details"));
      else response.resolve({ text: "Private completed text", questions: ["Private question?"] });
    });
    expect(signal.aborted).toBe(true);
    expect(view.read()).toBe("Original request");
    expect(view.editorRef.current.adoptContent).not.toHaveBeenCalled();
    expect(screen.queryByText(/Private/)).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("clears adopted-owner state and refuses undo or merges after ownership changes", async () => {
    let current = true;
    const view = setup({ isCurrent: () => current });
    await userEvent.click(screen.getByRole("button", { name: "Refine description" }));
    await userEvent.type(screen.getByRole("textbox", { name: "Which version?" }), "Version 2");
    current = false;
    await userEvent.click(screen.getByRole("button", { name: "Add answers to draft" }));
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(view.read()).toBe("Improved request");
    view.rerender(view.element());
    expect(screen.queryByText("Which version?")).not.toBeInTheDocument();
    current = true;
    view.rerender(view.element());
    expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
  });

  it("explains AI-only limits while keeping adoption undo and clarification merging available", async () => {
    const reason = "Description exceeds the AI input limit.";
    const view = setup({ disabledReason: reason });
    expect(screen.getByRole("button", { name: "Refine description" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Refine description" })).toHaveAccessibleDescription(reason);
    expect(screen.getByText(reason)).toBeVisible();
    expect(optimize).not.toHaveBeenCalled();
    view.rerender(view.element({ ...view.props, disabledReason: undefined }));
    await userEvent.click(screen.getByRole("button", { name: "Refine description" }));
    view.rerender(view.element({ ...view.props, disabledReason: reason }));
    expect(screen.getByRole("button", { name: "Refine description" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Undo" })).toBeEnabled();
    await userEvent.type(screen.getByRole("textbox", { name: "Which version?" }), "Version 2");
    await userEvent.click(screen.getByRole("button", { name: "Add answers to draft" }));
    expect(view.read()).toContain("Version 2");
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(view.read()).toBe("Improved request");
  });

  it.each(["retry", "regenerate"])("prevents %s when a visible AI-only limit is reached", async (path) => {
    const response = deferred();
    optimize.mockReturnValueOnce(response.promise);
    const view = setup();
    await userEvent.click(screen.getByRole("button", { name: "Refine description" }));
    await act(async () => {
      if (path === "retry") response.reject(new Error("Unavailable"));
      else {
        view.type("Latest edit");
        response.resolve({ text: "Suggested edit", questions: [] });
      }
    });
    const reason = "Description exceeds the AI input limit.";
    view.rerender(view.element({ ...view.props, disabledReason: reason }));
    const button = screen.getByRole("button", { name: path === "retry" ? "Try again" : "Regenerate" });
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription(reason);
    await userEvent.click(button);
    expect(optimize).toHaveBeenCalledTimes(1);
  });

  it("preserves answers while collapsed and restores them after merging and undo", async () => {
    const view = setup();
    await userEvent.click(screen.getByRole("button", { name: "Refine description" }));
    await userEvent.type(screen.getByRole("textbox", { name: "Which version?" }), "Version 2");
    const toggle = screen.getByRole("button", { name: "Key details · 1" });
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("textbox", { name: "Which version?" })).not.toBeInTheDocument();
    expect(toggle).toHaveTextContent("1 to add");
    await userEvent.click(toggle);
    expect(screen.getByRole("textbox", { name: "Which version?" })).toHaveValue("Version 2");
    await userEvent.click(screen.getByRole("button", { name: "Add answers to draft" }));
    expect(screen.getByRole("status")).toHaveTextContent("Added 1 detail");
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByRole("textbox", { name: "Which version?" })).toHaveValue("Version 2");
    expect(view.read()).toBe("Improved request");
  });

  it("requests space once and reveals the editor only while focus remains in AI controls", async () => {
    const response = deferred();
    optimize.mockReturnValueOnce(response.promise);
    const onNeedsSpace = vi.fn();
    const onRevealEditor = vi.fn();
    const view = setup({ onNeedsSpace, onRevealEditor });
    await userEvent.click(screen.getByRole("button", { name: "Refine description" }));
    const { onText } = optimize.mock.calls[0]![0] as { onText: (text: string) => void };
    act(() => { onText("A"); onText("AB"); });
    expect(onNeedsSpace).toHaveBeenCalledTimes(1);
    await act(async () => { response.resolve({ text: "Improved request", questions: [] }); });
    expect(view.editorRef.current.focus).toHaveBeenCalledTimes(1);
    expect(onRevealEditor).toHaveBeenCalledWith("start");
  });

  it("does not steal focus or scroll when the user moves outside AI controls", async () => {
    const response = deferred();
    optimize.mockReturnValueOnce(response.promise);
    const onRevealEditor = vi.fn();
    const view = setup({ onRevealEditor });
    const otherField = document.createElement("input");
    document.body.append(otherField);
    try {
      await userEvent.click(screen.getByRole("button", { name: "Refine description" }));
      otherField.focus();
      await act(async () => { response.resolve({ text: "Improved request", questions: [] }); });
      expect(otherField).toHaveFocus();
      expect(view.read()).toBe("Improved request");
      expect(view.editorRef.current.focus).not.toHaveBeenCalled();
      expect(onRevealEditor).not.toHaveBeenCalled();
    } finally { otherField.remove(); }
  });

  it("stops reporting AI completion after the adopted draft is edited", async () => {
    const view = setup();
    await userEvent.click(screen.getByRole("button", { name: "Refine description" }));
    view.type("My revised content");
    view.rerender(view.element({ ...view.props, value: "My revised content" }));
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("automatically fills the validated draft and merges at most two answers into the latest text", async () => {
    optimize.mockResolvedValue({ text: "Improved request", questions: ["Which version?", "Which platform?", "Extra question?"] });
    const view = setup();
    await userEvent.click(screen.getByRole("button", { name: "Refine description" }));
    expect(view.read()).toBe("Improved request");
    expect(screen.queryByText("Extra question?")).not.toBeInTheDocument();
    await userEvent.type(screen.getByRole("textbox", { name: "Which version?" }), "Version 2");
    await userEvent.click(screen.getAllByRole("button", { name: "Let the assignee decide" })[1]!);
    view.type("Improved request with my latest edit");
    await userEvent.click(screen.getByRole("button", { name: "Add answers to draft" }));
    expect(view.read()).toContain("Improved request with my latest edit");
    expect(view.read()).toContain("Version 2");
    expect(view.read()).toContain("Let the assignee decide");
    expect(optimize).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Add answers to draft" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(view.read()).toBe("Improved request with my latest edit");
    expect(screen.getByRole("textbox", { name: "Which version?" })).toHaveValue("Version 2");
    await userEvent.click(screen.getByRole("button", { name: "Add answers to draft" }));
    expect(view.read().match(/Version 2/g)).toHaveLength(1);
  });

  it("flushes the live editor, previews questions separately, and undoes normalized adoption", async () => {
    const view = setup({ title: "Task title" });
    view.type("Newest request with [file](https://example.test/file)");
    await userEvent.click(screen.getByRole("button", { name: "Refine description" }));
    expect(optimize).toHaveBeenCalledWith(expect.objectContaining({ text: "Newest request with [file](https://example.test/file)", title: "Task title", mode: "manual", signal: expect.any(AbortSignal) }));
    expect(view.onChange).toHaveBeenLastCalledWith(view.read());
    expect(await screen.findByText("Which version?")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Apply and replace" })).not.toBeInTheDocument();
    expect(view.read()).toBe("Improved request");
    expect(view.onChange).toHaveBeenLastCalledWith("Improved request");
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(view.read()).toBe("Newest request with [file](https://example.test/file)");
    expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
  });

  it("shows accumulated streaming text inertly and only adopts the validated final result", async () => {
    const response = deferred();
    optimize.mockReturnValueOnce(response.promise);
    const view = setup();
    await userEvent.click(screen.getByRole("button", { name: "Refine description" }));
    const { onText } = optimize.mock.calls[0]![0] as { onText?: (text: string) => void };
    const partial = "## Draft\n![image](https://example.test/tracker.png)";
    act(() => { onText?.("## Draft"); });
    act(() => { onText?.(partial); });
    expect(screen.getByText(partial, { exact: true, normalizer: (value) => value })).toBeInTheDocument();
    expect(screen.queryByTestId("ai-readonly")).not.toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Apply and replace" })).not.toBeInTheDocument();
    expect(view.read()).toBe("Original request");
    await act(async () => { response.resolve({ text: "Validated final result", questions: ["Confirm owner?"] }); });
    expect(view.read()).toBe("Validated final result");
    expect(screen.queryByText(partial)).not.toBeInTheDocument();
    act(() => { onText?.("Late post-completion text"); });
    expect(screen.queryByText("Late post-completion text")).not.toBeInTheDocument();
    expect(view.read()).toBe("Validated final result");
  });

  it("clears provisional text on stream errors and ignores later callbacks", async () => {
    const response = deferred();
    optimize.mockReturnValueOnce(response.promise);
    const view = setup();
    await userEvent.click(screen.getByRole("button", { name: "Refine description" }));
    const { onText } = optimize.mock.calls[0]![0] as { onText?: (text: string) => void };
    act(() => { onText?.("Provisional text"); });
    expect(screen.getByText("Provisional text")).toBeInTheDocument();
    await act(async () => { response.reject(new Error("Incomplete stream")); });
    expect(screen.getByRole("alert")).toHaveTextContent("Refinement failed");
    expect(screen.queryByText("Provisional text")).not.toBeInTheDocument();
    act(() => { onText?.("Late failed stream text"); });
    expect(screen.queryByText("Late failed stream text")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Apply and replace" })).not.toBeInTheDocument();
    expect(view.read()).toBe("Original request");
  });

  it("drains queued editor updates before auto-adoption and undo", async () => {
    const response = deferred();
    optimize.mockReturnValueOnce(response.promise);
    const view = setup();
    await userEvent.click(screen.getByRole("button", { name: "Refine description" }));
    let queued: string | null = "Original request";
    view.editorRef.current.flushPendingUpdate.mockImplementation(() => {
      const result = queued;
      queued = null;
      return result;
    });
    await act(async () => { response.resolve({ text: "Improved request", questions: [] }); });
    if (queued !== null) view.onChange(queued);
    expect(view.onChange).toHaveBeenLastCalledWith("Improved request");
    queued = "Improved request";
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    if (queued !== null) view.onChange(queued);
    expect(view.onChange).toHaveBeenLastCalledWith("Original request");
  });

  it("checks live text at completion even if the debounced value has not changed", async () => {
    const response = deferred();
    optimize.mockReturnValueOnce(response.promise);
    const view = setup();
    await userEvent.click(screen.getByRole("button", { name: "Refine description" }));
    view.type("Newer unsaved edit");
    await act(async () => { response.resolve({ text: "Improved request", questions: [] }); });
    expect(view.read()).toBe("Newer unsaved edit");
    expect(view.editorRef.current.adoptContent).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("Content changed. Refine again to use your latest edits.");
    expect(screen.getByTestId("ai-readonly")).toHaveTextContent("Improved request");
  });

  it("protects newer edits from undo", async () => {
    const view = setup();
    await userEvent.click(screen.getByRole("button", { name: "Refine description" }));
    await screen.findByRole("button", { name: "Undo" });
    view.type("Edit after adoption");
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(view.read()).toBe("Edit after adoption");
    expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
  });

  it("aborts cancelled requests and ignores their late results after a retry", async () => {
    const first = deferred();
    const second = deferred();
    optimize.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const view = setup();
    await userEvent.click(screen.getByRole("button", { name: "Refine description" }));
    const signal = optimize.mock.calls[0]![0].signal as AbortSignal;
    const { onText } = optimize.mock.calls[0]![0] as { onText?: (text: string) => void };
    act(() => { onText?.("Provisional cancelled text"); });
    expect(screen.getByText("Provisional cancelled text")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(signal.aborted).toBe(true);
    expect(screen.queryByText("Provisional cancelled text")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refine description" })).toHaveFocus();
    await userEvent.click(screen.getByRole("button", { name: "Refine description" }));
    const current = optimize.mock.calls[1]![0] as { onText?: (text: string) => void };
    act(() => { current.onText?.("Current stream text"); });
    act(() => { onText?.("Late cancelled stream text"); });
    expect(screen.queryByText("Late cancelled stream text")).not.toBeInTheDocument();
    expect(screen.getByText("Current stream text")).toBeInTheDocument();
    await act(async () => { second.resolve({ text: "Improved request", questions: [] }); });
    expect(view.read()).toBe("Improved request");
    await act(async () => { first.resolve({ text: "Late cancelled output", questions: [] }); });
    expect(screen.queryByText("Late cancelled output")).not.toBeInTheDocument();
  });

  it("aborts when its creation panel unmounts", async () => {
    optimize.mockReturnValue(deferred().promise);
    const view = setup();
    await userEvent.click(screen.getByRole("button", { name: "Refine description" }));
    const signal = optimize.mock.calls[0]![0].signal as AbortSignal;
    const { onText } = optimize.mock.calls[0]![0] as { onText?: (text: string) => void };
    view.unmount();
    expect(signal.aborted).toBe(true);
    act(() => { onText?.("Late unmounted stream text"); });
    expect(view.container).toBeEmptyDOMElement();
    expect(view.editorRef.current.adoptContent).not.toHaveBeenCalled();
  });

  it("keeps failures inline and can regenerate from the latest text", async () => {
    optimize.mockRejectedValueOnce(new Error("Private provider diagnostics"));
    const view = setup();
    await userEvent.click(screen.getByRole("button", { name: "Refine description" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Refinement failed. Try again or create with your current content.");
    expect(screen.queryByText("Private provider diagnostics")).not.toBeInTheDocument();
    view.type("Latest edit");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(view.read()).toBe("Improved request");
    expect(optimize).toHaveBeenLastCalledWith(expect.objectContaining({ text: "Latest edit" }));
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(view.read()).toBe("Latest edit");
  });

  it("explains unavailable AI without exposing server diagnostics", async () => {
    optimize.mockRejectedValueOnce(new ApiError("Private provider details", 503, "Unavailable"));
    const view = setup();
    await userEvent.click(screen.getByRole("button", { name: "Refine description" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("AI refinement is unavailable. You can still create with your current content.");
    expect(view.read()).toBe("Original request");
    expect(screen.queryByText("Private provider details")).not.toBeInTheDocument();
  });

  it("disables empty input and rechecks uploads at invocation time", async () => {
    const view = setup({ value: "", isBlocked: () => true });
    expect(screen.getByRole("button", { name: "Refine description" })).toBeDisabled();
    view.rerender(view.element({ ...view.props, value: "Original request" }));
    await userEvent.click(screen.getByRole("button", { name: "Refine description" }));
    expect(optimize).not.toHaveBeenCalled();
  });

  it.each(["upload", "submission"])("keeps the draft when %s starts during generation", async (gate) => {
    const response = deferred();
    optimize.mockReturnValueOnce(response.promise);
    let blocked = false;
    const view = setup({ isBlocked: () => blocked });
    await userEvent.click(screen.getByRole("button", { name: "Refine description" }));
    if (gate === "upload") blocked = true;
    else view.rerender(view.element({ ...view.props, submitting: true }));
    await act(async () => { response.resolve({ text: "Improved request", questions: [] }); });
    expect(view.editorRef.current.adoptContent).not.toHaveBeenCalled();
    expect(view.read()).toBe("Original request");
    expect(screen.getByTestId("ai-readonly")).toHaveTextContent("Improved request");
  });
});
