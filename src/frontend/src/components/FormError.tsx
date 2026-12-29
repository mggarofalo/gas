import { useEffect, useRef } from "react";

interface FormErrorProps {
  /** The error to show; nothing is rendered for null. */
  message: string | null;
  className?: string;
}

/**
 * A form's save error, shown inline. It takes focus when it appears, so
 * keyboard and screen-reader users land on what went wrong.
 */
export default function FormError({ message, className = "mb-3" }: FormErrorProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!message) return;
    ref.current?.focus({ preventScroll: true });
    // Centre it, so the button under it stays on screen too: the error
    // usually appears at the bottom edge of a phone and pushes the button down.
    ref.current?.scrollIntoView?.({ block: "center" });
  }, [message]);

  if (!message) return null;
  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className={`rounded-lg bg-red-50 dark:bg-red-900/30 p-3 text-left text-sm text-red-700 dark:text-red-400 ${className}`}
    >
      {message}
    </div>
  );
}
