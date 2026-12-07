// @vitest-environment jsdom

import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithI18n } from "../test/i18n";

const uploadMock = vi.hoisted(() => vi.fn());
const toastError = vi.hoisted(() => vi.fn());
const toastSuccess = vi.hoisted(() => vi.fn());

vi.mock("sonner", () => ({
  toast: { error: toastError, success: toastSuccess },
}));

vi.mock("@multica/core/api", () => ({
  api: { getBaseUrl: () => "https://api.test" },
}));

vi.mock("@multica/core/hooks/use-file-upload", () => ({
  useFileUpload: () => ({ upload: uploadMock }),
}));

// Stands in for the crop UI so the upload path is reachable without a real
// canvas; the cropping itself is covered by avatar-crop.test.ts.
vi.mock("./avatar-crop-dialog", () => ({
  AvatarCropDialog: ({
    open,
    onCropped,
  }: {
    open: boolean;
    onCropped: (file: File) => void;
  }) =>
    open ? (
      <button type="button" onClick={() => onCropped(imageFile())}>
        crop
      </button>
    ) : null,
}));

import { AvatarUploadControl } from "./avatar-upload-control";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function imageFile() {
  return new File(["x"], "avatar.png", { type: "image/png" });
}

function openPicker() {
  fireEvent.click(screen.getByRole("button", { name: "Change avatar" }));
}

function fileInput(container: HTMLElement) {
  const input = container.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error("file input not rendered");
  return input;
}

function spyOnFileDialog(container: HTMLElement) {
  return vi.spyOn(fileInput(container), "click").mockImplementation(() => {});
}

// Drives the whole image path: choose a file, then crop-and-save.
function uploadImage(container: HTMLElement) {
  fireEvent.change(fileInput(container), {
    target: { files: [imageFile()] },
  });
  fireEvent.click(screen.getByRole("button", { name: "crop" }));
}

describe("AvatarUploadControl", () => {
  // Without an emoji handler the control keeps its original single-purpose
  // shape: one click, one file dialog, no menu in between.
  it("goes straight to the file dialog when emoji is not offered", () => {
    const { container } = renderWithI18n(
      <AvatarUploadControl variant="user" value={null} onUploaded={vi.fn()} />,
    );
    const openDialog = spyOnFileDialog(container);

    fireEvent.click(screen.getByRole("button", { name: "Change avatar" }));

    expect(openDialog).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Upload image")).not.toBeInTheDocument();
  });

  it("offers both an image upload and Lucide icons", async () => {
    renderWithI18n(
      <AvatarUploadControl
        variant="agent"
        value={null}
        onUploaded={vi.fn()}
        onIconSelected={vi.fn()}
      />,
    );

    openPicker();

    expect(
      await screen.findByRole("button", { name: "Upload image" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bot" })).toBeInTheDocument();
  });

  // The caller persists whatever it gets straight into `avatar_url`, so the
  // control has to emit the marker the renderers parse, not the bare icon name.
  it("emits the icon marker value the server stores", async () => {
    const onIconSelected = vi.fn();
    renderWithI18n(
      <AvatarUploadControl
        variant="agent"
        value={null}
        onUploaded={vi.fn()}
        onIconSelected={onIconSelected}
      />,
    );

    openPicker();
    fireEvent.click(await screen.findByRole("button", { name: "Bot" }));

    await waitFor(() =>
      expect(onIconSelected).toHaveBeenCalledWith("icon:bot"),
    );
  });

  it("still reaches the file dialog through the picker", async () => {
    const { container } = renderWithI18n(
      <AvatarUploadControl
        variant="agent"
        value={null}
        onUploaded={vi.fn()}
        onIconSelected={vi.fn()}
      />,
    );
    const openDialog = spyOnFileDialog(container);

    openPicker();
    fireEvent.click(await screen.findByRole("button", { name: "Upload image" }));

    expect(openDialog).toHaveBeenCalledTimes(1);
  });

  it("marks the agent's legacy avatar icon as the selected suggestion", async () => {
    renderWithI18n(
      <AvatarUploadControl
        variant="agent"
        value="emoji:🚀"
        onUploaded={vi.fn()}
        onIconSelected={vi.fn()}
      />,
    );

    openPicker();

    expect(await screen.findByRole("button", { name: "Rocket" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "Bot" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  // An edit caller PATCHes on every pick. Two in flight at once are
  // last-one-to-arrive-wins on the server, so the user's newer choice can lose
  // to the older one and stick — the avatar has to be locked until the save
  // settles.
  it("locks the avatar until a pick has finished saving", async () => {
    let settle = () => {};
    const onIconSelected = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          settle = resolve;
        }),
    );
    renderWithI18n(
      <AvatarUploadControl
        variant="agent"
        value={null}
        onUploaded={vi.fn()}
        onIconSelected={onIconSelected}
      />,
    );

    openPicker();
    fireEvent.click(await screen.findByRole("button", { name: "Bot" }));

    const trigger = screen.getByRole("button", { name: "Change avatar" });
    await waitFor(() => expect(trigger).toBeDisabled());

    // A second pick must not even be reachable while the first is in flight.
    fireEvent.click(trigger);
    expect(screen.queryByText("Upload image")).not.toBeInTheDocument();
    expect(onIconSelected).toHaveBeenCalledTimes(1);

    await act(async () => settle());
    await waitFor(() => expect(trigger).not.toBeDisabled());
  });

  // The caller that performed the write reports its own failure and rethrows so
  // autosave can show a failed state; toasting here too would double it up.
  it("leaves a failed save to the caller that performed it", async () => {
    renderWithI18n(
      <AvatarUploadControl
        variant="agent"
        value={null}
        onUploaded={vi.fn()}
        onIconSelected={() => Promise.reject(new Error("nope"))}
      />,
    );

    openPicker();
    fireEvent.click(await screen.findByRole("button", { name: "Bot" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Change avatar" })).not
        .toBeDisabled(),
    );
    expect(toastError).not.toHaveBeenCalled();
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it("leaves a failed image save to the caller too", async () => {
    uploadMock.mockResolvedValueOnce({ link: "https://cdn.test/a.png" });
    const { container } = renderWithI18n(
      <AvatarUploadControl
        variant="agent"
        value={null}
        onUploaded={() => Promise.reject(new Error("nope"))}
      />,
    );

    uploadImage(container);

    await waitFor(() => expect(uploadMock).toHaveBeenCalled());
    await waitFor(() => expect(toastSuccess).not.toHaveBeenCalled());
    expect(toastError).not.toHaveBeenCalled();
  });

  // The upload is the one failure this control owns — nothing else reports it.
  it("reports an upload failure itself", async () => {
    uploadMock.mockRejectedValueOnce(new Error("network down"));
    const { container } = renderWithI18n(
      <AvatarUploadControl variant="agent" value={null} onUploaded={vi.fn()} />,
    );

    uploadImage(container);

    await waitFor(() => expect(toastError).toHaveBeenCalledWith("network down"));
  });

  it("does not dispatch an upload for a replaced personal session", () => {
    const { container } = renderWithI18n(<AvatarUploadControl variant="user" value={null} onUploaded={vi.fn()} isCurrent={() => false} />);
    uploadImage(container);
    expect(uploadMock).not.toHaveBeenCalled();
  });

  it("suppresses stale upload completion before persistence and feedback", async () => {
    let settle!: (value: { link: string }) => void;
    let current = true;
    uploadMock.mockReturnValueOnce(new Promise<{ link: string }>((resolve) => { settle = resolve; }));
    const onUploaded = vi.fn();
    const { container } = renderWithI18n(<AvatarUploadControl variant="user" value={null} onUploaded={onUploaded} isCurrent={() => current} />);
    uploadImage(container);
    current = false;
    await act(async () => settle({ link: "/stale-avatar.png" }));
    expect(onUploaded).not.toHaveBeenCalled();
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(toastError).not.toHaveBeenCalled();
  });

  it("does not announce an upload failure after the control unmounts", async () => {
    let reject!: (error: Error) => void;
    uploadMock.mockReturnValueOnce(new Promise((_, rejectPromise) => { reject = rejectPromise; }));
    const { container, unmount } = renderWithI18n(<AvatarUploadControl variant="user" value={null} onUploaded={vi.fn()} />);
    uploadImage(container);
    unmount();
    await act(async () => reject(new Error("old failure")));
    expect(toastError).not.toHaveBeenCalled();
  });

  it("does not announce success after an accepted persistence callback becomes stale", async () => {
    let settle!: () => void;
    let current = true;
    uploadMock.mockResolvedValueOnce({ link: "/avatar.png" });
    const onUploaded = vi.fn(() => new Promise<void>((resolve) => { settle = resolve; }));
    const { container } = renderWithI18n(<AvatarUploadControl variant="user" value={null} onUploaded={onUploaded} isCurrent={() => current} />);
    uploadImage(container);
    await waitFor(() => expect(onUploaded).toHaveBeenCalledOnce());
    current = false;
    await act(async () => settle());
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  // Agent settings showed the red seal PNG while every ActorAvatar showed the
  // green Fu; the editor has to match. Accepted values: avatar-icon.test.tsx.
  it("shows the built-in Fu avatar like ActorAvatar does", () => {
    renderWithI18n(
      <AvatarUploadControl
        variant="agent"
        value="/api/avatars/builtin/afu-seal-v1.png"
        name="小阿孚"
        onUploaded={vi.fn()}
        onIconSelected={vi.fn()}
      />,
    );

    const trigger = screen.getByRole("button", { name: "Change avatar" });
    expect(trigger).toHaveTextContent("孚");
    expect(trigger).toHaveClass("bg-skill-quality/12", "text-skill-quality");
    expect(trigger.querySelector("img, svg.lucide-bot")).toBeNull();
  });

  it("cannot be opened when the caller lacks edit permission", () => {
    renderWithI18n(
      <AvatarUploadControl
        variant="agent"
        value={null}
        disabled
        onUploaded={vi.fn()}
        onIconSelected={vi.fn()}
      />,
    );

    const trigger = screen.getByRole("button", { name: "Change avatar" });
    expect(trigger).toBeDisabled();
    fireEvent.click(trigger);
    expect(screen.queryByText("Upload image")).not.toBeInTheDocument();
  });
});

it("shows a shared avatar preview while preserving upload behavior", async () => {
  const { container } = renderWithI18n(
    <AvatarUploadControl variant="squad" value="emoji:📦" onUploaded={vi.fn()} preview={<span data-testid="squad-preview">Squad icon</span>} />,
  );
  expect(screen.getByTestId("squad-preview")).toBeVisible();
  expect(screen.queryByText("📦")).toBeNull();
  const openDialog = spyOnFileDialog(container);
  fireEvent.click(screen.getByRole("button", { name: "Change avatar" }));
  fireEvent.click(await screen.findByRole("button", { name: "Upload image" }));
  expect(openDialog).toHaveBeenCalledTimes(1);
});

it("saves a squad icon through the existing upload callback", async () => {
  const onUploaded = vi.fn();
  renderWithI18n(<AvatarUploadControl variant="squad" value={null} onUploaded={onUploaded} onClear={vi.fn()} />);
  expect(screen.queryByRole("button", { name: "Remove avatar" })).toBeNull();
  openPicker();
  fireEvent.click(await screen.findByRole("button", { name: "Rocket" }));
  await waitFor(() => expect(onUploaded).toHaveBeenCalledWith("icon:rocket"));
});
