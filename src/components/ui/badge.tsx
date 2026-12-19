// Status ditulis sebagai teks tenang dengan titik berwarna; warnanya hanya membawa makna.
// Berawal dari badge shadcn/ui (MIT) — https://github.com/shadcn-ui/ui.
import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-medium text-muted-foreground before:h-1.5 before:w-1.5 before:shrink-0 before:rounded-full before:content-['']",
  {
    variants: {
      variant: {
        success: "before:bg-ok",
        warning: "text-warn before:bg-warn",
        danger: "text-bad before:bg-bad",
        info: "before:bg-info",
        muted: "text-faint before:bg-faint/60",
      },
    },
    defaultVariants: { variant: "muted" },
  },
);

export function Badge({ className, variant, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}
