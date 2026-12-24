import Link from "next/link";
import { Gauge } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { EmptyState } from "@/components/ui/empty";
import { Button } from "@/components/ui/button";

export function NoData({ factoryName, title }: { factoryName: string; title: string }) {
  return (
    <>
      <PageHeader title={title} crumbs={[{ label: factoryName }, { label: "Dashboard" }]} />
      <Panel>
        <EmptyState icon={Gauge} title="No production data yet" action={<Button asChild><Link href="/meters">Import meter data</Link></Button>}>
          This factory has no heats or meter readings. Import a meter CSV and log heats on the Heat log, or connect a meter through the ingest API (see Factory settings).
        </EmptyState>
      </Panel>
    </>
  );
}
