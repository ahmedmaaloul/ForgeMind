---
version: 1
slug: "frontend-app-layout-tsx"
primary_target: "frontend/app/layout.tsx"
related_targets: ["frontend/components/shell.tsx","frontend/components/overview.tsx","frontend/components/twin/twin-view.tsx","frontend/components/run-view.tsx","frontend/app/benchmarks/page.tsx"]
---

# Operator console surface

Scope: the whole Next.js console (shell, Overview, Digital twin, Live investigation, Diagnostic reports, Benchmarks). Mode: Operate.
Audience and job: reliability engineers triaging one asset's anomaly, and portfolio reviewers who must grasp the agent-and-evidence mechanism within seconds.
Constraints: premium minimal in Apple's manner (standing preference). Aqua Splash (PANTONE 14-4812) as a restrained accent. Fix three bottom bars: twin playback, sidebar footer, phone-width bottom. No evaluation answers in the UI.
Memorable moment: scrubbing the twin and watching the exact reading cross its limit on the machine.

## Direction contract

THESIS: A calm instrument in Apple's manner. Content leads; chrome recedes into light materials, hairlines and space. It refuses costume: no stamped caps, tags, rivets, monospace readings or loud fills.

OWN-WORLD: #f5f5f7 ground, white grouped containers with 18px continuous-feeling corners, #1d1d1f ink, #6e6e73 secondary. One accent: deep aqua for controls, Aqua Splash for tints and the healthy state. System red, orange and green only as small dots and text. San Francisco via the system stack (Inter fallback), proportional numerals, tabular only in columns. Translucent material only where content scrolls beneath: toolbar, tab bar, twin HUD.

STORY: The engineer sees which assets need attention, opens one, scrubs to the moment a reading crossed its limit, reads the cited evidence, and approves or rejects the inspection.

FIRST VIEWPORT: Light source-list sidebar with navigation and a Fleet section of assets with status dots. Large title, one quiet summary line, then the selected asset as a hero: name, a large reading with its unit, a status pill, a segmented channel control and a clean chart. Phones get an iOS-style translucent tab bar. The twin's transport floats as a media HUD over the stage.

FORM: The category standard executed at full craft (user-chosen standing exit), with Apple as the bar. Seed a5c161ea.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
