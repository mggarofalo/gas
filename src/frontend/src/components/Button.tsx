import type { ButtonHTMLAttributes, MouseEvent } from "react";
import Spinner from "@/components/Spinner";

const VARIANTS = {
  primary:
    "rounded-lg bg-blue-600 dark:bg-blue-500 text-white shadow-sm dark:shadow-gray-900/30 hover:bg-blue-700 dark:hover:bg-blue-600",
  secondary:
    "rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700",
  success:
    "rounded-lg bg-green-600 dark:bg-green-500 text-white hover:bg-green-700 dark:hover:bg-green-600",
  "success-outline":
    "rounded-lg border border-green-300 dark:border-green-700 text-green-600 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-900/30",
  "danger-outline":
    "rounded-lg border border-red-300 dark:border-red-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30",
  link: "text-blue-600 dark:text-blue-400 hover:underline",
};

const SIZES = {
  sm: "px-3 py-1.5",
  md: "px-4 py-2",
  lg: "px-4 py-2.5",
  /** No padding, for the link variant in running text. */
  inline: "",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
  /** The action this button started is still running. */
  pending?: boolean;
  /** Replaces the children while pending, e.g. "Saving...". */
  pendingLabel?: string;
}

function ignoreClick(e: MouseEvent) {
  // Also stops a submit button from submitting its form.
  e.preventDefault();
}

/**
 * A button for an action that can be pending. Static buttons don't need it.
 *
 * While pending it shows a spinner and the pending label and ignores clicks,
 * but it is `aria-disabled`, not `disabled`, so it keeps keyboard focus.
 */
export default function Button({
  variant = "primary",
  size = "md",
  pending = false,
  pendingLabel,
  type = "button",
  disabled,
  className = "",
  onClick,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled}
      aria-disabled={pending || undefined}
      onClick={pending ? ignoreClick : onClick}
      className={`inline-flex items-center justify-center gap-2 text-sm font-medium disabled:opacity-50 aria-disabled:cursor-progress ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...rest}
    >
      {pending && <Spinner size="sm" label={null} />}
      {pending && pendingLabel ? pendingLabel : children}
    </button>
  );
}
