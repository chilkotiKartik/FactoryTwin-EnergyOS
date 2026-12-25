import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentActor } from "@/server/auth/session-next";
import { isEphemeralDemoDb } from "@/db/client";
import { registrationEnabled } from "@/server/services/registration";
import { AuthLayout } from "@/components/public/auth-layout";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Create account" };

export default async function RegisterPage() {
  if (await currentActor()) redirect("/dashboard");
  const enabled = registrationEnabled();
  return (
    <AuthLayout>
      <h1 className="wide text-[30px] font-semibold leading-tight">Create your sandbox</h1>
      <p className="mt-1 text-ink-2">You get a private factory with 31 days of simulated furnace data to work with.</p>
      {enabled ? (
        <>
          <p className="mt-2 text-[15px] text-ink-3">
            Only you can see it, and every screen says the data is simulated.
            {isEphemeralDemoDb() ? " This public demo resets its database from time to time, so your sandbox is temporary." : ""}
          </p>
          <RegisterForm />
        </>
      ) : (
        <p role="status" className="mt-6 rounded-md bg-surface-3 p-4 text-[15px] text-ink-2">
          Self-service sign-up is turned off on this deployment. Ask a factory owner to add you from the Team panel.
        </p>
      )}
      <p className="mt-4 text-[14.5px] text-ink-2">
        Already have an account?{" "}
        <Link href="/login" className="text-ink underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
