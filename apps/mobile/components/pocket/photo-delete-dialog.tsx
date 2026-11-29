"use client";

import { deletePocketPhoto, getPocket } from "@sast-shop/api";
import { Button } from "@workspace/ui/components/button";
import { Spinner } from "@workspace/ui/components/spinner";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@workspace/ui/components/drawer";
import { PocketInlineError, usePocketAction, usePocketOptions } from "./shared";

export function PocketPhotoDeleteDialog({
  pocketId,
  photoId,
  lifecycleRound,
  onClose,
  onDeleted,
}: {
  pocketId: string;
  lifecycleRound?: string;
  photoId: string;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const options = usePocketOptions();
  const action = usePocketAction({
    reconcile: async () => {
      const latest = await getPocket(pocketId, options);
      if (
        !latest.photos.some(
          (photo) => photo.id === photoId && photo.status !== "deleted",
        )
      ) {
        onDeleted();
        onClose();
      }
      return true;
    },
  });
  return (
    <Drawer
      open
      dismissible={!action.busy}
      onOpenChange={(open) => {
        if (!open && !action.busy) onClose();
      }}
    >
      <DrawerContent className="overflow-clip sm:mx-auto sm:max-w-lg">
        <DrawerHeader className="shrink-0 pb-3">
          <DrawerTitle>删除这张合照？</DrawerTitle>
          <DrawerDescription className="leading-6">
            照片删除后无法查看，分摊名单和账单不受影响
          </DrawerDescription>
        </DrawerHeader>
        {action.error ? (
          <div
            data-vaul-no-drag
            className="app-scrollbar min-h-0 flex-1 overflow-y-auto px-4 pb-2"
            aria-busy={action.busy}
          >
            <PocketInlineError
              message={action.error}
              retry={action.pending ? action.recover : undefined}
            />
          </div>
        ) : null}
        <DrawerFooter className="border-t">
          <Button
            size="touch"
            variant="outline"
            disabled={action.busy}
            onClick={onClose}
          >
            保留照片
          </Button>
          <Button
            size="touch"
            variant="destructive"
            disabled={action.busy}
            onClick={() => {
              void action.run(`delete:${photoId}`, async (requestId) => {
                await deletePocketPhoto(
                  { pocketId, photoId, lifecycleRound, requestId },
                  options,
                );
                onDeleted();
                onClose();
              });
            }}
          >
            {action.busy ? <Spinner data-icon="inline-start" /> : null}
            确认删除
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
