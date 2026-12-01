import { toast } from "sonner";

/**
 * In-page confirmation. Native window.confirm is unavailable in some embedded browsers
 * (it returns false without showing anything), so destructive steps ask through a toast.
 */
export function ask(message: string, confirmLabel: string): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (v: boolean) => { if (!settled) { settled = true; resolve(v); } };
    toast(message, {
      duration: 12000,
      action: { label: confirmLabel, onClick: () => done(true) },
      cancel: { label: "取消", onClick: () => done(false) },
      onDismiss: () => done(false),
      onAutoClose: () => done(false),
    });
  });
}
