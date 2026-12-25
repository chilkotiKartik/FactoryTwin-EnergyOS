"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import * as Popover from "@radix-ui/react-popover";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { Bell, ChevronDown, LogOut, UserCog } from "lucide-react";
import { toast } from "sonner";
import { logoutAction, setDayAction, switchFactoryAction } from "@/app/actions";
import { PaletteButton } from "./command-palette";
import { cn } from "@/lib/cn";
import { dayLabel, localTime } from "@/lib/format";
import { Tip } from "@/components/ui/tip";

type Role = "OWNER" | "SUPERVISOR" | "OPERATOR" | "ANALYST";
const ROLE_LABEL: Record<Role, string> = { OWNER: "Owner", SUPERVISOR: "Supervisor", OPERATOR: "Operator", ANALYST: "Analyst" };

export interface TopbarProps {
  actor: { name: string; email: string; role: Role };
  factories: { factoryId: string; factoryName: string; role: Role; isSimulation: boolean }[];
  activeFactoryId: string;
  mode: { mode: "SIMULATION" | "LIVE" | "OFFLINE"; lastReadingAt: number | null; detail: string };
  day: string | null;
  days: string[];
  timeZone: string;
  notifications: { id: string; kind: "approval" | "anomaly"; title: string; body: string; href: string }[];
}

const MODE_TEXT = { SIMULATION: "Simulation", LIVE: "Live meter", OFFLINE: "Meter offline" } as const;

function ModeLabel({ mode, timeZone }: { mode: TopbarProps["mode"]; timeZone: string }) {
  return (
    <Tip
      content={
        <span>
          {mode.detail}
          {mode.lastReadingAt ? <span className="mt-1 block text-ink-3">Last reading {localTime(mode.lastReadingAt, timeZone, true)}</span> : null}
        </span>
      }
    >
      <span
        tabIndex={0}
        // The note at the top of the page already says "simulated", so phones only show the other two.
        className={cn("cursor-default items-center px-1 text-[15px]", mode.mode === "SIMULATION" ? "hidden text-ink-3 md:inline-flex" : mode.mode === "LIVE" ? "inline-flex font-medium text-teal" : "inline-flex font-medium text-red")}
        data-testid="data-mode"
      >
        {MODE_TEXT[mode.mode]}
      </span>
    </Tip>
  );
}

const pick = "h-11 cursor-pointer truncate rounded-control border border-transparent bg-transparent px-2 text-[16px] hover:border-line-strong hover:bg-surface disabled:cursor-default disabled:border-transparent disabled:bg-transparent disabled:opacity-100 lg:h-10";

export function Topbar({ actor, factories, activeFactoryId, mode, day, days, timeZone, notifications }: TopbarProps) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const active = factories.find((f) => f.factoryId === activeFactoryId);

  return (
    <header className="no-print">
      <div className="flex flex-wrap items-center gap-x-1 gap-y-1">
        <label className="sr-only" htmlFor="factory-select">
          Factory
        </label>
        <div className="min-w-0 max-sm:basis-full">
          <select
            id="factory-select"
            value={activeFactoryId}
            disabled={pending || factories.length < 2}
            onChange={(e) =>
              start(async () => {
                const r = await switchFactoryAction(e.target.value);
                if (!r.ok) toast.error(r.message);
                else router.refresh();
              })
            }
            className={cn(pick, "-ml-2 max-w-full font-semibold sm:max-w-xs")}
          >
            {factories.map((f) => (
              <option key={f.factoryId} value={f.factoryId}>
                {f.factoryName}
              </option>
            ))}
          </select>
        </div>

        <label className="sr-only" htmlFor="day-select">
          Production day
        </label>
        <div>
          <select
            id="day-select"
            value={day ?? ""}
            disabled={pending || days.length === 0}
            onChange={(e) =>
              start(async () => {
                const r = await setDayAction(e.target.value);
                if (!r.ok) toast.error(r.message);
                else router.refresh();
              })
            }
            className={cn(pick, "num max-sm:-ml-2")}
          >
            {days.length === 0 ? <option value="">No production days</option> : null}
            {days.map((d) => (
              <option key={d} value={d}>
                {dayLabel(d)}
              </option>
            ))}
          </select>
        </div>

        <div className="ml-auto flex items-center gap-1">
          <PaletteButton />
          <ModeLabel mode={mode} timeZone={timeZone} />

          <Popover.Root>
            <Popover.Trigger asChild>
              <button type="button" className="relative grid size-11 cursor-pointer place-items-center rounded-control text-ink-2 hover:bg-hover hover:text-ink lg:size-10" aria-label={`Notifications (${notifications.length})`}>
                <Bell className="size-5" aria-hidden />
                {notifications.length ? (
                  <span className="num absolute right-0.5 top-0.5 grid min-w-4 place-items-center rounded-full bg-amber px-1 text-[13px] font-semibold leading-[18px] text-white">{notifications.length}</span>
                ) : null}
              </button>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content align="end" sideOffset={8} className="z-50 w-[min(92vw,380px)] overflow-hidden rounded-md border border-line-strong bg-surface-solid data-[state=open]:animate-[fadeIn_160ms_ease-out]">
                <p className="border-b border-line px-4 py-2.5 text-[13.5px] font-semibold text-ink-3">Needs attention</p>
                {notifications.length === 0 ? (
                  <p className="px-4 py-6 text-center text-[14.5px] text-ink-3">Nothing pending. No open high-variance heats.</p>
                ) : (
                  <ul className="max-h-96 overflow-y-auto">
                    {notifications.map((n) => (
                      <li key={n.id} className="border-b border-line last:border-0">
                        <Popover.Close asChild>
                          <Link href={n.href} className="block px-4 py-3 hover:bg-surface-3">
                            <span className="min-w-0">
                              <span className="block text-[14.5px] font-medium text-ink">{n.title}</span>
                              <span className="line-clamp-2 text-[13.5px] text-ink-3">{n.body}</span>
                            </span>
                          </Link>
                        </Popover.Close>
                      </li>
                    ))}
                  </ul>
                )}
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>

          <Menu.Root>
            <Menu.Trigger asChild>
              <button type="button" className="flex h-11 cursor-pointer items-center gap-1.5 rounded-control px-2 text-left hover:bg-hover lg:h-10" aria-label="Account menu">
                <span className="max-w-20 truncate sm:hidden">{actor.name.split(" ")[0]}</span>
                <span className="hidden max-w-44 truncate sm:inline">{actor.name}</span>
                <span className="hidden text-ink-3 sm:inline" data-testid="current-role">
                  {ROLE_LABEL[actor.role]}
                </span>
                <ChevronDown className="size-4 text-ink-3" aria-hidden />
              </button>
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Content align="end" sideOffset={8} className="z-50 min-w-56 rounded-md border border-line-strong bg-surface-solid p-1 data-[state=open]:animate-[fadeIn_160ms_ease-out]">
                <div className="px-3 py-2">
                  <p className="text-[14.5px] font-medium">{actor.name}</p>
                  <p className="text-[13.5px] text-ink-3">{actor.email}</p>
                  <p className="mt-1 text-[13.5px] text-ink-2">
                    {ROLE_LABEL[actor.role]} · {active?.factoryName}
                  </p>
                </div>
                <Menu.Separator className="my-1 h-px bg-line" />
                <Menu.Item asChild>
                  <Link href="/account" className="flex w-full items-center gap-2 rounded px-3 py-2 text-[14.5px] text-ink outline-none data-[highlighted]:bg-surface-3">
                    <UserCog className="size-4" /> Account and password
                  </Link>
                </Menu.Item>
                {/* Not a <form> inside the menu: the menu unmounts on select, which cancelled the submit. */}
                <Menu.Item
                  onSelect={() => start(() => logoutAction())}
                  className="flex w-full cursor-pointer items-center gap-2 rounded px-3 py-2 text-[14.5px] text-ink outline-none data-[highlighted]:bg-surface-3"
                >
                  <LogOut className="size-4" /> Sign out
                </Menu.Item>
              </Menu.Content>
            </Menu.Portal>
          </Menu.Root>
        </div>
      </div>
    </header>
  );
}
