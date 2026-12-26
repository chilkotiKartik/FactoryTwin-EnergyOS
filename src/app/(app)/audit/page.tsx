import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { requireActor } from "@/server/auth/session-next";
import { can } from "@/server/permissions";
import { listAudit } from "@/server/services/audit-log";
import { PageHeader } from "@/components/ui/page-header";
import { Panel, PanelBody } from "@/components/ui/panel";
import { auditSentence } from "@/lib/audit-words";
import { Input } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { localTime } from "@/lib/format";
import { VerifyChain } from "@/components/audit/verify-chain";

export const metadata: Metadata = { title: "Audit log" };

export default async function AuditPage(props: PageProps<"/audit">) {
  const sp = await props.searchParams;
  const actor = await requireActor();
  if (!can(actor.role, "audit.view")) {
    return (
      <>
        <PageHeader title="Audit log" crumbs={[{ label: actor.factory.name }, { label: "Audit log" }]} />
        <Panel>
          <PanelBody className="text-[15px] text-ink-2">Your role cannot view the audit log.</PanelBody>
        </Panel>
      </>
    );
  }
  const page = Math.max(1, Number(typeof sp.page === "string" ? sp.page : 1) || 1);
  const action = typeof sp.action === "string" ? sp.action : "";
  const entity = typeof sp.entity === "string" ? sp.entity : "";
  const res = await listAudit(getDb(), actor, { page, pageSize: 50, action: action || undefined, entityId: entity || undefined });
  const pages = Math.max(1, Math.ceil(res.total / res.pageSize));
  const tz = actor.factory.timeZone;
  const link = (p: number) => `/audit?${new URLSearchParams({ ...(action ? { action } : {}), ...(entity ? { entity } : {}), page: String(p) })}`;
  return (
    <>
      <PageHeader
        title="Audit log"
        crumbs={[{ label: actor.factory.name }, { label: "Audit log" }]}
        description="Who did what, and when. Nothing here can be changed or deleted without it showing."
        actions={<VerifyChain />}
      />
      <form method="get" className="mb-3 flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-[13.5px] text-ink-3">
          Action starts with
          <Input name="action" defaultValue={action} placeholder="e.g. recommendation" className="w-56" />
        </label>
        <label className="flex flex-col gap-1 text-[13.5px] text-ink-3">
          Entity id
          <Input name="entity" defaultValue={entity} className="w-56" />
        </label>
        <Button type="submit" variant="secondary">
          Filter
        </Button>
        {action || entity ? (
          <Link href="/audit" className="px-2 py-2 text-[14.5px] text-blue hover:underline">
            Clear
          </Link>
        ) : null}
      </form>
      <Panel>
        <ol>
          {res.rows.map((e) => (
            <li key={e.id} className="grid gap-x-6 border-b border-line py-2 sm:grid-cols-[190px_minmax(0,1fr)]">
              <span className="pt-1.5 text-ink-2">{localTime(e.createdAt, tz, true)}</span>
              <details className="min-w-0">
                <summary className="flex min-h-9 cursor-pointer flex-wrap items-baseline justify-between gap-x-4 pt-1.5">
                  <span className="font-semibold">{auditSentence(e.actorName, e.action)}</span>
                  <span className="text-[15px] underline underline-offset-4">Show record</span>
                </summary>
                <dl className="mb-2 mt-2 grid gap-x-4 gap-y-1 text-[15px] sm:grid-cols-[90px_minmax(0,1fr)]">
                  <dt className="text-ink-2">Action</dt>
                  <dd>{e.action}</dd>
                  <dt className="text-ink-2">About</dt>
                  <dd className="break-words">
                    {e.entity}{" "}
                    {e.entityId ? (
                      <Link href={`/audit?entity=${encodeURIComponent(e.entityId)}`} className="break-all underline underline-offset-4">
                        {e.entityId}
                      </Link>
                    ) : null}
                  </dd>
                  <dt className="text-ink-2">Details</dt>
                  <dd className="break-words font-mono text-[14px]">{JSON.stringify(e.details).slice(0, 400)}</dd>
                </dl>
              </details>
            </li>
          ))}
          {res.rows.length === 0 ? <li className="py-4 text-ink-2">No events match.</li> : null}
        </ol>
        <div className="flex items-center justify-between border-t border-line px-4 py-2 text-[14.5px]">
          <span className="text-ink-3">
            {res.total} events · page {page} of {pages}
          </span>
          <div className="flex gap-3">
            {page > 1 ? (
              <Link href={link(page - 1)} className="text-blue hover:underline">
                ← Newer
              </Link>
            ) : null}
            {page < pages ? (
              <Link href={link(page + 1)} className="text-blue hover:underline">
                Older →
              </Link>
            ) : null}
          </div>
        </div>
      </Panel>
    </>
  );
}
