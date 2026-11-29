"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Blocks,
  ChartNoAxesColumnIncreasing,
  ChevronRight,
  FileText,
  FlaskConical,
  Layers3,
  LayoutDashboard,
  Menu,
  Moon,
  Network,
  PanelLeftClose,
  Sun,
} from "lucide-react";
import { api } from "@/lib/api";
const links = [
  ["/", "Overview", LayoutDashboard],
  ["/investigations", "Live investigation", Network],
  ["/reports", "Diagnostic reports", FileText],
  ["/benchmarks", "Benchmarks", ChartNoAxesColumnIncreasing],
] as const;
export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false),
    [dark, setDark] = useState(false),
    [health, setHealth] = useState<{ mock: boolean } | null>(null);
  useEffect(() => {
    const d = localStorage.getItem("forge-theme") === "dark";
    setDark(d);
    document.documentElement.dataset.theme = d ? "dark" : "light";
    api<{ mock: boolean }>("/health")
      .then(setHealth)
      .catch(() => {});
  }, []);
  useEffect(() => setOpen(false), [path]);
  function theme() {
    setDark(!dark);
    localStorage.setItem("forge-theme", dark ? "light" : "dark");
    document.documentElement.dataset.theme = dark ? "light" : "dark";
  }
  return (
    <div className="frame">
      {open && (
        <button
          className="scrim"
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
        />
      )}
      <aside className={open ? "sidebar open" : "sidebar"}>
        <Link href="/" className="brand">
          <span className="brandMark">
            <Layers3 size={23} strokeWidth={2.4} />
          </span>
          ForgeMind
        </Link>
        <div className="workspace">
          <span className="workspaceIcon">
            <Blocks size={18} />
          </span>
          <div>
            <strong>Industrial lab</strong>
            <small>Simulation workspace</small>
          </div>
        </div>
        <p className="navLabel">Workspace</p>
        <nav>
          {links.map(([url, title, Icon]) => (
            <Link
              key={url}
              href={url}
              className={path === url ? "active" : ""}
              aria-current={path === url ? "page" : undefined}
            >
              <Icon size={17} />
              {title}
            </Link>
          ))}
        </nav>
        <div className="sideFoot">
          <div className="engineLabel">
            <FlaskConical size={17} />
            <span>Execution engine</span>
          </div>
          <strong>
            <i className={"dot " + (health ? "green" : "neutral")} />
            {health
              ? health.mock
                ? "Deterministic mock"
                : "OpenAI Responses"
              : "Connecting"}
          </strong>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <div className="crumb">
            <button
              className="mobileOnly iconBtn"
              aria-label="Toggle navigation"
              onClick={() => setOpen(!open)}
            >
              {open ? <PanelLeftClose /> : <Menu />}
            </button>
            <Layers3 size={15} />
            <span>Workspace</span>
            <ChevronRight size={13} />
            <b>{links.find(([u]) => u === path)?.[1] || "Overview"}</b>
          </div>
          <div className="topActions">
            <span className="sim">
              <i className="dot green" />
              Simulation
            </span>
            <button
              className="iconBtn"
              aria-label="Toggle color theme"
              onClick={theme}
            >
              {dark ? <Sun size={17} /> : <Moon size={17} />}
            </button>
          </div>
        </header>
        <main>{children}</main>
      </div>
    </div>
  );
}
