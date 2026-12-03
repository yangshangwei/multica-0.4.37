import { useState } from "react";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import type { SidebarEntryId } from "@multica/core/navigation";
import { renderWithI18n } from "../test/i18n";
import { SidebarNavigationEditor } from "./sidebar-navigation-editor";

function Harness({ onReset = vi.fn(), onChange = vi.fn() }) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState<readonly SidebarEntryId[]>(["chat", "myIssues", "iterations"]);
  return <SidebarNavigationEditor open={open} onOpenChange={setOpen} trigger={<button>Customize navigation</button>} entries={[
    { id: "chat", label: "AI Chat", availability: "available" },
    { id: "myIssues", label: "My Issues", availability: "available" },
    { id: "iterations", label: "Iterations", availability: "unavailable" },
    { id: "triage", label: "Triage", availability: "unknown" },
  ]} pinnedEntryIds={pinned} onPinnedEntryIdsChange={(next) => { setPinned(next); onChange(next); }} onReset={onReset} />;
}

it("edits immediately, retains required and unavailable selections, and appends newly selected entries", async () => {
  const user = userEvent.setup(); const onChange = vi.fn(); const onReset = vi.fn();
  renderWithI18n(<Harness onChange={onChange} onReset={onReset} />);
  await user.click(screen.getByRole("button", { name: "Customize navigation" }));
  expect(screen.getByRole("checkbox", { name: "My Issues" })).toHaveAttribute("aria-disabled", "true");
  expect(screen.getByRole("checkbox", { name: "Iterations" })).toBeChecked();
  expect(screen.getByText("Unavailable in this workspace")).toBeVisible();
  expect(screen.getByText("Open the workspace to confirm availability")).toBeVisible();
  await user.click(screen.getByRole("checkbox", { name: "AI Chat" }));
  expect(onChange).toHaveBeenLastCalledWith(["myIssues", "iterations"]);
  await user.click(screen.getByRole("checkbox", { name: "AI Chat" }));
  expect(onChange).toHaveBeenLastCalledWith(["myIssues", "iterations", "chat"]);
  await user.click(screen.getByRole("button", { name: "Reset favorites" }));
  expect(onReset).toHaveBeenCalledOnce();
});

it("supports keyboard checkbox changes and restores focus on dismissal", async () => {
  const user = userEvent.setup(); const onChange = vi.fn();
  renderWithI18n(<Harness onChange={onChange} />);
  const trigger = screen.getByRole("button", { name: "Customize navigation" });
  await user.click(trigger);
  screen.getByRole("checkbox", { name: "Iterations" }).focus();
  await user.keyboard(" ");
  expect(onChange).toHaveBeenLastCalledWith(["chat", "myIssues"]);
  await user.keyboard("{Escape}");
  await waitFor(() => expect(trigger).toHaveFocus());
});
