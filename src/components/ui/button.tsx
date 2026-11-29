import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/cn";

export const buttonVariants = cva(
  "inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-[background-color,box-shadow,filter,transform,color] duration-200 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "btn-energy shine font-semibold",
        amber: "shine bg-gradient-to-br from-amber to-amber-mark font-semibold text-[#1c1204] shadow-[0_8px_24px_-8px_rgba(245,158,11,0.6)] hover:brightness-110",
        teal: "shine bg-gradient-to-br from-teal to-teal-mark font-semibold text-[#03201c] shadow-[0_8px_24px_-8px_rgba(45,212,191,0.55)] hover:brightness-110",
        danger: "shine bg-gradient-to-br from-red to-red-mark font-semibold text-[#260707] shadow-[0_8px_24px_-8px_rgba(239,68,68,0.55)] hover:brightness-110",
        secondary: "border border-line-strong bg-surface-2 text-ink backdrop-blur hover:border-accent-2/50 hover:bg-surface-3 hover:shadow-[0_0_0_3px_rgba(34,211,238,0.08)]",
        ghost: "text-ink-2 hover:bg-surface-3 hover:text-ink",
        link: "text-blue underline-offset-4 hover:underline px-0",
      },
      size: {
        sm: "h-8 px-3 text-[13px]",
        md: "h-9 px-4",
        lg: "h-11 px-5 text-[15px]",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, asChild, ...props }, ref) => {
  const Comp = asChild ? Slot : "button";
  return <Comp ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
});
Button.displayName = "Button";
