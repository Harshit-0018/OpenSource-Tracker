import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import type { ComponentProps } from "react";
const styles = cva(
  "inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium disabled:opacity-50",
  {
    variants: { variant: { default: "primary", outline: "outline-btn" } },
    defaultVariants: { variant: "outline" },
  },
);
export function Button({
  asChild,
  variant,
  ...props
}: ComponentProps<"button"> & {
  asChild?: boolean;
  variant?: "default" | "outline";
}) {
  const Comp = asChild ? Slot : "button";
  return <Comp {...props} className={styles({ variant })} />;
}
