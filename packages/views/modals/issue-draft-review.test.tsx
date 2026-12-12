import { type ComponentProps } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@multica/core/i18n/react";
import enModals from "../locales/en/modals.json";
import { IssueDraftReview } from "./issue-draft-review";

const source = {
  title: "Invitation request",
  text: "Send an email or a link.\nIt expires in 7 days.\n!file[spec](/uploads/spec.md)",
};
const draft = {
  title: "Invite members",
  description: "Invite members by email or link.\n!file[spec](/uploads/spec.md)",
  criteria: [
    { text: "Links expire after a week", source: "expires in 7 days" },
    { text: "Email invitations work", source: "an email" },
  ],
};

function setup(overrides: Partial<ComponentProps<typeof IssueDraftReview>> = {}) {
  const props: ComponentProps<typeof IssueDraftReview> = {
    source, draft, mode: "agent", pending: false, error: null, disabled: false,
    onChange: vi.fn(), onRetry: vi.fn(), onCancel: vi.fn(), onSwitchMode: vi.fn(),
    ...overrides,
  };
  render(<I18nProvider locale="en" resources={{ en: { modals: enModals } }}>
    <IssueDraftReview {...props} />
  </I18nProvider>);
  return props;
}

afterEach(() => vi.unstubAllGlobals());

describe("IssueDraftReview", () => {
  it("links verbatim quotes to their criteria in both directions without executing Markdown", async () => {
    const user = userEvent.setup();
    const props = setup({ draft: { ...draft, description: "![attachment](/uploads/file.png) <button>unsafe</button>" } });
    const original = screen.getByTestId("draft-source-text");
    expect(original.textContent).toBe(source.text);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "unsafe" })).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    const quote = within(original).getByRole("button", { name: "an email" });
    const criterion = screen.getByRole("button", { name: "Email invitations work" });
    await user.hover(quote);
    expect(criterion).toHaveAttribute("data-highlighted", "true");
    await user.unhover(quote);
    expect(criterion).not.toHaveAttribute("data-highlighted", "true");
    fireEvent.focus(criterion);
    expect(quote).toHaveAttribute("data-highlighted", "true");
    await user.click(screen.getByRole("button", { name: "Edit manually" }));
    expect(props.onSwitchMode).toHaveBeenCalledOnce();
    expect(props.onChange).not.toHaveBeenCalled();
  });

  it("preserves exact text with overlapping evidence and keeps each criterion reachable", async () => {
    const props = setup({ draft: { ...draft, criteria: [
      { text: "Email", source: "an email" }, { text: "Alternative", source: "email or a link" },
    ] } });
    const original = screen.getByTestId("draft-source-text");
    expect(original.textContent).toBe(source.text);
    await userEvent.click(within(original).getByRole("button", { name: "email" }));
    for (const name of ["Email", "Alternative"]) {
      expect(screen.getByRole("button", { name })).toHaveAttribute("data-highlighted", "true");
    }
    expect(props.onChange).not.toHaveBeenCalled();
  });

  it("edits a separate copy, including untouched file references and criterion evidence", async () => {
    const props = setup({ mode: "manual" });
    const title = screen.getByRole("textbox", { name: "Draft title" });
    expect(title).toBeRequired();
    fireEvent.change(title, { target: { value: "New title" } });
    expect(props.onChange).toHaveBeenLastCalledWith({ ...draft, title: "New title" });
    const description = screen.getByRole("textbox", { name: "Draft description" });
    expect(description).toHaveValue(draft.description);
    fireEvent.change(description, { target: { value: "**Edited**" } });
    expect(props.onChange).toHaveBeenLastCalledWith({ ...draft, description: "**Edited**" });
    fireEvent.change(screen.getByRole("textbox", { name: "Criterion 1" }), { target: { value: "Check the expiry" } });
    expect(props.onChange).toHaveBeenLastCalledWith({
      ...draft, criteria: [{ text: "Check the expiry", source: "expires in 7 days" }, draft.criteria[1]],
    });
    expect(screen.getByTestId("draft-source-text").textContent).toBe(source.text);
    await userEvent.click(screen.getByRole("button", { name: "Back to agent" }));
    expect(props.onSwitchMode).toHaveBeenCalledOnce();
  });

  it("keeps the picker available when collapsed and opens the source on criterion activation", async () => {
    vi.stubGlobal("innerWidth", 390);
    setup({ actor: <button type="button">Choose creator</button> });
    const toggle = screen.getByRole("button", { name: "Original request" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: "Choose creator" })).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Email invitations work" }));
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: "an email" })).toHaveAttribute("data-highlighted", "true");
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("does not invent criteria or offer an unavailable handoff", async () => {
    const props = setup({ mode: "manual", draft: { ...draft, criteria: [] }, onSwitchMode: undefined });
    expect(screen.queryByText("Acceptance criteria")).not.toBeInTheDocument();
    expect(screen.queryByText("Back to agent")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Regenerate" }));
    expect(props.onRetry).toHaveBeenCalledOnce();
  });

  it("cancels loading without leaving a stale editable draft", async () => {
    const props = setup({ pending: true, mode: "manual", disabled: true });
    expect(screen.getByRole("status")).toHaveTextContent("Preparing draft");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(props.onCancel).toHaveBeenCalledOnce();
    expect(props.onRetry).not.toHaveBeenCalled();
  });

  it("keeps the original on failure and offers retry", async () => {
    const props = setup({ error: "Service unavailable", draft: null });
    expect(screen.getByRole("alert")).toHaveTextContent("Service unavailable");
    expect(screen.getByTestId("draft-source-text").textContent).toBe(source.text);
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(props.onRetry).toHaveBeenCalledOnce();
  });
});

it("uses a split layout at short landscape widths to leave the draft visible", () => {
  vi.stubGlobal("innerWidth", 667);
  setup();
  expect(screen.getByRole("heading", { name: "Original request" })).toBeVisible();
  expect(screen.getByTestId("draft-source-text")).toBeVisible();
});
