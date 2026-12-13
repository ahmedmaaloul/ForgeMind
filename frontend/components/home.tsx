"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowRight, ArrowUpRight, Pause, Play } from "lucide-react";
import { Brand } from "./brand";
import { Segmented } from "./common";
import { Button } from "./ui/button";
import { api, fmt, type Asset, type Series } from "@/lib/api";
import { timeLabel } from "@/lib/twin";
import { motorExample, names, type Report } from "@/app/planning/model";
import motor from "./motor.webp";
import css from "./home.module.css";

const github = "https://github.com/ahmedmaaloul/ForgeMind";
const links = [
  ["#costs", "Simulation"],
  ["#validation", "Field results"],
  ["#community", "Community"],
  ["#experiments", "Experiments"],
];
const motorId = motorExample.source.equipment_id;
const cases = [
  { value: "late", label: "Slow" },
  { value: "central", label: "Base" },
  { value: "early", label: "Fast" },
];
const euro = new Intl.NumberFormat("en", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const money = (n: number) => euro.format(n);

function Navigation() {
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  return (
    <header
      className={css.nav}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          setOpen(false);
          menu.current?.focus();
        }
      }}
    >
      <Brand className="text-[20px]" />
      <div className="flex items-center gap-2">
        <Button
          asChild
          className="h-10 rounded-full bg-foreground text-background hover:bg-foreground/85"
        >
          <Link href="/fleet">
            Open console <ArrowUpRight />
          </Link>
        </Button>
        <button
          ref={menu}
          aria-controls="home-links"
          aria-expanded={open}
          aria-label="Product menu"
          className={css.menu}
          onClick={() => setOpen(!open)}
        >
          <span />
          <span />
        </button>
      </div>
      <nav
        id="home-links"
        data-open={open}
        aria-label="Product"
        onClick={() => setOpen(false)}
      >
        {links.map(([href, title]) => (
          <a href={href} key={href}>
            {title}
          </a>
        ))}
      </nav>
    </header>
  );
}

type Replay = { series: Series; limit: number };
function MotorDemo() {
  const [data, setData] = useState<Replay | null>(null);
  const [failed, fail] = useState(false);
  const [revision, retry] = useState(0);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    const opts = { signal: c.signal };
    Promise.all([
      api<Series>("/equipment/" + motorId + "/sensors", opts),
      api<Asset[]>("/equipment", opts),
    ])
      .then(([series, assets]) => {
        const asset = assets.find((a) => a.id === motorId);
        if (
          !asset ||
          !series.samples.length ||
          series.samples.some((p) => p.vibration == null)
        )
          throw Error();
        if (!c.signal.aborted) {
          setFrame(series.samples.length - 1);
          setData({ series, limit: asset.thresholds.vibration });
        }
      })
      .catch(() => {
        if (!c.signal.aborted) fail(true);
      });
    return () => c.abort();
  }, [revision]);
  const samples = data?.series.samples ?? [];
  const last = samples.length - 1;
  const sample = samples[frame];
  const reading = sample?.vibration;
  const limit = data?.limit ?? 0;
  useEffect(() => {
    if (!playing) return;
    if (frame >= last) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setFrame(frame + 1), 170);
    return () => clearTimeout(timer);
  }, [playing, frame, last]);
  const ratio = last > 0 ? frame / last : 0;
  const values = samples.map((p) => p.vibration ?? 0);
  const max = Math.max(...values, limit, 1) * 1.12;
  const y = (value: number) => 76 - (value / max) * 72;
  const line = values
    .map((v, i) => [(1000 * i) / Math.max(1, last), y(v)].join(","))
    .join(" ");
  const above = reading != null && reading > limit;
  const elapsed = timeLabel(sample?.minute ?? 0);
  return (
    <section className={css.hero} aria-labelledby="question">
      <div className={css.intro}>
        <h1 id="question">
          What does it
          <br />
          cost to wait?
        </h1>
        <p>
          Trace a fault through sensor readings. Compare the cost of running at
          full load, slowing down or stopping for service.
        </p>
        <div className={css.actions}>
          <Button size="lg" asChild>
            <a href="#costs">
              Compare costs <ArrowDown />
            </a>
          </Button>
          <Link
            className={css.textLink}
            prefetch={false}
            href={`/twin?asset=${motorId}${data ? "&sample=" + frame : ""}`}
          >
            Inspect in 3D <ArrowUpRight />
          </Link>
        </div>
      </div>
      <div className={css.machine}>
        <Image
          src={motor}
          alt="Electric motor with the drive bearing, rotor and copper windings exposed"
          priority
          unoptimized
        />
        {reading != null && (
          <div className={css.annotation}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
              <path
                d="M22 65 V40 L14 29 H2"
                fill="none"
                stroke="currentColor"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            <span className={css.target} data-over={above} />
            <div className={css.reading}>
              <div>Bearing vibration</div>
              <strong>
                {fmt(reading)} <small>mm/s</small>
              </strong>
            </div>
          </div>
        )}
      </div>
      <div className={css.timeline}>
        {data ? (
          <>
            <div className="flex items-center gap-4">
              <button
                type="button"
                className={css.play}
                aria-label={
                  playing ? "Pause motor replay" : "Play motor replay"
                }
                onClick={() => {
                  if (frame === last) setFrame(0);
                  setPlaying(!playing);
                }}
              >
                {playing ? (
                  <Pause size={16} fill="currentColor" />
                ) : (
                  <Play size={16} className="ml-0.5" fill="currentColor" />
                )}
              </button>
              <div>
                <h2 className="text-base font-semibold">Motor replay</h2>
                <p className="text-sm text-muted-foreground">
                  Simulated readings
                </p>
              </div>
            </div>
            <div className={css.trace}>
              <svg aria-hidden viewBox="0 0 1000 80" preserveAspectRatio="none">
                <defs>
                  <clipPath id="progress">
                    <rect width={ratio * 1000} height="80" />
                  </clipPath>
                </defs>
                <path
                  d={`M0 ${y(limit)} H1000`}
                  stroke="var(--limit)"
                  strokeWidth="1"
                  strokeDasharray="4 5"
                  vectorEffect="non-scaling-stroke"
                  opacity=".65"
                />
                <polyline
                  points={line}
                  fill="none"
                  stroke="var(--input)"
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                />
                <polyline
                  points={line}
                  fill="none"
                  stroke="var(--primary)"
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                  clipPath="url(#progress)"
                />
              </svg>
              <span className={css.cursor} style={{ left: ratio * 100 + "%" }}>
                <i style={{ top: (y(reading ?? 0) / 80) * 100 + "%" }} />
              </span>
              <input
                type="range"
                min={0}
                max={last}
                value={frame}
                aria-label="Motor replay time"
                aria-valuetext={`${elapsed} elapsed, vibration ${reading} mm/s`}
                onChange={(e) => {
                  setPlaying(false);
                  setFrame(Number(e.target.value));
                }}
              />
            </div>
            <div className={css.clock}>
              <div className="text-base font-semibold tabular">
                {elapsed}{" "}
                <span className="text-sm font-normal text-muted-foreground">
                  elapsed
                </span>
              </div>
              <div
                className={above ? "text-danger-text" : "text-muted-foreground"}
              >
                {above ? "Above" : "Within"} {fmt(limit)} mm/s limit
              </div>
            </div>
          </>
        ) : failed ? (
          <p className="col-span-full">
            Motor readings unavailable.{" "}
            <Button
              variant="link"
              onClick={() => {
                fail(false);
                retry((n) => n + 1);
              }}
            >
              Retry
            </Button>
          </p>
        ) : (
          <p role="status">Loading motor readings…</p>
        )}
      </div>
    </section>
  );
}

function Decision() {
  const [report, setReport] = useState<Report | null>(null);
  const [selected, select] = useState("central");
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api<Report>("/planning", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify(motorExample),
    })
      .then((result) => {
        if (!controller.signal.aborted) setReport(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [attempt]);
  const scenario = report?.cases.find((s) => s.name === selected);
  const max = Math.max(1, ...(scenario?.rows.map((r) => r.total) ?? []));
  const best = scenario?.rows.reduce((a, b) => (a.total <= b.total ? a : b));
  return (
    <section id="costs" className={css.split}>
      <div>
        <h2>Can service wait until day five?</h2>
        <p>
          In this simulation, a motor starts the week with a worn bearing. A
          full stop costs €250 an hour in lost production.
        </p>
        <p>
          Switch to faster wear and see when cutting the load by 15% costs less
          than running at full load until service.
        </p>
        <Link href={`/planning?case=${selected}`} className={css.textLink}>
          Edit cost assumptions <ArrowRight />
        </Link>
      </div>
      <div className={css.costs}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-semibold">Simulated wear</h3>
          <Segmented
            label="Simulated wear"
            options={cases}
            value={selected}
            onChange={select}
          />
        </div>
        {scenario && best ? (
          <>
            <ul>
              {scenario.rows.map((row) => (
                <li key={row.strategy}>
                  <div className="flex flex-wrap justify-between gap-1">
                    <span>{names[row.strategy]}</span>
                    <b className="font-semibold tabular">{money(row.total)}</b>
                  </div>
                  <div className={css.track}>
                    <span
                      style={{ width: (row.total / max) * 100 + "%" }}
                      data-best={row === best}
                    />
                  </div>
                </li>
              ))}
            </ul>
            <div aria-live="polite" className="text-sm text-muted-foreground">
              Lowest weekly cost ·{" "}
              <strong className="font-semibold text-primary">
                {names[best.strategy]}
              </strong>{" "}
              at {money(best.total)}.
            </div>
          </>
        ) : error ? (
          <p>
            Simulation unavailable.{" "}
            <Button
              variant="link"
              onClick={() => {
                setError(false);
                retry((n) => n + 1);
              }}
            >
              Retry
            </Button>
          </p>
        ) : (
          <p>Calculating costs…</p>
        )}
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <div className={"product-home " + css.page}>
      <div className={css.wrap}>
        <Navigation />
      </div>
      <main>
        <div className={css.wrap}>
          <MotorDemo />
        </div>
        <div className={css.paper}>
          <div className={css.wrap}>
            <Decision />
          </div>
        </div>
        <div className={css.wrap}>
          <section id="validation" className={css.split}>
            <div>
              <h2>One outage lasted 39 hours.</h2>
              <p>
                We used 269 stops at Kelmarsh wind farm in 2017 to estimate the
                duration of 224 stops the following year.
              </p>
              <p>
                A single outage on turbine five accounted for 44% of the year’s
                forced downtime. See how much the median missed and trace each
                error to a recorded stop.
              </p>
              <Link className={css.textLink} href="/planning?view=history">
                Review field results <ArrowRight />
              </Link>
            </div>
            <div>
              <h3 className="mb-5 text-lg font-semibold">
                Downtime across six turbines
              </h3>
              <table className={css.table}>
                <thead>
                  <tr>
                    <th>Stop type</th>
                    <th>Estimated</th>
                    <th>Recorded</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th>Scheduled</th>
                    <td>97.96 h</td>
                    <td>228.69 h</td>
                  </tr>
                  <tr>
                    <th>Forced outage</th>
                    <td>17.28 h</td>
                    <td>88.29 h</td>
                  </tr>
                </tbody>
              </table>
              <p className="mt-4 text-[13px] leading-relaxed text-muted-foreground">
                Estimates use the prior median duration and the observed number
                of stops.{" "}
                <a
                  className="underline"
                  href="https://doi.org/10.5281/zenodo.16807551"
                >
                  Kelmarsh field data
                </a>
              </p>
            </div>
          </section>
        </div>
        <div className={css.paper}>
          <div className={css.wrap}>
            <div className={css.paths}>
              <section id="community">
                <h2>Build with ForgeMind</h2>
                <p>
                  The community code is available under the MIT license. Run the
                  twin locally, inject a fault and follow the investigation
                  without an API key.
                </p>
                <a className={css.textLink} href={github}>
                  View on GitHub <ArrowUpRight />
                </a>
              </section>
              <section id="experiments">
                <h2>Can you beat the baseline?</h2>
                <p>
                  Compare two estimates of remaining life on 100 simulated NASA
                  engines. Rewind an engine history and see how the forecast
                  changes as new readings arrive.
                </p>
                <Link className={css.textLink} href="/prognostics">
                  Try the engine experiment <ArrowRight />
                </Link>
              </section>
            </div>
            <footer className={css.footer}>
              <Brand />
              <Link className={css.textLink} href="/fleet">
                Open console <ArrowUpRight />
              </Link>
            </footer>
          </div>
        </div>
      </main>
    </div>
  );
}
