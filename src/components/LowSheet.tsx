"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";

/** Slides up from the bottom of a phone, sits in the middle of a computer. */
export function LowSheet({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return createPortal(
    <div className="sheet-shade" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div className="low-sheet" role="dialog" aria-label={label}>
        {children}
      </div>
    </div>,
    document.body,
  );
}
