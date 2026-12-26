"use client";

import { useSyncExternalStore, type ComponentProps } from "react";

const never = () => () => {};

/**
 * A form handled in the browser. Until the page's code has loaded, sending it would only reload
 * the page, lose what was typed and could put it in the address bar. So its fields wait.
 */
export function Form({ children, ...props }: ComponentProps<"form">) {
  const ready = useSyncExternalStore(never, () => true, () => false);
  return (
    <form method="post" {...props}>
      <fieldset disabled={!ready} className="contents">
        {children}
      </fieldset>
    </form>
  );
}
