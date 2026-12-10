import type { ComponentProps } from "react";
import { cn } from "../lib/utils.ts";

const variants = {
  default: "bg-primary text-primary-foreground hover:bg-primary/90",
  outline: "border border-current/25 hover:bg-current/5",
  ghost: "hover:bg-current/5",
};

export function Button({ className, variant = "default", type = "button", ...props }: ComponentProps<"button"> & {
  variant?: keyof typeof variants;
}) {
  return <button data-slot="button" type={type} className={cn(
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 font-semibold transition-colors disabled:opacity-60",
    variants[variant], className,
  )} {...props} />;
}

const controlClass = "min-h-11 w-full rounded-lg border border-input bg-card px-3 py-2 text-base text-foreground aria-invalid:border-destructive";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input data-slot="input" className={cn(controlClass, className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select data-slot="native-select" className={cn(controlClass, className)} {...props} />;
}
