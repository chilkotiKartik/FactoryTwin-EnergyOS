"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { loginAction } from "@/app/actions";
import { phoneBox } from "@/components/live/use-live";
import { SubmitButton } from "@/components/ui/submit";
import { cn } from "@/lib/cn";
import { forgetDay } from "@/lib/live-store";

export interface DemoAccount {
  email: string;
  name: string;
  role: string;
  can: string;
}

const field = "h-11 w-full rounded-control border border-line-strong bg-surface-2 px-3 text-[16px] text-ink focus:border-ink aria-[invalid=true]:border-red";

export function LoginForm({ next, demo }: { next?: string; demo?: { password: string; accounts: DemoAccount[] } }) {
  const [state, action] = useActionState(loginAction, null);
  const [show, setShow] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passRef = useRef<HTMLInputElement>(null);
  // Whoever signs in next must not tap on the day of the person before. Their unsent taps stay.
  useEffect(() => forgetDay(phoneBox), []);
  const failed = Boolean(state && !state.ok);

  function signInAs(email: string) {
    if (!demo || !emailRef.current || !passRef.current) return;
    emailRef.current.value = email;
    passRef.current.value = demo.password;
    formRef.current?.requestSubmit();
  }

  return (
    <>
      <form ref={formRef} action={action} className="mt-7 flex flex-col gap-4" noValidate>
        {next ? <input type="hidden" name="next" value={next} /> : null}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="email" className="font-medium">
            Email
          </label>
            <input ref={emailRef} id="email" name="email" type="email" autoComplete="username" required defaultValue="supervisor@foundry-a.test" aria-invalid={failed} className={field} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="password" className="font-medium">
            Password
          </label>
          <div className="relative">
            <input ref={passRef} id="password" name="password" type={show ? "text" : "password"} autoComplete="current-password" required aria-invalid={failed} className={cn(field, "pr-11")} />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              aria-label={show ? "Hide password" : "Show password"}
              aria-pressed={show}
              className="absolute right-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-control text-ink-3 hover:bg-surface-3 hover:text-ink"
            >
              {show ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
            </button>
          </div>
        </div>
        {failed ? (
          <p role="alert" className="rounded-control border border-red/25 bg-red-soft px-3 py-2 text-[14.5px] text-red">
            {state!.message}
          </p>
        ) : null}
        <SubmitButton size="lg" pendingText="Signing in…">
          Sign in
        </SubmitButton>
      </form>

      {demo ? (
        <section aria-labelledby="demo-h" className="mt-8">
          <h2 id="demo-h" className="text-[18px] font-semibold">
            Or try the demo as
          </h2>
          <ul className="mt-2 border-t border-line">
            {demo.accounts.map((a) => (
              <li key={a.email} className="border-b border-line">
                <button
                  type="button"
                  onClick={() => signInAs(a.email)}
                  className="flex min-h-11 w-full cursor-pointer flex-wrap items-baseline justify-between gap-x-4 px-2 py-2.5 text-left hover:bg-surface-3"
                  aria-label={`Sign in as ${a.name}, ${a.role}: ${a.can}`}
                >
                  <span className="font-semibold underline underline-offset-4">{a.role}</span>
                  <span className="text-[15px] text-ink-2">{a.can}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[15px] text-ink-3">
            A simulated factory. The password for all of them is <code className="font-mono text-[14px] text-ink">{demo.password}</code>.
          </p>
        </section>
      ) : null}
    </>
  );
}
