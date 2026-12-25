"use client";

import * as T from "@radix-ui/react-tooltip";

export function Tip({ content, children, side = "top" }: { content: React.ReactNode; children: React.ReactNode; side?: "top" | "bottom" | "left" | "right" }) {
  return (
    <T.Provider delayDuration={150}>
      <T.Root>
        <T.Trigger asChild>{children}</T.Trigger>
        <T.Portal>
          <T.Content side={side} sideOffset={6} className="z-50 max-w-xs rounded-md border border-line-strong bg-surface-solid px-3 py-2 text-[13.5px] leading-snug text-ink data-[state=delayed-open]:animate-[fadeIn_140ms_ease-out]">
            {content}
            <T.Arrow className="fill-surface-solid" />
          </T.Content>
        </T.Portal>
      </T.Root>
    </T.Provider>
  );
}
