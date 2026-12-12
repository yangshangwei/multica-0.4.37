import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
const format = vi.hoisted(() => ({ codeBlock: false }));

vi.mock("@floating-ui/dom", () => ({
  autoUpdate: vi.fn(() => vi.fn()),
  computePosition: vi.fn(() =>
    Promise.resolve({
      x: 0,
      y: 0,
      middlewareData: {},
    }),
  ),
  flip: vi.fn(),
  hide: vi.fn(),
  offset: vi.fn(),
  shift: vi.fn(),
}));

vi.mock("@tiptap/react", () => ({
  useEditorState: () => ({
    bold: false,
    italic: false,
    strike: false,
    code: false,
    codeBlock: format.codeBlock,
    highlight: false,
    link: false,
    blockquote: false,
    bulletList: false,
    orderedList: false,
    taskList: false,
    headingLevel: undefined,
  }),
}));

vi.mock("@multica/core/issues/mutations", () => ({
  useCreateIssue: () => ({
    mutateAsync: vi.fn(),
  }),
}));

vi.mock("../i18n", async () => {
  const editor = (await import("../locales/en/editor.json")).default;
  return {
    useT: () => ({
      t: (selector: (resources: typeof editor) => string) => selector(editor),
    }),
  };
});

import { EditorBubbleMenu } from "./bubble-menu";

function createEditor(initialized = false): Editor {
  const chain = {
    focus: vi.fn(),
    toggleBold: vi.fn(),
    toggleItalic: vi.fn(),
    toggleStrike: vi.fn(),
    toggleCode: vi.fn(),
    toggleHighlight: vi.fn(),
    extendMarkRange: vi.fn(),
    unsetLink: vi.fn(),
    setLink: vi.fn(),
    toggleHeading: vi.fn(),
    setParagraph: vi.fn(),
    toggleBulletList: vi.fn(),
    toggleOrderedList: vi.fn(),
    toggleTaskList: vi.fn(),
    toggleBlockquote: vi.fn(),
    insertContentAt: vi.fn(),
    run: vi.fn(),
  };
  for (const method of Object.keys(chain)) {
    if (method !== "run") {
      chain[method as keyof typeof chain] = vi.fn(() => chain) as never;
    }
  }

  return {
    isEditable: true,
    isDestroyed: false,
    isInitialized: initialized,
    state: {
      selection: { empty: false, from: 1, to: 2 },
      doc: {
        textBetween: () => "selected text",
        resolve: () => ({ parent: { type: { name: format.codeBlock ? "codeBlock" : "paragraph" } } }),
      },
    },
    view: {
      dom: document.createElement("div"),
      hasFocus: () => false,
    },
    commands: {
      focus: vi.fn(),
    },
    chain: () => chain,
    getAttributes: () => ({ href: "https://example.com" }),
    on: vi.fn(),
    off: vi.fn(),
  } as unknown as Editor;
}

describe("EditorBubbleMenu accessibility", () => {
  beforeEach(() => { vi.clearAllMocks(); format.codeBlock = false; });

  it("removes an inactive menu from layout and restores it for a selection", () => {
    const editor = createEditor(true);
    Object.assign(editor.state.selection, { empty: true });
    const { container } = render(<EditorBubbleMenu editor={editor} />);
    const menu = container.firstElementChild;
    expect(menu).toHaveAttribute("hidden");

    const transaction = vi.mocked(editor.on).mock.calls.find(([event]) => event === "transaction")?.[1];
    expect(transaction).toBeDefined();
    act(() => {
      Object.assign(editor.state.selection, { empty: false });
      transaction?.({} as never);
    });
    expect(menu).not.toHaveAttribute("hidden");

    act(() => {
      Object.assign(editor.state.selection, { empty: true });
      transaction?.({} as never);
    });
    expect(menu).toHaveAttribute("hidden");
  });

  it("gives every icon-only formatting control an accessible name", () => {
    render(
      <EditorBubbleMenu editor={createEditor()} currentIssueId="issue-parent" />,
    );

    for (const name of [
      "Bold",
      "Italic",
      "Strikethrough",
      "Code",
      "Highlight",
      "Link",
      "List",
      "Task list",
      "Quote",
      "Create sub-issue from selection",
    ]) {
      expect(
        screen.getByLabelText(name, { selector: "button" }),
      ).toBeInTheDocument();
    }
  });

  it("gives every icon-only link editing control an accessible name", () => {
    render(<EditorBubbleMenu editor={createEditor()} />);

    fireEvent.click(screen.getByLabelText("Link", { selector: "button" }));

    expect(
      screen.getByLabelText("Apply link", { selector: "button" }),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText("Remove link", { selector: "button" }),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText("Close link editor", { selector: "button" }),
    ).toBeInTheDocument();
  });

  it("shows selection actions for saved code without exposing formatting controls", () => {
    format.codeBlock = true;
    render(<EditorBubbleMenu editor={createEditor(true)} selectionActions={<button>Act on selected code</button>} />);
    expect(screen.getByRole("button", { name: "Act on selected code" })).toBeVisible();
    expect(screen.queryByLabelText("Bold", { selector: "button" })).not.toBeInTheDocument();
  });

  it("keeps the owning toolbar visible while a selection action portal receives focus", async () => {
    const editor = createEditor(true);
    render(<EditorBubbleMenu editor={editor} selectionActions={<>
      <button>Selection actions</button>
      {createPortal(<button data-selection-action-popup="">Append selected text</button>, document.body)}
    </>} />);
    const item = screen.getByRole("button", { name: "Append selected text" });
    fireEvent.mouseDown(item); item.focus();
    const blur = vi.mocked(editor.on).mock.calls.find(([event]) => event === "blur")?.[1];
    act(() => blur?.({} as never));
    await waitFor(() => expect(screen.getByRole("button", { name: "Selection actions" })).toBeVisible());
    await new Promise((resolve) => setTimeout(resolve, 1));
    expect(screen.getByRole("button", { name: "Selection actions" })).toBeVisible();
  });
});
