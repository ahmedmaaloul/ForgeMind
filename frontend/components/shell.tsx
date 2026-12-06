"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import {
  Box,
  ChartNoAxesColumnIncreasing,
  FileText,
  Layers3,
  LayoutGrid,
  Moon,
  Network,
  Sun,
} from "lucide-react";
import { api, type Asset } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dot, assetTone } from "./common";

const links = [
  ["/", "Overview", LayoutGrid],
  ["/twin", "Digital Twin", Box],
  ["/investigations", "Investigations", Network],
  ["/reports", "Reports", FileText],
  ["/benchmarks", "Benchmarks", ChartNoAxesColumnIncreasing],
] as const;

const hover = "hover:bg-black/[0.04] dark:hover:bg-white/[0.06]";

function FleetList({ fleet }: { fleet: Asset[] }) {
  const path = usePathname(),
    params = useSearchParams();
  return (
    <ul className="grid gap-px">
      {fleet.map((a) => {
        const active = path === "/twin" && params.get("asset") === a.id;
        const count = a.abnormal.length;
        return (
          <li key={a.id}>
            <Link
              href={`/twin?asset=${a.id}`}
              aria-label={`${a.name} ${a.id}: ${count ? `${count} channel${count > 1 ? "s" : ""} over limit` : a.incomplete ? "signal gap" : "normal"}`}
              className={cn(
                "flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[14px] transition-colors",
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

function ThemeToggle({ dark, onToggle }: { dark: boolean; onToggle: () => void }) {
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
  dark,
  onToggle,
}: {
  fleet: Asset[];
  health: { mock: boolean } | null;
  dark: boolean;
  onToggle: () => void;
}) {
  const path = usePathname();
  return (
    // Fixed to both viewport edges, so it never stops short of the window bottom.
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-[232px] flex-col overflow-y-auto border-r border-sidebar-border bg-sidebar px-3 text-sidebar-foreground md:flex">
      <Link href="/" className="mt-5 mb-6 flex items-center gap-2.5 px-2.5">
        <span className="grid size-7 place-items-center rounded-[8px] bg-primary text-primary-foreground">
          <Layers3 className="size-4" strokeWidth={2.2} />
        </span>
        <span className="text-[15px] font-semibold tracking-[-0.01em]">ForgeMind</span>
      </Link>
      <nav aria-label="Primary">
        <ul className="grid gap-px">
          {links.map(([url, title, Icon]) => {
            const active = path === url;
            return (
              <li key={url}>
                <Link
                  href={url}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[14px] transition-colors",
                    active ? "bg-sidebar-accent font-medium" : hover,
                  )}
                >
                  <Icon className="size-4 text-primary" strokeWidth={2} />
                  {title}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <p className="mt-7 mb-1 px-2.5 text-[12px] font-semibold text-sidebar-muted">Fleet</p>
      <Suspense>
        <FleetList fleet={fleet} />
      </Suspense>
      <div className="mt-auto flex items-center justify-between gap-2 py-4 pl-2.5">
        <p className="flex items-center gap-2 text-[12px] leading-tight text-sidebar-muted">
          <Dot tone={health ? "ok" : "neutral"} className="size-1.5" />
          <span>
            {health ? (health.mock ? "Offline engine" : "Live model") : "Connecting…"}
            <span className="block">Simulated equipment</span>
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
      <ul className="grid grid-cols-5">
        {links.map(([url, title, Icon]) => {
          const active = path === url;
          return (
            <li key={url}>
              <Link
                href={url}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-[52px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <Icon className="size-[22px]" strokeWidth={active ? 2.2 : 1.8} />
                {title === "Digital Twin" ? "Twin" : title}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export default function Shell({ children }: { children: React.ReactNode }) {
  const [dark, setDark] = useState(false),
    [health, setHealth] = useState<{ mock: boolean } | null>(null),
    [fleet, setFleet] = useState<Asset[]>([]);
  useEffect(() => {
    const d = localStorage.getItem("forge-theme") === "dark";
    setDark(d);
    document.documentElement.dataset.theme = d ? "dark" : "light";
    api<{ mock: boolean }>("/health")
      .then(setHealth)
      .catch(() => {});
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
      <Sidebar fleet={fleet} health={health} dark={dark} onToggle={toggleTheme} />
      <div className="min-w-0 md:pl-[232px]">
        {/* Phones only: the desktop has no toolbar, the large title starts the page. */}
        <header className="sticky top-0 z-20 flex h-12 items-center justify-between border-b border-border bg-material px-4 backdrop-blur-xl backdrop-saturate-150 md:hidden">
          <Link href="/" className="flex items-center gap-2">
            <span className="grid size-6 place-items-center rounded-[7px] bg-primary text-primary-foreground">
              <Layers3 className="size-3.5" strokeWidth={2.2} />
            </span>
            <span className="text-[15px] font-semibold">ForgeMind</span>
          </Link>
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
