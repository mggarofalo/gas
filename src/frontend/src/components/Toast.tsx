import { createContext, useCallback, useContext, useState } from "react";

type ToastType = "success" | "error" | "info";

interface Toast {
  id: number;
  message: string;
  type: ToastType;
}

interface ToastContextValue {
  /**
   * Show a notification. A success or info toast leaves after `durationMs`;
   * an error toast stays until dismissed, so `durationMs` doesn't apply to it.
   */
  toast: (message: string, type?: ToastType, durationMs?: number) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

let nextId = 0;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const addToast = useCallback(
    (message: string, type: ToastType = "info", durationMs = 4000) => {
      const id = nextId++;
      setToasts((prev) => [...prev, { id, message, type }]);
      // An error may arrive while the person is looking elsewhere; keep it.
      if (type === "error") return;
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, durationMs);
    },
    []
  );

  const removeToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ toast: addToast }}>
      {children}
      {/*
        Two live regions that are always on the page: a screen reader announces
        what is added to an existing region, not a region that arrives full.
        On a phone they sit at the top, under the header, clear of a form's
        buttons; from sm up, bottom right.
      */}
      <div className="pointer-events-none fixed inset-x-4 top-[calc(env(safe-area-inset-top)+4.5rem)] z-50 flex flex-col gap-2 sm:inset-x-auto sm:top-auto sm:right-[calc(env(safe-area-inset-right)+1rem)] sm:bottom-[calc(env(safe-area-inset-bottom)+1rem)] sm:max-w-sm">
        <ToastRegion
          role="status"
          toasts={toasts.filter((t) => t.type !== "error")}
          onDismiss={removeToast}
        />
        <ToastRegion
          role="alert"
          toasts={toasts.filter((t) => t.type === "error")}
          onDismiss={removeToast}
        />
      </div>
    </ToastContext.Provider>
  );
}

const COLORS: Record<ToastType, string> = {
  success: "bg-green-700",
  error: "bg-red-700",
  info: "bg-blue-600",
};

function ToastRegion({
  role,
  toasts,
  onDismiss,
}: {
  role: "status" | "alert";
  toasts: Toast[];
  onDismiss: (id: number) => void;
}) {
  return (
    <div
      role={role}
      // Announce only the toast that was added, not the whole region again.
      aria-atomic="false"
      data-toast-region
      className="flex flex-col gap-2"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium text-white shadow-lg transition-all ${COLORS[t.type]}`}
        >
          <span className="flex-1">{t.message}</span>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            aria-label="Dismiss notification"
            className="ml-2 flex min-h-6 min-w-6 items-center justify-center rounded text-lg text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            &times;
          </button>
        </div>
      ))}
    </div>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}
