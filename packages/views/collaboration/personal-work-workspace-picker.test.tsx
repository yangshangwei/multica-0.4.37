import { useState, type ComponentProps } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@multica/core/i18n/react";
import type { Workspace } from "@multica/core/types";
import { Dialog, DialogContent, DialogTitle } from "@multica/ui/components/ui/dialog";
import en from "../locales/en/collaboration.json";
import issues from "../locales/en/issues.json";
import { PersonalWorkWorkspacePicker } from "./personal-work-workspace-picker";

vi.mock("@multica/core/api", () => ({ api: { getBaseUrl: () => "https://example.test/api" } }));

function workspace(id: string, name: string, slug: string): Workspace {
  return { id, name, slug, description: null, context: null, settings: {}, repos: [], issue_prefix: "DEV", avatar_url: null, created_at: "2026-12-06", updated_at: "2026-12-06" };
}

const workspaces = [
  workspace("alpha", "Research", "research-alpha"),
  workspace("beta", "Research", "research-beta"),
  workspace("chinese", "研发协作", "engineering"),
];
type PickerProps = ComponentProps<typeof PersonalWorkWorkspacePicker>;

function Harness({ selectedId = "alpha", onSelect = vi.fn(), ...props }: Partial<PickerProps>) {
  const [selected, setSelected] = useState(selectedId);
  return <I18nProvider locale="en" resources={{ en: { collaboration: en, issues } }}>
    <PersonalWorkWorkspacePicker workspaces={workspaces} selectedId={selected}
      onSelect={(id) => { setSelected(id); onSelect(id); }} disabled={false}
      pending={false} error={false} hasData onRetry={vi.fn()} {...props} />
  </I18nProvider>;
}

describe("PersonalWorkWorkspacePicker", () => {
  it("distinguishes same-name workspaces by slug and selects the matching ID with the keyboard", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<Harness onSelect={onSelect} />);
    const trigger = screen.getByRole("button", { name: en.personalWork.workspace });
    expect(trigger).toHaveAccessibleDescription("Research research-alpha");
    await user.click(trigger);
    const search = await screen.findByPlaceholderText(en.personalWork.workspaceSearch);
    await waitFor(() => expect(search).toHaveFocus());
    expect(screen.getByRole("listbox", { name: en.personalWork.workspace })).toBeVisible();
    expect(screen.getByRole("option", { name: "Research research-alpha", selected: true })).toBeVisible();
    expect(screen.getByRole("option", { name: "Research research-beta", selected: false })).toBeVisible();
    await user.keyboard("{ArrowDown}{ArrowDown}{ArrowUp}");
    expect(search).toHaveAttribute("aria-activedescendant", screen.getByRole("option", { name: "Research research-alpha" }).id);
    await user.type(search, "  BETA  ");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledExactlyOnceWith("beta");
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(trigger).toHaveAccessibleDescription("Research research-beta");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("searches full names and pinyin while retaining server ordering", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: en.personalWork.workspace }));
    const search = await screen.findByPlaceholderText(en.personalWork.workspaceSearch);
    await user.type(search, "RESEARCH");
    expect(screen.getAllByRole("option").map((row) => row.getAttribute("aria-label"))).toEqual(["Research research-alpha", "Research research-beta"]);
    await user.clear(search);
    await user.type(search, "yanfa");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(screen.getByRole("option", { name: "研发协作 engineering" })).toBeVisible();
  });

  it("keeps the current selection through no matches, clearing, and Escape", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<Harness onSelect={onSelect} />);
    const trigger = screen.getByRole("button", { name: en.personalWork.workspace });
    await user.click(trigger);
    const search = await screen.findByPlaceholderText(en.personalWork.workspaceSearch);
    await user.type(search, "absent");
    expect(screen.getByText(en.personalWork.workspaceNoMatches)).toBeVisible();
    await user.keyboard("{Enter}");
    expect(onSelect).not.toHaveBeenCalled();
    await user.clear(search);
    expect(screen.getByRole("option", { name: "Research research-alpha", selected: true })).toBeVisible();
    await user.type(search, "beta");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(trigger).toHaveAccessibleDescription("Research research-alpha");
    await user.click(trigger);
    expect(await screen.findByPlaceholderText(en.personalWork.workspaceSearch)).toHaveValue("");
    expect(screen.getAllByRole("option")).toHaveLength(3);
  });

  it("ignores composing selection and accepts the completed search once", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<Harness onSelect={onSelect} />);
    await user.click(screen.getByRole("button", { name: en.personalWork.workspace }));
    const search = await screen.findByPlaceholderText(en.personalWork.workspaceSearch);
    await user.type(search, "beta");
    fireEvent.keyDown(search, { key: "Enter", isComposing: true });
    fireEvent.keyDown(search, { key: "Enter", keyCode: 229 });
    expect(onSelect).not.toHaveBeenCalled();
    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledExactlyOnceWith("beta");
  });

  it("distinguishes initial loading, request failure, and a confirmed empty directory", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const view = render(<Harness workspaces={[]} pending hasData={false} selectedId="" />);
    await user.click(screen.getByRole("button", { name: en.personalWork.workspace }));
    expect(await screen.findByText(en.personalWork.workspaceLoading)).toBeVisible();
    expect(screen.queryByText(en.personalWork.noWorkspace)).not.toBeInTheDocument();
    view.rerender(<Harness workspaces={[]} error hasData={false} selectedId="" onRetry={onRetry} />);
    expect(screen.getByRole("alert")).toHaveTextContent(en.personalWork.workspaceFailed);
    await user.click(screen.getByRole("button", { name: en.personalWork.refresh }));
    expect(onRetry).toHaveBeenCalledOnce();
    expect(screen.queryByText(en.personalWork.noWorkspace)).not.toBeInTheDocument();
    view.rerender(<Harness workspaces={[]} selectedId="" />);
    expect(screen.getByText(en.personalWork.noWorkspace)).toBeVisible();
  });

  it("retains cached options and selection on refresh failure and closes when locked", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const view = render(<Harness onSelect={onSelect} />);
    const trigger = screen.getByRole("button", { name: en.personalWork.workspace });
    await user.click(trigger);
    view.rerender(<Harness error onSelect={onSelect} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(en.personalWork.workspaceFailed);
    expect(screen.getAllByRole("option")).toHaveLength(3);
    expect(trigger).toHaveAccessibleDescription("Research research-alpha");
    view.rerender(<Harness error disabled onSelect={onSelect} />);
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
    expect(trigger).toBeDisabled();
    await user.keyboard("{Enter}");
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("retains complete long identities in accessible names without extra avatar controls", async () => {
    const user = userEvent.setup();
    const long = workspace("long", "很长的研发协作工作空间名称".repeat(8), "long-workspace-identifier-".repeat(8));
    render(<Harness workspaces={[long]} selectedId="long" />);
    const identity = `${long.name} ${long.slug}`;
    const trigger = screen.getByRole("button", { name: en.personalWork.workspace });
    expect(trigger).toHaveAccessibleDescription(identity);
    await user.click(trigger);
    expect(await screen.findByRole("option", { name: identity, selected: true })).toBeVisible();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("does not silently replace a selected workspace removed from the confirmed directory", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const view = render(<Harness onSelect={onSelect} />);
    view.rerender(<Harness workspaces={[workspaces[1]!]} onSelect={onSelect} />);
    expect(screen.getByRole("alert")).toHaveTextContent(en.personalWork.workspaceUnavailable);
    expect(onSelect).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: en.personalWork.workspace }));
    expect(await screen.findByRole("option", { name: "Research research-beta", selected: false })).toBeVisible();
    await user.click(screen.getByRole("option", { name: "Research research-beta" }));
    expect(onSelect).toHaveBeenCalledExactlyOnceWith("beta");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("closes only the nested picker on the first Escape and then closes its dialog", async () => {
    const user = userEvent.setup();
    function DialogHarness() {
      const [open, setOpen] = useState(true);
      return <I18nProvider locale="en" resources={{ en: { collaboration: en, issues } }}>
        <Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogTitle>Creation</DialogTitle>
          <PersonalWorkWorkspacePicker workspaces={workspaces} selectedId="alpha" onSelect={vi.fn()}
            disabled={false} pending={false} error={false} hasData onRetry={vi.fn()} />
        </DialogContent></Dialog>
      </I18nProvider>;
    }
    render(<DialogHarness />);
    const trigger = await screen.findByRole("button", { name: en.personalWork.workspace });
    await user.click(trigger);
    await waitFor(() => expect(screen.getByPlaceholderText(en.personalWork.workspaceSearch)).toHaveFocus());
    await user.keyboard("{Escape}");
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(screen.getByRole("dialog", { name: "Creation" })).toBeVisible();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});
