import { NextResponse } from "next/server";
import { API_V1 } from "@/server/api/v1";

/** GET /api/v1: public endpoint catalogue (no data). */
export function GET() {
  return NextResponse.json({ name: "FactoryTwin EnergyOS API", version: "v1", auth: "Session cookie from /login (same as the web app). Ingest uses a Bearer meter token.", endpoints: API_V1 });
}
