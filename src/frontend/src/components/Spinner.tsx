const SIZES = {
  /** Sits beside a label and takes the text colour. */
  sm: "h-4 w-4 border-2 border-current border-t-transparent",
  lg: "h-8 w-8 border-4 border-blue-200 border-t-blue-600 dark:border-blue-800 dark:border-t-blue-400",
};

interface SpinnerProps {
  className?: string;
  size?: keyof typeof SIZES;
  /** What screen readers announce. Pass null when visible text beside the spinner already says it. */
  label?: string | null;
}

export default function Spinner({
  className = "",
  size = "lg",
  label = "Loading",
}: SpinnerProps) {
  return (
    <div
      role={label ? "status" : undefined}
      aria-hidden={label ? undefined : true}
      className={`${size === "sm" ? "inline-flex" : "flex"} items-center justify-center ${className}`}
    >
      <div
        className={`animate-spin rounded-full motion-reduce:animate-pulse ${SIZES[size]}`}
      />
      {label && <span className="sr-only">{label}</span>}
    </div>
  );
}
