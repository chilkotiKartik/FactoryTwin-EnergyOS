import { and, eq } from "drizzle-orm";
import type { z } from "zod";
import type { DB } from "@/db/client";
import { plantSettings, type PLANT_SETTING_KINDS } from "@/db/schema";
import type { Actor } from "../context";
import { audit } from "../audit";
import { conflict, validation } from "../errors";
import { newId } from "../ids";

type Kind = (typeof PLANT_SETTING_KINDS)[number];

/** Saved settings of one kind, or the default when none are saved or an old shape no longer fits. */
export async function readPlantSetting<S extends z.ZodType>(db: DB, actor: Actor, kind: Kind, schema: S, fallback: z.infer<S>): Promise<{ value: z.infer<S>; revision: number; updatedAt: number | null }> {
  const row = await db.query.plantSettings.findFirst({ where: and(eq(plantSettings.factoryId, actor.factory.id), eq(plantSettings.kind, kind)) });
  const parsed = row ? schema.safeParse(row.value) : null;
  return parsed?.success ? { value: parsed.data, revision: row!.revision, updatedAt: row!.updatedAt } : { value: fallback, revision: row?.revision ?? 0, updatedAt: null };
}

/** Save with a revision check, so two people editing at once cannot overwrite each other. The caller checks the permission. */
export async function writePlantSetting<S extends z.ZodType>(db: DB, actor: Actor, kind: Kind, schema: S, raw: unknown, expectedRevision: number) {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    throw validation(i ? `${i.message}${i.path.length ? ` (${i.path.join(" ")})` : ""}` : "Check the values.");
  }
  await db.transaction(async (tx) => {
    const row = await tx.query.plantSettings.findFirst({ where: and(eq(plantSettings.factoryId, actor.factory.id), eq(plantSettings.kind, kind)) });
    if ((row?.revision ?? 0) !== expectedRevision) throw conflict("Someone else changed these settings. Reload the page and try again.");
    const value = parsed.data as Record<string, unknown>;
    if (row) await tx.update(plantSettings).set({ value, revision: row.revision + 1, updatedBy: actor.userId, updatedAt: Date.now() }).where(eq(plantSettings.id, row.id));
    else await tx.insert(plantSettings).values({ id: newId("pst"), factoryId: actor.factory.id, kind, value, updatedBy: actor.userId, updatedAt: Date.now() });
    await audit(tx, actor, "plant_settings.update", "plant_settings", kind, { from: row?.value ?? null, to: value });
  });
}
