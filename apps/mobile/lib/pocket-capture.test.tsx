// @vitest-environment jsdom

import React, { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PocketDetail } from "@sast-shop/api";
import type { PocketUpload } from "./pocket-upload";
import { PocketCapture } from "../components/pocket/pocket-capture";

const rpc = vi.hoisted(() => ({
  getPocket: vi.fn(),
  getPocketCapabilities: vi.fn(),
  addPocketPhotos: vi.fn(),
  startPocketRecognition: vi.fn(),
  uploadPocketPhoto: vi.fn(),
}));

vi.mock("@sast-shop/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@sast-shop/api")>()),
  getPocket: rpc.getPocket,
  getPocketCapabilities: rpc.getPocketCapabilities,
  addPocketPhotos: rpc.addPocketPhotos,
  startPocketRecognition: rpc.startPocketRecognition,
}));
vi.mock("./pocket-upload", () => ({
  uploadPocketPhoto: rpc.uploadPocketPhoto,
}));
vi.mock("../components/mobile-header-actions", () => ({
  MobileHeaderActions: ({ children }: { children: ReactNode }) => (
    <aside>{children}</aside>
  ),
}));
vi.mock("../components/mobile-fixed-footer", () => ({
  MobileFixedFooter: ({ children }: { children: ReactNode }) => (
    <footer>{children}</footer>
  ),
}));
vi.mock("../components/transaction-agreement-provider", () => ({
  useTransactionAgreement: () => ({ ensureAgreement: vi.fn() }),
}));
vi.mock("../components/managed-image", () => ({
  ManagedImage: ({ alt }: { alt: string }) => <span aria-label={alt} />,
}));
vi.mock("../components/pocket/members-drawer", () => ({
  PocketMembersDrawer: () => null,
}));
vi.mock("../components/pocket/photo-delete-dialog", () => ({
  PocketPhotoDeleteDialog: () => null,
}));
vi.mock("@workspace/ui/components/drawer", () => {
  const Section = ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  );
  return {
    Drawer: ({ open, children }: { open: boolean; children: ReactNode }) =>
      open ? <section role="dialog">{children}</section> : null,
    DrawerContent: Section,
    DrawerDescription: Section,
    DrawerHeader: Section,
    DrawerTitle: ({ children }: { children: ReactNode }) => <h2>{children}</h2>,
    DrawerFooter: Section,
  };
});

const owner = { id: "1", name: "同学甲", avatarUrl: "" };
const photo = new File(["group"], "group.jpg", { type: "image/jpeg" });
const upload: PocketUpload = {
  uploadId: "77",
  previewUrl: "https://images.test/group.jpg",
  expiresAt: "2099-01-01T00:00:00Z",
};

let root: Root;
let container: HTMLDivElement;
let detail: PocketDetail;

function button(text: string) {
  return [...container.querySelectorAll<HTMLButtonElement>("button")].find(
    (item) => item.textContent === text,
  );
}

async function choose(file = photo) {
  const input = container.querySelector<HTMLInputElement>(
    'input[type="file"][multiple]',
  )!;
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
  await act(async () =>
    input.dispatchEvent(new Event("change", { bubbles: true })),
  );
}

beforeEach(async () => {
  vi.stubGlobal("React", React);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.resetAllMocks();
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL = vi.fn(() => "blob:capture-selected");
      static revokeObjectURL = vi.fn();
    },
  );
  detail = {
    pocket: {
      id: "12",
      ownerId: owner.id,
      owner,
      title: "周五晚饭",
      totalCents: 12000,
      status: "draft",
      revision: "1",
      participantCount: 1,
      ownerShareCents: 12000,
      receivableCents: 0,
      createdAt: null,
      updatedAt: null,
      publishedAt: null,
      cancelReason: "",
      isOwner: true,
    },
    isOwner: true,
    members: [],
    photos: [],
    jobs: [],
    notifications: [],
  };
  rpc.getPocket.mockResolvedValue(detail);
  rpc.getPocketCapabilities.mockResolvedValue({
    faceRecognitionAvailable: true,
    photoUploadAvailable: true,
    notificationsAvailable: false,
    faceConsentVersion: "face-v1",
    photoConsentVersion: "photo-v1",
    maxPhotos: 10,
    maxMembers: 50,
    maxUploadBytes: 10 * 1024 * 1024,
  });
  rpc.uploadPocketPhoto.mockResolvedValue(upload);
  rpc.addPocketPhotos.mockResolvedValue({
    pocket: { ...detail.pocket, revision: "2" },
    photos: [],
  });
  rpc.startPocketRecognition.mockResolvedValue({
    id: "job-1",
    kind: "recognize",
    status: "queued",
    completedItems: 0,
    totalItems: 1,
    failedItems: 0,
    errorCode: "",
    retryable: false,
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(<PocketCapture pocketId="12" />));
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe("PocketCapture", () => {
  it("provides a header link to the draft detail page", () => {
    const link = container.querySelector<HTMLAnchorElement>(
      'aside a[href="/pocket/12"]',
    );
    expect(link).not.toBeNull();
    expect(link?.textContent).toBe("活动详情");
  });

  it("permits local photo selection before consent without uploading until consent is checked", async () => {
    const uploadButton = button("上传并识别")!;
    expect(uploadButton.disabled).toBe(true);
    expect(container.textContent).toContain("请先勾选上方知情同意后再上传合照");
    expect(
      container.querySelector<HTMLInputElement>('input[type="file"][multiple]')!
        .disabled,
    ).toBe(false);

    await choose();
    expect(
      container.querySelector('[aria-label="待上传照片 1"]'),
    ).not.toBeNull();
    expect(uploadButton.disabled).toBe(true);
    await act(async () => uploadButton.click());
    expect(rpc.uploadPocketPhoto).not.toHaveBeenCalled();
    expect(rpc.addPocketPhotos).not.toHaveBeenCalled();

    const consentCheckbox =
      container.querySelector<HTMLButtonElement>('[role="checkbox"]')!;
    await act(async () => consentCheckbox.click());
    expect(container.textContent).not.toContain(
      "请先勾选上方知情同意后再上传合照",
    );
    expect(uploadButton.disabled).toBe(false);
  });
});
