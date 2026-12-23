"use client";

import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Open dialogs, topmost last, so that Escape closes one at a time. */
const openDialogs: object[] = [];

/** True while any dialog is open; page-wide keyboard shortcuts must then stay quiet. */
export function isDialogOpen(): boolean {
  return openDialogs.length > 0;
}

/**
 * Keyboard behaviour of a dialog: focus moves in and stays in, Escape closes it,
 * the page behind does not scroll, and focus returns to where it was.
 */
export function useDialogFocus(
  panelRef: RefObject<HTMLElement | null>,
  { active, onClose }: { active: boolean; onClose: () => void }
) {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const panel = panelRef.current;
    if (!active || !panel) return;

    const self = {};
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // An autoFocus field takes focus before this runs, so the opener is read from the page.
    const opener = before && !panel.contains(before) ? before : lastFocusedOutside;
    openDialogs.push(self);
    const overflowBefore = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!panel.contains(document.activeElement)) panel.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (openDialogs[openDialogs.length - 1] !== self) return;
      if (event.key === "Escape") {
        // An open list inside the dialog takes the first Escape.
        const target = event.target instanceof HTMLElement ? event.target : null;
        if (target?.getAttribute("role") === "combobox" && target.ariaExpanded === "true") return;
        event.preventDefault();
        event.stopPropagation();
        closeRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (item) => item.getClientRects().length > 0
      );
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const current = document.activeElement;
      const outside = !panel.contains(current) || current === panel;
      if (event.shiftKey && (outside || current === first)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (outside || current === last)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);

    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      openDialogs.splice(openDialogs.indexOf(self), 1);
      document.body.style.overflow = overflowBefore;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [active, panelRef]);
}

let lastFocusedOutside: HTMLElement | null = null;
if (typeof document !== "undefined") {
  document.addEventListener("focusin", (event) => {
    const target = event.target;
    if (target instanceof HTMLElement && !target.closest('[role="dialog"], [role="alertdialog"]')) {
      lastFocusedOutside = target;
    }
  });
}
