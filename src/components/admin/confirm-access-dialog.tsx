"use client";

import { Dialog } from "radix-ui";

import { Button } from "@/components/ui/button";

/** The yes asked for before somebody's access changes. */
export function ConfirmAccessDialog({
  title,
  action,
  busy,
  onCancel,
  onConfirm,
  onClosed,
  children,
}: {
  title: string;
  action: string;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  /** Where focus goes once the dialog is gone. */
  onClosed: () => void;
  children: React.ReactNode;
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !busy) {
          onCancel();
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-ink/25" />
        <Dialog.Content
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            onClosed();
          }}
          className="fixed top-1/2 left-1/2 max-h-[calc(100vh-32px)] w-[min(440px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto border border-ink bg-paper p-6 outline-none"
        >
          <div className="flex flex-col gap-5">
            <Dialog.Title className="font-heading text-h3 break-words">
              {title}
            </Dialog.Title>
            <Dialog.Description className="text-[15px] leading-relaxed">
              {children}
            </Dialog.Description>
            <div className="flex flex-wrap justify-end gap-2.5">
              <Dialog.Close asChild>
                <Button type="button" variant="secondary" size="admin-lg">
                  Cancelar
                </Button>
              </Dialog.Close>
              <Button
                type="button"
                variant="destructive"
                size="admin-lg"
                aria-disabled={busy}
                onClick={() => {
                  if (!busy) {
                    onConfirm();
                  }
                }}
              >
                {action}
              </Button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
