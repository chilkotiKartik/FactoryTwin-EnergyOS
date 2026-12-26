import { redirect } from "next/navigation";
import { PortalFrame } from "@/components/shell/portal-frame";
import { requireActor } from "@/server/auth/session-next";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireActor();
  if (actor.mustChangePassword) redirect("/account?first=1");
  return <PortalFrame actor={actor}>{children}</PortalFrame>;
}
