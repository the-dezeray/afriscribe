"use client";

import { useEffect, useRef } from "react";
import { AlertTriangle } from "lucide-react";
import { buttonClass } from "@/lib/utils";
import { useApp } from "./providers";

export function ConfirmDialog() {
  const { state, resolveConfirm } = useApp();
  const confirm = state.confirm;
  const okRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!confirm) return;
    okRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        resolveConfirm(false);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [confirm, resolveConfirm]);

  if (!confirm) return null;
  const options = confirm.options;
  const danger = options.danger !== false;

  return (
    <div
      className="animate-overlay-in fixed inset-0 z-[180] flex items-center justify-center bg-brand-900/45 p-5 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) resolveConfirm(false);
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-message"
        className="animate-modal-in w-full max-w-[420px] rounded-[26px] bg-white p-7 text-center shadow-2xl"
      >
        <span className="mx-auto mb-3.5 grid h-12 w-12 place-items-center rounded-2xl bg-amber-50 text-amber-600">
          <AlertTriangle className="h-5 w-5" />
        </span>
        <h2 id="confirm-title" className="text-xl font-extrabold tracking-tight text-slate-800">
          {options.title}
        </h2>
        <p id="confirm-message" className="mt-2 text-sm text-slate-500">
          {options.message}
        </p>
        <div className="mt-6 flex justify-center gap-2.5">
          <button
            type="button"
            onClick={() => resolveConfirm(false)}
            className={buttonClass("quiet", "md")}
          >
            {options.cancelLabel ?? "Cancel"}
          </button>
          <button
            ref={okRef}
            type="button"
            onClick={() => resolveConfirm(true)}
            className={buttonClass(danger ? "danger-solid" : "primary", "md")}
          >
            {options.confirmLabel ?? "Confirm"}
          </button>
        </div>
      </div>
    </div>
  );
}
