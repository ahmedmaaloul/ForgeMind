# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two audiences share one interface (confirmed 2026-12-05):

- **Reliability and maintenance engineers** triaging an anomaly on one asset: they need to see what deviated, when, how far past the limit, and what evidence the agents cite before approving a maintenance ticket.
- **Portfolio reviewers** (hiring managers and engineers) evaluating the project: within seconds they should understand that agents investigate simulated equipment faults and that every claim traces to evidence.

The UI assumes a single trusted local operator.

## Product Purpose

ForgeMind is a local console for investigating industrial equipment anomalies. Given an 8-hour window of simulated telemetry, specialist agents compare sensor readings with service records and equipment manuals, a critic audits the diagnosis, and an operator approves or rejects a proposed simulated maintenance ticket. Success means the operator can follow the investigation, inspect the evidence behind each claim, and decide.

## Positioning

Evidence-grounded agent diagnosis with a human approval gate: every claim carries stable evidence IDs validated against a per-investigation ledger, a critic can send specialists back for more evidence, and only a persisted human decision creates a (simulated) ticket. A digital twin replays the measured window in 3D so the fault is visible on the machine itself.

## Operating Context

- Five simulated assets: MTR-101 electric motor (drive hall), PMP-202 hydraulic pump (fluid systems), CMP-303 compressor (air handling), BRG-404 industrial bearing (assembly line), CLG-505 cooling system (thermal plant).
- Five channels per asset: vibration (mm/s), temperature (°C), pressure (bar), power (kW), speed (rpm), each with a synthetic upper operating limit.
- 25 fixed-seed scenarios, 48 samples each (one per 10 minutes). The first 16 readings form the baseline.
- Execution modes: parallel workflow, single agent, manager tools. Agents: supervisor, sensor, knowledge, maintenance, critic.
- Routes: Overview, Digital twin, Live investigation, Diagnostic reports, Benchmarks.
- Runs offline in deterministic mock mode by default; live OpenAI runs require explicit operator authorization.

## Capabilities and Constraints

- Next.js 16 (App Router), React 19, TypeScript, Tailwind v4, shadcn/ui primitives, React Flow, Recharts, three.js via React Three Fiber.
- One FastAPI process with SQLite. The frontend proxies `/api` and `/health` to it.
- Evaluation answers (ground truth) must never appear in the operator UI; the twin shows measurements only.
- Scenario and evidence IDs are stable across replays.

## Evidence on Hand

- Live portfolio results: 25 of 25 reports, 15 of 25 root causes matched, 11 approved local tickets, 331 model calls, estimated USD 0.17 (`benchmarks/live-portfolio.csv`, README).
- Case studies: SC-001 vibration, SC-004 approved inspection, SC-008 conflicting compressor pressure (11.26 bar against an 8.48 bar limit). Screenshots in `docs/screenshots/`.
- No customers, testimonials, deployments or production users exist; never imply them.

## Brand Commitments

- Name: ForgeMind. Workspace label "Industrial lab · Simulation workspace".
- The user pinned the palette anchor "Aqua Splash" (PANTONE 14-4812, approximately #85CED1) on 2026-12-05.
- Standing preference (2026-12-06): premium and minimal, in the way Apple designs. Apple's own product pages and Mac and iOS apps set the craft bar. The user rejected the rating-plate and lockout-tag direction as costume, and specifically wants normal proportional numerals like Apple's, not monospace or stamped digits. Aqua Splash stays as a restrained accent, not a surface field.

## Product Principles

1. Every claim is traceable: show the evidence ID, the measurement and the limit, not adjectives.
2. Measurements are facts, diagnoses are hypotheses: keep them visually distinct.
3. The human decides: approval is explicit, recorded and never implied.
4. Simulated is always labelled as simulated.
5. Calm by default, loud only for faults.

## Accessibility & Inclusion

Keyboard-operable controls, visible focus, named sliders and toggles, a text equivalent for the 3D scene, and reduced-motion support (no shake or pulse when the user prefers reduced motion). Fault states must not rely on colour alone.
