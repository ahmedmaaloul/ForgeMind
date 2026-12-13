"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import {
  Box,
  Waves,
  ChartSpline,
  Calculator,
  ChartNoAxesColumnIncreasing,
  FileText,
  LayoutGrid,
  Moon,
  Network,
  Sun,
} from "lucide-react";
import { api, type Asset } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Brand } from "./brand";
import { Dot, assetTone } from "./common";

const links = [
  ["/fleet", "Overview", LayoutGrid],
  ["/twin", "Digital Twin", Box],
  ["/hydraulics", "Hydraulic lab", Waves],
  ["/prognostics", "Prognostics", ChartSpline],
  ["/planning", "Planning", Calculator],
  ["/investigations", "Investigations", Network],
  ["/reports", "Reports", FileText],
  ["/benchmarks", "Benchmarks", ChartNoAxesColumnIncreasing],
] as const;

const hover = "hover:bg-black/[0.04] dark:hover:bg-white/[0.06]";

function FleetList({ fleet }: { fleet: Asset[] }) {
  const path = usePathname(),
    params = useSearchParams();
  return (
    <ul className="grid gap-0.5">
      {fleet.map((a) => {
        const active = path === "/twin" && params.get("asset") === a.id;
        const count = a.abnormal.length;
        return (
          <li key={a.id}>
            <Link
              href={`/twin?asset=${a.id}`}
              aria-label={`${a.name} ${a.id}: ${count ? `${count} channel${count > 1 ? "s" : ""} over limit` : a.incomplete ? "signal gap" : "normal"}`}
              className={cn(
                "flex h-9 items-center gap-3 rounded-lg px-2.5 text-[14px] transition-colors",
                active ? "bg-sidebar-accent font-medium" : hover,
              )}
            >
              <Dot tone={assetTone(a)} />
              <span className="min-w-0 flex-1 truncate">{a.name}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function ThemeToggle({
  dark,
  onToggle,
}: {
  dark: boolean;
  onToggle: () => void;
}) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      className="rounded-full"
      aria-label="Toggle color theme"
      onClick={onToggle}
    >
      {dark ? <Sun /> : <Moon />}
    </Button>
  );
}

function Sidebar({
  fleet,
  health,
  unavailable,
  dark,
  onToggle,
}: {
  fleet: Asset[];
  health: { mock: boolean } | null;
  unavailable: boolean;
  dark: boolean;
  onToggle: () => void;
}) {
  const path = usePathname();
  return (
    // Fixed to both viewport edges, so it never stops short of the window bottom.
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-[232px] flex-col overflow-y-auto border-r border-sidebar-border bg-sidebar px-3 text-sidebar-foreground md:flex">
      <Brand className="mt-6 mb-8 px-2.5" />
      <nav aria-label="Primary">
        <ul className="grid gap-0.5">
          {links.map(([url, title, Icon]) => {
            const active = path === url;
            return (
              <li key={url}>
                <Link
                  href={url}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-9 items-center gap-3 rounded-lg px-2.5 text-[14px] transition-colors",
                    active ? "bg-sidebar-accent font-medium" : hover,
                  )}
                >
                  <Icon
                    className={cn(
                      "size-[17px]",
                      active ? "text-primary" : "text-sidebar-muted",
                    )}
                    strokeWidth={active ? 2 : 1.75}
                  />
                  {title}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <p className="mt-6 mb-2 border-t border-sidebar-border px-2.5 pt-5 text-[13px] font-medium text-sidebar-muted">
        Equipment
      </p>
      <Suspense>
        <FleetList fleet={fleet} />
      </Suspense>
      <div className="mt-auto flex items-center justify-between gap-2 border-t border-sidebar-border py-5 pl-2.5">
        <p className="flex items-center gap-2 text-[12px] leading-tight text-sidebar-muted">
          <Dot
            tone={health ? "ok" : unavailable ? "warn" : "neutral"}
            className="size-1.5"
          />
          <span>
            {health
              ? health.mock
                ? "Offline engine"
                : "Live model"
              : unavailable
                ? "API unavailable"
                : "Connecting…"}
            <span className="block">Local workspace</span>
          </span>
        </p>
        <ThemeToggle dark={dark} onToggle={onToggle} />
      </div>
    </aside>
  );
}

/** iOS-style tab bar: translucent material, accent tint for the current tab. */
function TabBar() {
  const path = usePathname();
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-material pb-[env(safe-area-inset-bottom)] backdrop-blur-xl backdrop-saturate-150 md:hidden"
    >
      <ul className="grid grid-cols-8 max-[360px]:text-[9px]">
        {links.map(([url, title, Icon]) => {
          const active = path === url;
          return (
            <li key={url}>
              <Link
                href={url}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-14 flex-col items-center justify-center gap-1 text-[10px] max-[360px]:text-[9px] font-medium",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <Icon
                  className="size-[22px]"
                  strokeWidth={active ? 2.2 : 1.8}
                />
                {(
                  {
                    "Digital Twin": "Twin",
                    "Hydraulic lab": "Lab",
                    Prognostics: "Life",
                    Planning: "Plan",
                    Investigations: "Runs",
                    Benchmarks: "Scores",
                    Overview: "Fleet",
                  } as Record<string, string>
                )[title] ?? title}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  useEffect(() => {
    document.documentElement.dataset.theme =
      localStorage.getItem("forge-theme") === "dark" ? "dark" : "light";
  }, []);
  return path === "/" ? children : <Workspace>{children}</Workspace>;
}

function Workspace({ children }: { children: React.ReactNode }) {
  const [dark, setDark] = useState(false),
    [unavailable, setUnavailable] = useState(false),
    [health, setHealth] = useState<{ mock: boolean } | null>(null),
    [fleet, setFleet] = useState<Asset[]>([]);
  useEffect(() => {
    const d = localStorage.getItem("forge-theme") === "dark";
    setDark(d);
    api<{ mock: boolean }>("/health")
      .then(setHealth)
      .catch(() => setUnavailable(true));
    api<Asset[]>("/equipment")
      .then(setFleet)
      .catch(() => {});
  }, []);
  function toggleTheme() {
    const next = dark ? "light" : "dark";
    setDark(!dark);
    localStorage.setItem("forge-theme", next);
    document.documentElement.dataset.theme = next;
  }
  return (
    <div className="min-h-dvh">
      <Sidebar
        fleet={fleet}
        health={health}
        unavailable={unavailable}
        dark={dark}
        onToggle={toggleTheme}
      />
      <div className="min-w-0 md:pl-[232px]">
        {/* Phones only: the desktop has no toolbar, the large title starts the page. */}
        <header className="sticky top-0 z-20 flex h-12 items-center justify-between border-b border-border bg-material px-4 backdrop-blur-xl backdrop-saturate-150 md:hidden">
          <Brand className="text-[16px]" />
          <ThemeToggle dark={dark} onToggle={toggleTheme} />
        </header>
        <main className="mx-auto w-full max-w-[1280px] px-4 pt-6 pb-28 md:px-10 md:pt-12 md:pb-16">
          {children}
        </main>
      </div>
      <TabBar />
    </div>
  );
}
