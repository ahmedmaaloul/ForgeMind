import Link from "next/link";
import { cn } from "@/lib/utils";

export function Brand({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      aria-label="ForgeMind home"
      className={cn(
        "inline-flex w-fit items-center gap-2.5 text-lg font-semibold tracking-[-0.035em]",
        className,
      )}
    >
      <svg aria-hidden viewBox="0 0 36 36" className="size-[1.8em]">
        <rect width="36" height="36" rx="9" className="fill-primary" />
        <path
          className="fill-primary-foreground"
          d="M7 12.5 12.5 7H30l-5.5 5.5H7Zm0 8.25 5.5-5.5H24l-5.5 5.5H7Zm0 8.25 5.5-5.5H18L12.5 29H7Z"
        />
      </svg>
      ForgeMind
    </Link>
  );
}
