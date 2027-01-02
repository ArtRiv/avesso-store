import { cn } from "@/lib/utils";

/**
 * A native `select` that always shows its whole label.
 *
 * Native on purpose: the platform control is already right on a keyboard, on a
 * screen reader and on a phone. What it gets wrong is its own width. A browser
 * may measure the options without the uppercase and the letter spacing they are
 * drawn with, and the longest one loses its last letters.
 *
 * So every label is also laid out, invisible, in the same cell and the same
 * type. The widest one sets the width, with room to spare, and the control does
 * not change size from one choice to the next.
 */
export function FittedSelect({
  options,
  className,
  boxClassName,
  ...props
}: Omit<React.ComponentProps<"select">, "children"> & {
  options: readonly { value: string; label: string }[];
  /** The type and colour of the text. */
  className?: string;
  boxClassName?: string;
}) {
  return (
    <span className={cn("grid shrink-0 items-center", boxClassName)}>
      {options.map(({ value, label }) => (
        <span
          key={value}
          aria-hidden
          className={cn(
            className,
            "invisible col-start-1 row-start-1 h-0 pr-9 whitespace-nowrap",
          )}
        >
          {label}
        </span>
      ))}
      <select
        className={cn(
          className,
          // The caller draws the chevron, so the browser's arrow goes away.
          "col-start-1 row-start-1 h-9 w-full cursor-pointer appearance-none bg-transparent pr-6 outline-none",
        )}
        {...props}
      >
        {options.map(({ value, label }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </span>
  );
}
