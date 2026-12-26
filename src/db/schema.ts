import { sql } from "drizzle-orm";
import { index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

/**
 * Schema notes
 * - Timestamps are UTC epoch milliseconds (integer). Local dates are YYYY-MM-DD text
 *   in the factory's time zone, used for day grouping.
 * - Money is stored as integer paise; tariff rates as integer paise per kWh.
 * - Every operational row carries factory_id for tenant scoping; queries always
 *   filter on it after a server-side membership check.
 */

const id = () => text("id").primaryKey();
const createdAt = () =>
  integer("created_at")
    .notNull()
    .default(sql`(unixepoch('subsec') * 1000)`);

export const organizations = sqliteTable("organizations", {
  id: id(),
  name: text("name").notNull(),
  createdAt: createdAt(),
});

export const users = sqliteTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  /** A disabled user cannot sign in and their sessions stop working. */
  disabled: integer("disabled", { mode: "boolean" }).notNull().default(false),
  /** Set when an owner creates the account with a one-time password; cleared on first change. */
  mustChangePassword: integer("must_change_password", { mode: "boolean" }).notNull().default(false),
  passwordChangedAt: integer("password_changed_at"),
  createdAt: createdAt(),
});

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(), // SHA-256 of the cookie token
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    activeFactoryId: text("active_factory_id"),
    expiresAt: integer("expires_at").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const factories = sqliteTable("factories", {
  id: id(),
  orgId: text("org_id")
    .notNull()
    .references(() => organizations.id),
  name: text("name").notNull(),
  code: text("code").notNull().unique(),
  location: text("location").notNull().default(""),
  timeZone: text("time_zone").notNull().default("Asia/Kolkata"),
  isSimulation: integer("is_simulation", { mode: "boolean" }).notNull().default(false),
  activeScenario: text("active_scenario"),
  holdingKw: real("holding_kw").notNull().default(60),
  emissionFactor: real("emission_factor_kg_per_kwh").notNull().default(0.727),
  emissionFactorSource: text("emission_factor_source").notNull().default("CEA CO2 Baseline Database v20.0, FY 2023-24 weighted average (as cited in deck)"),
  turnaroundMinutes: integer("turnaround_minutes").notNull().default(10),
  coldGapMinutes: integer("cold_gap_minutes").notNull().default(60),
  coldExtraMinutes: integer("cold_extra_minutes").notNull().default(5),
  maxHoldMinutes: integer("max_hold_minutes").notNull().default(60),
  minCompleteness: real("min_completeness").notNull().default(0.98),
  gridMinutes: integer("grid_minutes").notNull().default(5),
  /** Outbound alert webhook (HTTPS). Payloads are signed with HMAC-SHA256 using alertWebhookSecret. */
  alertWebhookUrl: text("alert_webhook_url"),
  alertWebhookSecret: text("alert_webhook_secret"),
  createdAt: createdAt(),
});

export const ROLES = ["OWNER", "SUPERVISOR", "OPERATOR", "ANALYST", "MOULDER"] as const;
export type Role = (typeof ROLES)[number];

export const memberships = sqliteTable(
  "memberships",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    factoryId: text("factory_id")
      .notNull()
      .references(() => factories.id, { onDelete: "cascade" }),
    role: text("role", { enum: ROLES }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("memberships_user_factory_uq").on(t.userId, t.factoryId)],
);

export const furnaces = sqliteTable("furnaces", {
  id: id(),
  factoryId: text("factory_id")
    .notNull()
    .references(() => factories.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  capacityKg: real("capacity_kg").notNull(),
  ratedKw: real("rated_kw").notNull(),
  nominalMeltMinutes: integer("nominal_melt_minutes").notNull(),
  availableFromMin: integer("available_from_min").notNull().default(360),
  availableToMin: integer("available_to_min").notNull().default(1320),
  maxHeatsPerDay: integer("max_heats_per_day").notNull().default(14),
  status: text("status", { enum: ["AVAILABLE", "MAINTENANCE"] }).notNull().default("AVAILABLE"),
  createdAt: createdAt(),
});

export const meters = sqliteTable("meters", {
    id: id(),
    factoryId: text("factory_id")
      .notNull()
      .references(() => factories.id, { onDelete: "cascade" }),
    furnaceId: text("furnace_id").references(() => furnaces.id),
    name: text("name").notNull(),
    model: text("model").notNull().default(""),
    intervalSeconds: integer("interval_seconds").notNull().default(60),
    ingestTokenHash: text("ingest_token_hash"),
    ingestTokenIssuedAt: integer("ingest_token_issued_at"),
    ingestTokenLastUsedAt: integer("ingest_token_last_used_at"),
    /** Last cumulative energy register value seen (meters that report a kWh counter). */
    lastCounterKwh: real("last_counter_kwh"),
    lastCounterTs: integer("last_counter_ts"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("meters_ingest_token_uq").on(t.ingestTokenHash)],
);

export const PROVENANCE = ["SIMULATED", "MEASURED", "MANUAL", "IMPORTED_UNVERIFIED"] as const;

export const importBatches = sqliteTable("import_batches", {
  id: id(),
  factoryId: text("factory_id")
    .notNull()
    .references(() => factories.id, { onDelete: "cascade" }),
  meterId: text("meter_id")
    .notNull()
    .references(() => meters.id, { onDelete: "cascade" }),
  filename: text("filename").notNull(),
  provenance: text("provenance", { enum: PROVENANCE }).notNull(),
  rowsTotal: integer("rows_total").notNull(),
  rowsAccepted: integer("rows_accepted").notNull(),
  rowsRejected: integer("rows_rejected").notNull(),
  rowsDuplicate: integer("rows_duplicate").notNull(),
  issues: text("issues", { mode: "json" }).$type<{ row: number; message: string }[]>().notNull().default([]),
  createdBy: text("created_by").references(() => users.id),
  createdAt: createdAt(),
});

export const meterReadings = sqliteTable(
  "meter_readings",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    factoryId: text("factory_id")
      .notNull()
      .references(() => factories.id, { onDelete: "cascade" }),
    meterId: text("meter_id")
      .notNull()
      .references(() => meters.id, { onDelete: "cascade" }),
    ts: integer("ts").notNull(),
    powerKw: real("power_kw").notNull(),
    energyKwh: real("energy_kwh").notNull(),
    quality: text("quality", { enum: ["OK", "SUSPECT", "INVALID"] }).notNull().default("OK"),
    qualityNote: text("quality_note"),
    provenance: text("provenance", { enum: PROVENANCE }).notNull(),
    importBatchId: text("import_batch_id"),
  },
  (t) => [uniqueIndex("readings_meter_ts_uq").on(t.meterId, t.ts), index("readings_factory_ts_idx").on(t.factoryId, t.ts)],
);

export const productionPlans = sqliteTable(
  "production_plans",
  {
    id: id(),
    factoryId: text("factory_id")
      .notNull()
      .references(() => factories.id, { onDelete: "cascade" }),
    furnaceId: text("furnace_id")
      .notNull()
      .references(() => furnaces.id),
    planDate: text("plan_date").notNull(),
    deadlineMin: integer("deadline_min").notNull(),
    currentPracticeStartMin: integer("current_practice_start_min").notNull().default(360),
    downtime: text("downtime", { mode: "json" }).$type<{ fromMin: number; toMin: number; reason: string }[]>().notNull().default([]),
    notes: text("notes").notNull().default(""),
    provenance: text("provenance", { enum: PROVENANCE }).notNull(),
    revision: integer("revision").notNull().default(1),
    updatedAt: integer("updated_at").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("plans_factory_date_uq").on(t.factoryId, t.furnaceId, t.planDate)],
);

export const productionOrders = sqliteTable(
  "production_orders",
  {
    id: id(),
    factoryId: text("factory_id")
      .notNull()
      .references(() => factories.id, { onDelete: "cascade" }),
    planId: text("plan_id")
      .notNull()
      .references(() => productionPlans.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    grade: text("grade").notNull(),
    requiredTonnes: real("required_tonnes").notNull(),
    dueMin: integer("due_min").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("orders_plan_code_uq").on(t.planId, t.code)],
);

/** Planned heats for a plan (inputs to the optimiser). */
export const plannedHeats = sqliteTable(
  "planned_heats",
  {
    id: id(),
    factoryId: text("factory_id")
      .notNull()
      .references(() => factories.id, { onDelete: "cascade" }),
    planId: text("plan_id")
      .notNull()
      .references(() => productionPlans.id, { onDelete: "cascade" }),
    sequence: integer("sequence").notNull(),
    heatNo: text("heat_no").notNull(),
    orderId: text("order_id").references(() => productionOrders.id),
    chargeKg: real("charge_kg").notNull(),
    pouredKg: real("poured_kg").notNull(),
    mouldSet: integer("mould_set"),
  },
  (t) => [uniqueIndex("planned_heats_plan_seq_uq").on(t.planId, t.sequence)],
);

/** Mould-readiness events: planned (for a plan) or recorded (for a day that ran). */
export const mouldEvents = sqliteTable(
  "mould_events",
  {
    id: id(),
    factoryId: text("factory_id")
      .notNull()
      .references(() => factories.id, { onDelete: "cascade" }),
    dayDate: text("day_date").notNull(),
    kind: text("kind", { enum: ["PLANNED", "RECORDED"] }).notNull(),
    mouldSet: integer("mould_set").notNull(),
    readyAt: integer("ready_at").notNull(),
    provenance: text("provenance", { enum: PROVENANCE }).notNull(),
    note: text("note").notNull().default(""),
  },
  (t) => [uniqueIndex("mould_factory_day_kind_set_uq").on(t.factoryId, t.dayDate, t.kind, t.mouldSet)],
);

export const scheduleVersions = sqliteTable(
  "schedule_versions",
  {
    id: id(),
    factoryId: text("factory_id")
      .notNull()
      .references(() => factories.id, { onDelete: "cascade" }),
    planId: text("plan_id")
      .notNull()
      .references(() => productionPlans.id, { onDelete: "cascade" }),
    optimizationRunId: text("optimization_run_id"),
    kind: text("kind", { enum: ["CURRENT_PRACTICE", "RECOMMENDED"] }).notNull(),
    status: text("status", { enum: ["ACTIVE", "PROPOSED", "SUPERSEDED", "REJECTED"] }).notNull(),
    version: integer("version").notNull(),
    totals: text("totals", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("schedule_versions_plan_idx").on(t.planId)],
);

export const scheduleItems = sqliteTable("schedule_items", {
  id: id(),
  scheduleVersionId: text("schedule_version_id")
    .notNull()
    .references(() => scheduleVersions.id, { onDelete: "cascade" }),
  sequence: integer("sequence").notNull(),
  heatNo: text("heat_no").notNull(),
  orderId: text("order_id"),
  mouldSet: integer("mould_set"),
  mouldReadyMin: integer("mould_ready_min"),
  startMin: integer("start_min").notNull(),
  meltEndMin: integer("melt_end_min").notNull(),
  tapMin: integer("tap_min").notNull(),
  holdMin: integer("hold_min").notNull(),
  cold: integer("cold", { mode: "boolean" }).notNull(),
  meltKwh: real("melt_kwh").notNull(),
  holdKwh: real("hold_kwh").notNull(),
  costPaise: real("cost_paise").notNull(),
  chargeKg: real("charge_kg").notNull(),
  pouredKg: real("poured_kg").notNull(),
});

/** Heats that actually ran (as-run log). */
export const heats = sqliteTable(
  "heats",
  {
    id: id(),
    factoryId: text("factory_id")
      .notNull()
      .references(() => factories.id, { onDelete: "cascade" }),
    furnaceId: text("furnace_id")
      .notNull()
      .references(() => furnaces.id),
    dayDate: text("day_date").notNull(),
    heatNo: text("heat_no").notNull(),
    grade: text("grade").notNull().default(""),
    orderCode: text("order_code"),
    chargeKg: real("charge_kg").notNull(),
    pouredKg: real("poured_kg"),
    startAt: integer("start_at").notNull(),
    meltEndAt: integer("melt_end_at"),
    tapAt: integer("tap_at"),
    mouldSet: integer("mould_set"),
    mouldReadyAt: integer("mould_ready_at"),
    coldStart: integer("cold_start", { mode: "boolean" }).notNull().default(false),
    meterKwh: real("meter_kwh"),
    manualKwh: real("manual_kwh"),
    expectedKwh: real("expected_kwh"),
    holdingMinutes: real("holding_minutes"),
    holdingKwh: real("holding_kwh"),
    readingCompleteness: real("reading_completeness"),
    dataQuality: text("data_quality", { enum: ["COMPLETE", "PARTIAL", "NO_METER_DATA", "OPEN", "NOT_ANALYSED"] })
      .notNull()
      .default("NOT_ANALYSED"),
    operatorNotes: text("operator_notes").notNull().default(""),
    provenance: text("provenance", { enum: PROVENANCE }).notNull(),
    executionId: text("execution_id"),
    /** The planned heat this one carried out, when it was run from the live shift. */
    plannedHeatId: text("planned_heat_id").references(() => plannedHeats.id, { onDelete: "set null" }),
    createdBy: text("created_by"),
    updatedBy: text("updated_by"),
    revision: integer("revision").notNull().default(1),
    createdAt: createdAt(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("heats_factory_day_no_uq").on(t.factoryId, t.dayDate, t.heatNo),
    index("heats_factory_start_idx").on(t.factoryId, t.startAt),
    index("heats_planned_heat_idx").on(t.plannedHeatId),
  ],
);

export const tariffVersions = sqliteTable(
  "tariff_versions",
  {
    id: id(),
    factoryId: text("factory_id")
      .notNull()
      .references(() => factories.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    name: text("name").notNull(),
    effectiveFrom: integer("effective_from").notNull(),
    timeZone: text("time_zone").notNull(),
    normalRatePaise: integer("normal_rate_paise").notNull(),
    evidence: text("evidence", { enum: ["ASSUMPTION", "VERIFIED"] }).notNull().default("ASSUMPTION"),
    sourceNote: text("source_note").notNull().default(""),
    createdBy: text("created_by"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("tariff_factory_version_uq").on(t.factoryId, t.version)],
);

export const tariffPeriods = sqliteTable("tariff_periods", {
    id: id(),
    tariffVersionId: text("tariff_version_id")
      .notNull()
      .references(() => tariffVersions.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["PEAK", "SOLAR", "OFFPEAK"] }).notNull(),
    label: text("label").notNull(),
    startMin: integer("start_min").notNull(),
    endMin: integer("end_min").notNull(),
    ratePaise: integer("rate_paise").notNull(),
  },
  (t) => [index("tariff_periods_version_idx").on(t.tariffVersionId)],
);

export const modelFits = sqliteTable("model_fits", {
    id: id(),
    factoryId: text("factory_id")
      .notNull()
      .references(() => factories.id, { onDelete: "cascade" }),
    version: text("version").notNull(),
    kind: text("kind").notNull(),
    coefficients: text("coefficients", { mode: "json" }).$type<Record<string, number>>().notNull(),
    n: integer("n").notNull(),
    r2: real("r2"),
    rmseKwh: real("rmse_kwh"),
    note: text("note").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("model_fits_factory_time_idx").on(t.factoryId, t.createdAt)],
);

export const anomalies = sqliteTable(
  "anomalies",
  {
    id: id(),
    factoryId: text("factory_id")
      .notNull()
      .references(() => factories.id, { onDelete: "cascade" }),
    heatId: text("heat_id")
      .notNull()
      .references(() => heats.id, { onDelete: "cascade" }),
    modelFitId: text("model_fit_id"),
    rule: text("rule").notNull(),
    modelVersion: text("model_version").notNull(),
    expectedKwh: real("expected_kwh").notNull(),
    actualKwh: real("actual_kwh"),
    varianceKwh: real("variance_kwh"),
    variancePct: real("variance_pct"),
    thresholdKwh: real("threshold_kwh").notNull(),
    severity: text("severity", { enum: ["HIGH", "MEDIUM", "LOW"] }),
    evidenceLevel: text("evidence_level", { enum: ["CONFIRMED", "STRONG", "HYPOTHESIS", "INSUFFICIENT"] }).notNull(),
    explanation: text("explanation").notNull(),
    findings: text("findings", { mode: "json" }).$type<unknown[]>().notNull(),
    investigation: text("investigation", { mode: "json" }).$type<string[]>().notNull(),
    status: text("status", { enum: ["OPEN", "ACKNOWLEDGED", "RESOLVED"] }).notNull().default("OPEN"),
    provenance: text("provenance", { enum: PROVENANCE }).notNull(),
    detectedAt: integer("detected_at").notNull(),
  },
  (t) => [uniqueIndex("anomalies_heat_rule_uq").on(t.heatId, t.rule), index("anomalies_factory_idx").on(t.factoryId)],
);

export const optimizationRuns = sqliteTable(
  "optimization_runs",
  {
    id: id(),
    factoryId: text("factory_id")
      .notNull()
      .references(() => factories.id, { onDelete: "cascade" }),
    planId: text("plan_id")
      .notNull()
      .references(() => productionPlans.id, { onDelete: "cascade" }),
    status: text("status", { enum: ["OPTIMAL", "INFEASIBLE", "PAUSED_DATA_QUALITY", "ERROR"] }).notNull(),
    solver: text("solver").notNull(),
    solverVersion: text("solver_version").notNull(),
    modelVersion: text("model_version").notNull(),
    modelFitId: text("model_fit_id"),
    tariffVersionId: text("tariff_version_id"),
    inputHash: text("input_hash").notNull(),
    inputSnapshot: text("input_snapshot", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
    result: text("result", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
    runtimeMs: real("runtime_ms").notNull(),
    createdBy: text("created_by"),
    createdAt: createdAt(),
  },
  (t) => [index("runs_plan_idx").on(t.planId)],
);

export const recommendations = sqliteTable(
  "recommendations",
  {
    id: id(),
    factoryId: text("factory_id")
      .notNull()
      .references(() => factories.id, { onDelete: "cascade" }),
    planId: text("plan_id")
      .notNull()
      .references(() => productionPlans.id, { onDelete: "cascade" }),
    optimizationRunId: text("optimization_run_id")
      .notNull()
      .references(() => optimizationRuns.id, { onDelete: "cascade" }),
    proposedScheduleId: text("proposed_schedule_id")
      .notNull()
      .references(() => scheduleVersions.id),
    currentScheduleId: text("current_schedule_id")
      .notNull()
      .references(() => scheduleVersions.id),
    version: integer("version").notNull(),
    status: text("status", { enum: ["PENDING", "APPROVED", "REJECTED", "STALE", "SUPERSEDED"] }).notNull(),
    inputHash: text("input_hash").notNull(),
    inputTimestamp: integer("input_timestamp").notNull(),
    predicted: text("predicted", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
    summary: text("summary").notNull(),
    createdBy: text("created_by"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("recs_plan_version_uq").on(t.planId, t.version), index("recs_factory_status_idx").on(t.factoryId, t.status)],
);

export const approvals = sqliteTable(
  "approvals",
  {
    id: id(),
    factoryId: text("factory_id")
      .notNull()
      .references(() => factories.id, { onDelete: "cascade" }),
    recommendationId: text("recommendation_id")
      .notNull()
      .references(() => recommendations.id, { onDelete: "cascade" }),
    decision: text("decision", { enum: ["APPROVED", "REJECTED"] }).notNull(),
    reason: text("reason").notNull().default(""),
    actorId: text("actor_id").notNull(),
    actorRole: text("actor_role").notNull(),
    recommendationVersion: integer("recommendation_version").notNull(),
    inputHash: text("input_hash").notNull(),
    decidedAt: integer("decided_at").notNull(),
  },
  // One decision per recommendation: the database rejects a second one.
  (t) => [uniqueIndex("approvals_recommendation_uq").on(t.recommendationId)],
);

export const executionRecords = sqliteTable("execution_records", {
    id: id(),
    factoryId: text("factory_id")
      .notNull()
      .references(() => factories.id, { onDelete: "cascade" }),
    planId: text("plan_id")
      .notNull()
      .references(() => productionPlans.id, { onDelete: "cascade" }),
    scheduleVersionId: text("schedule_version_id")
      .notNull()
      .references(() => scheduleVersions.id),
    recommendationId: text("recommendation_id"),
    dayDate: text("day_date").notNull(),
    kind: text("kind", { enum: ["SIMULATED_OUTCOME", "MEASURED_OUTCOME"] }).notNull(),
    provenance: text("provenance", { enum: PROVENANCE }).notNull(),
    summary: text("summary", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
    createdBy: text("created_by"),
    createdAt: createdAt(),
  },
  (t) => [index("executions_factory_day_idx").on(t.factoryId, t.dayDate)],
);

export const verificationReports = sqliteTable("verification_reports", {
  id: id(),
  factoryId: text("factory_id")
    .notNull()
    .references(() => factories.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  baselineDay: text("baseline_day").notNull(),
  comparisonDay: text("comparison_day").notNull(),
  executionId: text("execution_id"),
  evidenceLabel: text("evidence_label").notNull(),
  metrics: text("metrics", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
  assumptions: text("assumptions", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
  createdBy: text("created_by"),
  createdAt: createdAt(),
});

export const auditEvents = sqliteTable(
  "audit_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    factoryId: text("factory_id"),
    actorId: text("actor_id"),
    actorName: text("actor_name"),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    details: text("details", { mode: "json" }).$type<Record<string, unknown>>().notNull().default({}),
    createdAt: integer("created_at").notNull(),
    /** Hash chain (per factory): hash = SHA-256(prevHash + canonical event). Set by the sealer. */
    prevHash: text("prev_hash"),
    hash: text("hash"),
  },
  (t) => [index("audit_factory_time_idx").on(t.factoryId, t.createdAt)],
);

export const simulationScenarios = sqliteTable("simulation_scenarios", {
  key: text("key").primaryKey(),
  name: text("name").notNull(),
  summary: text("summary").notNull(),
  purpose: text("purpose").notNull(),
  seed: integer("seed").notNull(),
  config: text("config", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
});

/** A stated baseline for one factory: the reference period savings are measured against. */
export const energyBaselines = sqliteTable("energy_baselines", {
  id: id(),
  factoryId: text("factory_id")
    .notNull()
    .references(() => factories.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  method: text("method").notNull(),
  periodStartDay: text("period_start_day").notNull(),
  periodEndDay: text("period_end_day").notNull(),
  energyKwh: real("energy_kwh").notNull(),
  tonnesPoured: real("tonnes_poured").notNull(),
  costPaise: real("cost_paise").notNull(),
  holdingMinutes: real("holding_minutes").notNull(),
  completeness: real("completeness"),
  evidenceLabel: text("evidence_label").notNull(),
  createdBy: text("created_by"),
  createdAt: createdAt(),
});

export const ALERT_KINDS = ["ANOMALY_HIGH", "APPROVAL_PENDING", "ADVICE_PAUSED", "METER_OFFLINE", "SEC_DRIFT", "MOULD_LATE", "TEST"] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

/** Alerts raised by the system. `dedupeKey` makes raising the same alert twice a no-op. */
export const alerts = sqliteTable(
  "alerts",
  {
    id: id(),
    factoryId: text("factory_id")
      .notNull()
      .references(() => factories.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ALERT_KINDS }).notNull(),
    dedupeKey: text("dedupe_key").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    href: text("href"),
    deliveredAt: integer("delivered_at"),
    deliveryError: text("delivery_error"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("alerts_factory_key_uq").on(t.factoryId, t.dedupeKey), index("alerts_factory_time_idx").on(t.factoryId, t.createdAt)],
);

// --- Plant modules: bill, charge, lining, delays, handover, savings proof ------

/** One settings document per factory and kind. The shape is checked by the service that owns the kind. */
export const PLANT_SETTING_KINDS = ["BILL", "CHARGE", "CARBON"] as const;
export const plantSettings = sqliteTable(
  "plant_settings",
  {
    id: id(),
    factoryId: text("factory_id")
      .notNull()
      .references(() => factories.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: PLANT_SETTING_KINDS }).notNull(),
    value: text("value", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
    revision: integer("revision").notNull().default(1),
    updatedBy: text("updated_by"),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [uniqueIndex("plant_settings_factory_kind_uq").on(t.factoryId, t.kind)],
);

/** Figures copied from the electricity bill the plant actually received. */
export const utilityBills = sqliteTable(
  "utility_bills",
  {
    id: id(),
    factoryId: text("factory_id")
      .notNull()
      .references(() => factories.id, { onDelete: "cascade" }),
    month: text("month").notNull(),
    totalPaise: integer("total_paise").notNull(),
    kwh: real("kwh"),
    maxDemandKva: real("max_demand_kva"),
    note: text("note").notNull().default(""),
    provenance: text("provenance", { enum: PROVENANCE }).notNull(),
    createdBy: text("created_by"),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [uniqueIndex("utility_bills_factory_month_uq").on(t.factoryId, t.month)],
);

export const chargeMixes = sqliteTable(
  "charge_mixes",
  {
    id: id(),
    factoryId: text("factory_id")
      .notNull()
      .references(() => factories.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    gradeId: text("grade_id").notNull(),
    lines: text("lines", { mode: "json" }).$type<{ materialId: string; kg: number }[]>().notNull(),
    /** Result and the settings used, frozen when saved so later price or scrap changes do not rewrite it. */
    result: text("result", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
    settings: text("settings", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
    createdBy: text("created_by"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("charge_mixes_factory_name_uq").on(t.factoryId, t.name)],
);

export const linings = sqliteTable(
  "linings",
  {
    id: id(),
    factoryId: text("factory_id")
      .notNull()
      .references(() => factories.id, { onDelete: "cascade" }),
    furnaceId: text("furnace_id")
      .notNull()
      .references(() => furnaces.id),
    name: text("name").notNull(),
    material: text("material").notNull().default(""),
    installedOn: text("installed_on").notNull(),
    installedMm: real("installed_mm").notNull(),
    limitMm: real("limit_mm"),
    limitSource: text("limit_source").notNull().default(""),
    plannedHeats: integer("planned_heats").notNull(),
    /** Heats melted on this lining before the heat log begins. */
    heatsBefore: integer("heats_before").notNull().default(0),
    retiredOn: text("retired_on"),
    retireReason: text("retire_reason"),
    provenance: text("provenance", { enum: PROVENANCE }).notNull(),
    createdBy: text("created_by"),
    createdAt: createdAt(),
  },
  (t) => [index("linings_factory_idx").on(t.factoryId, t.installedOn)],
);

export const liningMeasurements = sqliteTable(
  "lining_measurements",
  {
    id: id(),
    factoryId: text("factory_id")
      .notNull()
      .references(() => factories.id, { onDelete: "cascade" }),
    liningId: text("lining_id")
      .notNull()
      .references(() => linings.id, { onDelete: "cascade" }),
    day: text("day").notNull(),
    heats: integer("heats").notNull(),
    minMm: real("min_mm").notNull(),
    position: text("position").notNull(),
    note: text("note").notNull().default(""),
    provenance: text("provenance", { enum: PROVENANCE }).notNull(),
    createdBy: text("created_by"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("lining_measurements_lining_day_uq").on(t.liningId, t.day)],
);

export const delays = sqliteTable(
  "delays",
  {
    id: id(),
    factoryId: text("factory_id")
      .notNull()
      .references(() => factories.id, { onDelete: "cascade" }),
    heatId: text("heat_id").references(() => heats.id, { onDelete: "cascade" }),
    dayDate: text("day_date").notNull(),
    shift: text("shift", { enum: ["A", "B", "C"] }).notNull(),
    code: text("code").notNull(),
    phase: text("phase", { enum: ["BEFORE_CHARGE", "MELTING", "LIQUID_WAITING", "AFTER_TAP"] }).notNull(),
    startAt: integer("start_at").notNull(),
    minutes: integer("minutes").notNull(),
    kwh: real("kwh").notNull(),
    costPaise: integer("cost_paise").notNull(),
    note: text("note").notNull().default(""),
    provenance: text("provenance", { enum: PROVENANCE }).notNull(),
    createdBy: text("created_by"),
    createdAt: createdAt(),
  },
  // The same wait on the same heat is recorded once.
  (t) => [uniqueIndex("delays_factory_start_phase_uq").on(t.factoryId, t.startAt, t.phase), index("delays_factory_day_idx").on(t.factoryId, t.dayDate)],
);

export const shiftHandovers = sqliteTable(
  "shift_handovers",
  {
    id: id(),
    factoryId: text("factory_id")
      .notNull()
      .references(() => factories.id, { onDelete: "cascade" }),
    dayDate: text("day_date").notNull(),
    shift: text("shift", { enum: ["A", "B", "C"] }).notNull(),
    items: text("items", { mode: "json" }).$type<Record<string, { state: "OK" | "ATTENTION"; note: string }>>().notNull(),
    message: text("message").notNull().default(""),
    /** Figures from the app at the moment of signing. */
    snapshot: text("snapshot", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
    outgoingId: text("outgoing_id").notNull(),
    outgoingName: text("outgoing_name").notNull(),
    signedAt: integer("signed_at").notNull(),
    incomingId: text("incoming_id"),
    incomingName: text("incoming_name"),
    acceptedAt: integer("accepted_at"),
    question: text("question").notNull().default(""),
  },
  (t) => [uniqueIndex("shift_handovers_factory_day_shift_uq").on(t.factoryId, t.dayDate, t.shift)],
);

export const savingsStudies = sqliteTable(
  "savings_studies",
  {
    id: id(),
    factoryId: text("factory_id")
      .notNull()
      .references(() => factories.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    measure: text("measure").notNull(),
    baselineFrom: text("baseline_from").notNull(),
    baselineTo: text("baseline_to").notNull(),
    reportingFrom: text("reporting_from").notNull(),
    reportingTo: text("reporting_to").notNull(),
    drivers: text("drivers", { mode: "json" }).$type<string[]>().notNull(),
    /** Set when a second person signs the result. The result is frozen from then on. */
    issuedResult: text("issued_result", { mode: "json" }).$type<Record<string, unknown>>(),
    issuedBy: text("issued_by"),
    issuedByName: text("issued_by_name"),
    issuedAt: integer("issued_at"),
    createdBy: text("created_by").notNull(),
    createdByName: text("created_by_name").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("savings_studies_factory_idx").on(t.factoryId)],
);

export const studyAdjustments = sqliteTable("study_adjustments", {
    id: id(),
    factoryId: text("factory_id")
      .notNull()
      .references(() => factories.id, { onDelete: "cascade" }),
    studyId: text("study_id")
      .notNull()
      .references(() => savingsStudies.id, { onDelete: "cascade" }),
    day: text("day").notNull(),
    kwh: real("kwh").notNull(),
    reason: text("reason").notNull(),
    createdByName: text("created_by_name").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("study_adjustments_study_idx").on(t.studyId)],
);

// --- Live shift: what people tapped while the day ran --------------------------

export const LIVE_KINDS = ["START", "POUR", "READY", "LATE", "MOVE", "KEEP", "SKIP", "UNDO"] as const;
export const LIVE_SOURCES = ["TAP", "LATER", "METER"] as const;
export const LIVE_SCREENS = ["FURNACE", "MOULDING", "SUPERVISOR"] as const;

/** One row per tap, added and never edited. `id` is made on the phone, so sending twice stores once. */
export const liveEvents = sqliteTable(
  "live_events",
  {
    seq: integer("seq").primaryKey({ autoIncrement: true }),
    id: text("id").notNull(),
    factoryId: text("factory_id")
      .notNull()
      .references(() => factories.id, { onDelete: "cascade" }),
    planId: text("plan_id")
      .notNull()
      .references(() => productionPlans.id, { onDelete: "cascade" }),
    plannedHeatId: text("planned_heat_id")
      .notNull()
      .references(() => plannedHeats.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: LIVE_KINDS }).notNull(),
    /** When it happened, and when the server heard. They differ after a lost signal. */
    at: integer("at").notNull(),
    receivedAt: integer("received_at").notNull(),
    /** LATE: ready time. MOVE: new start. UTC ms. */
    value: integer("value"),
    undoes: text("undoes"),
    source: text("source", { enum: LIVE_SOURCES }).notNull(),
    userId: text("user_id").notNull(),
    userName: text("user_name").notNull(),
  },
  (t) => [uniqueIndex("live_events_id_uq").on(t.id), index("live_events_plan_idx").on(t.planId, t.seq)],
);

/** When each screen last asked for news, so the others can say that a phone has no signal. */
export const liveScreens = sqliteTable(
  "live_screens",
  {
    planId: text("plan_id")
      .notNull()
      .references(() => productionPlans.id, { onDelete: "cascade" }),
    screen: text("screen", { enum: LIVE_SCREENS }).notNull(),
    lastSeenAt: integer("last_seen_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.planId, t.screen] })],
);

export const liveClosures = sqliteTable("live_closures", {
  planId: text("plan_id")
    .primaryKey()
    .references(() => productionPlans.id, { onDelete: "cascade" }),
  factoryId: text("factory_id")
    .notNull()
    .references(() => factories.id, { onDelete: "cascade" }),
  closedAt: integer("closed_at").notNull(),
  closedBy: text("closed_by").notNull(),
  closedByName: text("closed_by_name").notNull(),
});
