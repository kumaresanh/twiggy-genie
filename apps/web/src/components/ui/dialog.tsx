"use client";
import { X } from "lucide-react";
import { type ReactNode, useLayoutEffect, useRef } from "react";

export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    const before = document.activeElement;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <button
        type="button"
        className="absolute top-3 right-3 z-10 grid size-[38px] place-items-center rounded-full bg-white"
        aria-label="Close"
        onClick={close}
      >
        <X />
      </button>
      {children}
    </dialog>
  );
}
