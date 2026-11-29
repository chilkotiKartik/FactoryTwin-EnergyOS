import { v1 } from "@/server/api/v1";
import { can, PERMISSIONS } from "@/server/permissions";

export function GET(req: Request) {
  return v1(async (a) => ({
    user: { name: a.name, email: a.email, role: a.role },
    factory: { id: a.factory.id, name: a.factory.name, timeZone: a.factory.timeZone, simulation: a.factory.isSimulation },
    factories: a.memberships.map((m) => ({ id: m.factoryId, name: m.factoryName, role: m.role })),
    permissions: PERMISSIONS.filter((p) => can(a.role, p)),
  }), req);
}
