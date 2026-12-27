"use client";
import { X } from "lucide-react";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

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

interface Question {
  title: string;
  text?: string;
  /** What the button does, such as "Cancel order". */
  yes: string;
  no: string;
}
type AskUser = (question: Question) => Promise<boolean>;

const Questions = createContext<AskUser | null>(null);

/** Asks before something is lost. Closing the question is a no. */
export function useQuestion(): AskUser {
  const ask = useContext(Questions);
  if (!ask) throw Error("Missing questions");
  return ask;
}

export function QuestionProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<(Question & { answer: (yes: boolean) => void }) | null>(null);
  const ask = useCallback<AskUser>(
    (question) =>
      new Promise((resolve) => {
        const answer = (yes: boolean) => {
          setOpen(null);
          resolve(yes);
        };
        setOpen({ ...question, answer });
      }),
    [],
  );
  return (
    <Questions.Provider value={ask}>
      {children}
      {open && (
        <Modal title={open.title} close={() => open.answer(false)}>
          <div className="space-y-3 p-[22px]">
            <h2 className="pr-10">{open.title}</h2>
            {open.text && <p>{open.text}</p>}
            <div className="flex flex-wrap gap-2 pt-2">
              <button type="button" className="btn" onClick={() => open.answer(true)}>
                {open.yes}
              </button>
              <button type="button" className="btn secondary" onClick={() => open.answer(false)}>
                {open.no}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </Questions.Provider>
  );
}
