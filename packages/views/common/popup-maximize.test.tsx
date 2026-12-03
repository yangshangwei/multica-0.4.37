import { useState } from "react";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { Dialog, DialogBody, DialogContent, DialogMaximize, DialogTitle, DialogTrigger } from "@multica/ui/components/ui/dialog";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogTitle } from "@multica/ui/components/ui/alert-dialog";
import { Sheet, SheetContent, SheetTitle } from "@multica/ui/components/ui/sheet";
import { Command, CommandDialog, CommandInput, CommandItem, CommandList } from "@multica/ui/components/ui/command";
import { renderWithI18n } from "../test/i18n";

afterEach(cleanup);

it("maximizes and restores a dialog without replacing its editor or submitting the form", async () => {
  const user = userEvent.setup();
  const submit = vi.fn((event: React.FormEvent) => event.preventDefault());
  const closed = vi.fn();
  renderWithI18n(<Dialog open onOpenChange={closed}>
    <DialogContent aria-describedby={undefined}>
      <DialogTitle>Write a task</DialogTitle>
      <DialogBody><form onSubmit={submit}><label>Draft<textarea defaultValue="Original draft" /></label><button type="submit">Save</button></form></DialogBody>
    </DialogContent>
  </Dialog>);
  const popup = screen.getByRole("dialog", { name: "Write a task" });
  const editor = screen.getByRole("textbox", { name: "Draft" });
  await user.type(editor, " with details");
  await user.click(screen.getByRole("button", { name: "Maximize" }));
  expect(popup).toHaveAttribute("data-maximized", "true");
  expect(screen.getByRole("button", { name: "Restore" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("textbox", { name: "Draft" })).toBe(editor);
  await user.click(screen.getByRole("button", { name: "Restore" }));
  expect(popup).toHaveAttribute("data-maximized", "false");
  expect(editor).toHaveValue("Original draft with details");
  expect(submit).not.toHaveBeenCalled();
  expect(closed).not.toHaveBeenCalled();
});

it("supports a controlled custom maximize button with localized state", async () => {
  const submit = vi.fn((event: React.FormEvent) => event.preventDefault());
  function Controlled() {
    const [maximized, setMaximized] = useState(false);
    return <Dialog open><DialogContent maximized={maximized} onMaximizedChange={setMaximized} showMaximizeButton={false} aria-describedby={undefined}>
      <DialogTitle>编辑</DialogTitle><form onSubmit={submit}><DialogMaximize /><label>正文<textarea /></label></form>
    </DialogContent></Dialog>;
  }
  const user = userEvent.setup();
  renderWithI18n(<Controlled />, { locale: "zh-Hans" });
  await user.click(screen.getByRole("button", { name: "最大化" }));
  expect(screen.getByRole("dialog", { name: "编辑" })).toHaveAttribute("data-maximized", "true");
  await user.click(screen.getByRole("button", { name: "还原" }));
  expect(screen.getByRole("dialog", { name: "编辑" })).toHaveAttribute("data-maximized", "false");
  expect(submit).not.toHaveBeenCalled();
});

it("keeps retained popup and backdrop hidden after closing while preserving the draft", async () => {
  const user = userEvent.setup();
  renderWithI18n(<Dialog><DialogTrigger>Open editor</DialogTrigger><DialogContent keepMounted aria-describedby={undefined}>
    <DialogTitle>Retained editor</DialogTitle><label>Draft<textarea /></label>
  </DialogContent></Dialog>);
  const popup = document.querySelector('[data-slot="dialog-content"]');
  const backdrop = document.querySelector('[data-slot="dialog-overlay"]');
  expect(popup).not.toBeVisible();
  expect(backdrop).not.toBeVisible();
  const trigger = screen.getByRole("button", { name: "Open editor" });
  await user.click(trigger);
  const editor = screen.getByRole("textbox", { name: "Draft" });
  await user.type(editor, "Keep the text");
  await user.click(screen.getByRole("button", { name: "Maximize" }));
  await user.click(screen.getByRole("button", { name: "Close" }));
  await waitFor(() => {
    expect(popup).not.toBeVisible();
    expect(backdrop).not.toBeVisible();
    expect(trigger).toHaveFocus();
  });
  expect(screen.queryByRole("button", { name: "Restore" })).toBeNull();
  await user.click(trigger);
  expect(screen.getByRole("textbox", { name: "Draft" })).toBe(editor);
  expect(editor).toHaveValue("Keep the text");
  expect(popup).toHaveAttribute("data-maximized", "false");
});

it("keeps the nested dialog size independent from its parent", async () => {
  const user = userEvent.setup();
  renderWithI18n(<Dialog defaultOpen><DialogContent aria-describedby={undefined}>
    <DialogTitle>Parent</DialogTitle>
    <Dialog><DialogTrigger>Open child</DialogTrigger><DialogContent aria-describedby={undefined}>
      <DialogTitle>Child</DialogTitle><label>Child draft<textarea /></label>
    </DialogContent></Dialog>
  </DialogContent></Dialog>);
  const parent = screen.getByRole("dialog", { name: "Parent" });
  await user.click(within(parent).getByRole("button", { name: "Maximize" }));
  await user.click(screen.getByRole("button", { name: "Open child" }));
  const child = screen.getByRole("dialog", { name: "Child" });
  expect(child).toHaveAttribute("data-maximized", "false");
  await user.click(within(child).getByRole("button", { name: "Maximize" }));
  await user.click(within(child).getByRole("button", { name: "Restore" }));
  expect(parent).toHaveAttribute("data-maximized", "true");
  expect(child).toHaveAttribute("data-maximized", "false");
});

it.each(["sheet", "alert"] as const)("preserves the %s input while resizing and keeps cancellation available", async (kind) => {
  const user = userEvent.setup();
  const input = <label>Reason<textarea defaultValue="Keep this reason" /></label>;
  renderWithI18n(kind === "sheet"
    ? <Sheet defaultOpen><SheetContent aria-describedby={undefined}><SheetTitle>Panel</SheetTitle>{input}</SheetContent></Sheet>
    : <AlertDialog defaultOpen><AlertDialogContent aria-describedby={undefined}><AlertDialogTitle>Confirm</AlertDialogTitle>{input}<AlertDialogCancel>Cancel</AlertDialogCancel></AlertDialogContent></AlertDialog>);
  const editor = screen.getByRole("textbox", { name: "Reason" });
  await user.click(screen.getByRole("button", { name: "Maximize" }));
  expect(editor).toHaveValue("Keep this reason");
  await user.click(screen.getByRole("button", { name: "Restore" }));
  expect(screen.getByRole("textbox", { name: "Reason" })).toBe(editor);
  await user.click(screen.getByRole("button", { name: kind === "sheet" ? "Close" : "Cancel" }));
  await waitFor(() => expect(screen.queryByRole(kind === "sheet" ? "dialog" : "alertdialog")).toBeNull());
});

it("preserves a command dialog query and keyboard selection while resizing", async () => {
  const user = userEvent.setup();
  const select = vi.fn();
  renderWithI18n(<CommandDialog defaultOpen title="Find a task" showCloseButton>
    <Command label="Search tasks"><CommandInput /><CommandList>
      <CommandItem value="First task" onSelect={select}>First task</CommandItem>
      <CommandItem value="Second task" onSelect={select}>Second task</CommandItem>
    </CommandList></Command>
  </CommandDialog>);
  const input = screen.getByRole("combobox", { name: "Search tasks" });
  await user.type(input, "Second");
  await user.click(screen.getByRole("button", { name: "Maximize" }));
  await user.click(screen.getByRole("button", { name: "Restore" }));
  expect(screen.getByRole("combobox", { name: "Search tasks" })).toBe(input);
  expect(input).toHaveValue("Second");
  expect(screen.queryByRole("option", { name: "First task" })).toBeNull();
  await user.click(input);
  await user.keyboard("{Enter}");
  expect(select).toHaveBeenCalledWith("Second task");
});
