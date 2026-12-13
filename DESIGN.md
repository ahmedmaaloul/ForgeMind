---
name: ForgeMind
description: A calm instrument for investigating simulated industrial equipment anomalies, in Apple's manner.
colors:
  aqua-splash: "#85ced1"
  deep-aqua: "#0a7a83"
  signal-teal: "#1a9fb3"
  ground: "#f5f5f7"
  ink: "#1d1d1f"
  secondary-ink: "#6e6e73"
  container: "#ffffff"
  fill-secondary: "#e8e8ed"
  fill-muted: "#f0f0f3"
  aqua-wash: "#eef7f8"
  hairline: "rgb(0 0 0 / 0.08)"
  control-stroke: "#d2d2d7"
  focus-ring: "rgb(10 122 131 / 0.45)"
  source-list: "#ececf0"
  source-list-selection: "#dbeff0"
  stage: "#eceef1"
  material: "rgb(255 255 255 / 0.72)"
  status-red: "#ff3b30"
  status-red-text: "#d70015"
  status-red-soft: "#fff0ef"
  status-orange: "#ff9500"
  status-orange-text: "#b25000"
  status-orange-soft: "#fff5e6"
  status-green: "#34c759"
  status-green-text: "#248a3d"
  status-green-soft: "#edfaf1"
typography:
  large-title:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", \"Inter Variable\", \"Segoe UI\", Roboto, sans-serif"
    fontSize: "34px"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.025em"
  readout:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", \"Inter Variable\", \"Segoe UI\", Roboto, sans-serif"
    fontSize: "56px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.035em"
    fontFeature: "\"tnum\""
  headline:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", \"Inter Variable\", \"Segoe UI\", Roboto, sans-serif"
    fontSize: "22px"
    fontWeight: 600
    letterSpacing: "-0.015em"
  title:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", \"Inter Variable\", \"Segoe UI\", Roboto, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    letterSpacing: "-0.01em"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", \"Inter Variable\", \"Segoe UI\", Roboto, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "-0.005em"
    fontFeature: "\"cv11\""
  callout:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", \"Inter Variable\", \"Segoe UI\", Roboto, sans-serif"
    fontSize: "14px"
    fontWeight: 400
  footnote:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", \"Inter Variable\", \"Segoe UI\", Roboto, sans-serif"
    fontSize: "13px"
    fontWeight: 400
  caption:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", \"Inter Variable\", \"Segoe UI\", Roboto, sans-serif"
    fontSize: "12px"
    fontWeight: 400
  code:
    fontFamily: "ui-monospace, \"SF Mono\", Menlo, Consolas, monospace"
    fontSize: "13px"
    fontWeight: 400
rounded:
  sm: "6px"
  md: "8px"
  lg: "10px"
  xl: "14px"
  2xl: "18px"
  segment: "9px"
  segment-thumb: "7px"
  full: "9999px"
spacing:
  hairline: "1px"
  xs: "4px"
  sm: "8px"
  row-y: "14px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  page-x: "40px"
  page-top: "48px"
components:
  button-primary:
    backgroundColor: "{colors.deep-aqua}"
    textColor: "{colors.container}"
    typography: "{typography.callout}"
    rounded: "{rounded.full}"
    padding: "0 20px"
    height: "36px"
  button-secondary:
    backgroundColor: "{colors.fill-secondary}"
    textColor: "{colors.ink}"
    typography: "{typography.callout}"
    rounded: "{rounded.full}"
    padding: "0 20px"
    height: "36px"
  button-ghost-icon:
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    size: "32px"
  group:
    backgroundColor: "{colors.container}"
    rounded: "{rounded.2xl}"
  group-row:
    typography: "{typography.body}"
    padding: "14px 16px"
  pill-over-limit:
    backgroundColor: "{colors.status-red-soft}"
    textColor: "{colors.status-red-text}"
    rounded: "{rounded.full}"
    padding: "0 10px"
    height: "24px"
  pill-within-limit:
    backgroundColor: "{colors.status-green-soft}"
    textColor: "{colors.status-green-text}"
    rounded: "{rounded.full}"
    padding: "0 10px"
    height: "24px"
  segmented:
    backgroundColor: "{colors.fill-secondary}"
    rounded: "{rounded.segment}"
    padding: "2px"
  segmented-item-selected:
    backgroundColor: "{colors.container}"
    textColor: "{colors.ink}"
    typography: "{typography.footnote}"
    rounded: "{rounded.segment-thumb}"
    height: "28px"
  select-trigger:
    backgroundColor: "{colors.container}"
    textColor: "{colors.ink}"
    typography: "{typography.callout}"
    rounded: "{rounded.lg}"
    height: "32px"
  sidebar-item:
    textColor: "{colors.ink}"
    typography: "{typography.callout}"
    rounded: "{rounded.sm}"
    padding: "0 10px"
    height: "32px"
  sidebar-item-active:
    backgroundColor: "{colors.source-list-selection}"
    textColor: "{colors.ink}"
  tab-bar:
    backgroundColor: "{colors.material}"
    height: "52px"
  tab-bar-item-active:
    textColor: "{colors.deep-aqua}"
  hud-label:
    backgroundColor: "{colors.material}"
    textColor: "{colors.ink}"
    typography: "{typography.caption}"
    rounded: "{rounded.full}"
    padding: "0 10px"
    height: "28px"
---

# Design System: ForgeMind

## Overview

**Creative North Star: "The Calm Instrument"**

ForgeMind reads like a Mac or iOS system app that happens to watch machines. Content leads; chrome recedes into a neutral ground, white grouped containers, hairlines and generous space. A source-list sidebar holds navigation and the fleet, a large title opens each page, and the selected asset is shown as one large reading, its unit, a status capsule and a clean single-series chart. Density is comfortable rather than packed: a reviewer understands the page in seconds, and an engineer finds the over-limit channel without hunting.

The system is quiet by default and loud only for faults. One accent family carries the whole interface: deep aqua for controls and links, Aqua Splash (PANTONE 14-4812) for selection, tints and the dark-theme accent. System red, orange and green exist only as small dots, text and soft capsules. Measured facts get status colour; agent opinions never do.

The world was chosen to replace an earlier ad-hoc console look and explicitly rejects costume: no rating plates, lockout tags, stamped caps, rivets, monospace readings or loud status fills. Numbers are proportional, the way Apple sets them, except where they must align.

**Key Characteristics:**
- Neutral grey ground, white grouped containers at 18px corners, near-black ink.
- One accent family (deep aqua / Aqua Splash), never a surface field.
- San Francisco through the system stack; Inter Variable only where SF is absent.
- Status as dot plus word, never a filled tag.
- Translucent material only where content scrolls or renders beneath it.
- Light and dark themes are both first-class, switched by `data-theme` on `<html>`.

## Colors

A near-neutral Apple-grey palette with a single cool aqua accent and system status hues confined to dots and text. Frontmatter values are the light theme; each token has a dark counterpart in `frontend/app/globals.css` under `[data-theme="dark"]` (recorded in the sidecar).

### Primary
- **Deep Aqua** (`deep-aqua`): the control colour in light theme. Primary capsule buttons, links, the sidebar route icons, the active phone tab, the app mark, the text caret and (at 45%) the focus ring. In dark theme the control role moves to Aqua Splash with near-black text on it.
- **Aqua Splash** (`aqua-splash`): the pinned brand anchor. Text selection (55% mix), the dark-theme primary, and the source of the aqua-tinted selection and wash neutrals. Restrained accent only.

### Secondary
- **Signal Teal** (`signal-teal`): chart marks only, identical in both themes (validated for chroma and contrast against both grounds). Line stroke 2px, area wash at 10%, benchmark bars.

### Neutral
- **Ground** (`ground`): page background (dark: pure black).
- **Ink** (`ink`) and **Secondary Ink** (`secondary-ink`): primary and secondary text; secondary ink also draws axis ticks and 3D leader lines.
- **Container** (`container`): grouped containers, cards, popovers, the selected segment and select triggers (dark: `#1c1c1e`).
- **Secondary Fill** (`fill-secondary`) and **Muted Fill** (`fill-muted`): segmented-control track, secondary buttons, the approval panel, code blocks and empty bar tracks.
- **Aqua Wash** (`aqua-wash`): ghost-button hover.
- **Hairline** (`hairline`): every border and inset row divider, 8% black (dark: 10% white).
- **Control Stroke** (`control-stroke`): scrollbar thumb, React Flow edges, chart tooltip cursor.
- **Source List** (`source-list`) and **Source List Selection** (`source-list-selection`): sidebar ground and its selected row.
- **Stage** (`stage`): the 3D twin's backdrop (dark: `#161618`).
- **Material** (`material`): translucent 72% container colour, always paired with a backdrop blur.

### Status
- **Red** (`status-red` dot, `status-red-text` text, `status-red-soft` capsule): a channel over its limit. Also the dashed limit line on charts (at 70% opacity).
- **Orange** (`status-orange`, `status-orange-text`, `status-orange-soft`): a signal gap, a run awaiting action, or a measured reading in the elevated band (at least 60% of the way from its baseline to its limit) on the fault timeline and 3D labels.
- **Green** (`status-green`, `status-green-text`, `status-green-soft`): normal readings and completed runs.

### Named Rules
**The One Accent Rule.** Deep aqua and Aqua Splash are the only hue in the chrome. Aqua never fills a surface larger than a button, a selected row or a tint.

**The Measured Colour Rule.** Status colour belongs to measurements and run state. Red means a channel is over its limit; agent-assessed severity is written as plain text ("Assessed severity: high") with no status colour.

**The Dot Not Tag Rule.** Status is a small dot plus a word. Only the single fact that deserves emphasis (the hero's limit comparison, the stage's over-limit notice) earns a soft capsule; nothing is a filled, saturated tag.

## Typography

**Display Font:** San Francisco via `-apple-system` / `BlinkMacSystemFont` / "SF Pro Text" (with Inter Variable, Segoe UI, Roboto)
**Body Font:** the same system stack
**Label/Mono Font:** `ui-monospace` / SF Mono (with Menlo, Consolas)

**Character:** One family at many sizes, tightened by negative tracking as size grows, exactly as Apple's own apps do. Inter Variable is bundled only so non-Apple platforms keep the same proportions; it is never the intended face.

### Hierarchy
- **Large Title** (700, 34px, 1.1, -0.025em): one per page, in the page header, followed by a 17px secondary-ink summary line.
- **Readout** (600, 56px, 1, -0.035em, tabular): the hero's current reading, followed by its unit at 20px medium in secondary ink. Twin channel rows use a 22px semibold readout.
- **Headline** (600, 20-22px, -0.015em): the hero asset name, report and dialog titles.
- **Title** (600, 17px, -0.01em): group and card headings, set above the container, not inside it.
- **Body** (400, 15px, 1.45, -0.005em): rows, prose, report text. Report prose stays within 48rem.
- **Callout** (400-500, 14px): controls, sidebar items, links, secondary row text.
- **Footnote** (13px) and **Caption** (12px): metadata, axis ticks, status words, timestamps, the sidebar "Fleet" section heading (12px semibold, sentence case).
- **Code** (13px or 12px mono): only for real codes.

### Named Rules
**The Proportional Numeral Rule.** Numbers are proportional by default. Tabular numerals (`.tabular`) are used only where digits change in place or align in a column: readouts, the scrubber clock, table cells, bar values, 3D labels.

**The Real Code Rule.** Monospace is reserved for ticket IDs, evidence IDs and raw JSON. Readings, asset names and scenario IDs in prose are set in the system face.

**The Number Format Rule.** Numbers use grouped thousands, whole rpm, and at most two decimals for every other unit (`fmtUnit` in `frontend/lib/api.ts`).

## Layout

The home page has its own navigation row with an “Open console” link straight to the fleet. Reserve the sidebar and phone tab bar for the console. Pair the opening question with the original Blender render of the motor. Keep the vibration reading’s leader line aligned with the exposed bearing as the image scales. Playing or scrubbing the replay below updates the reading.

A fixed 232px source-list sidebar on screens at least 48rem wide, full viewport height, with content offset by the same width. Content sits in a centred column of at most 1280px with 40px side padding and a 48px top (16px and 24px on phones, with 112px of bottom room for the tab bar). Pages open with the large-title header (32px below it), then groups separated by 32px. Overview and Twin use a two-column grid at `xl`: a wide primary column (1.7fr, or the flexible stage) and a 300-340px secondary column.

Rows inside groups use 16px horizontal and 14px vertical padding; group headings sit 8px above their container, inset 4px. Hero and card interiors use 24px (32px from `sm`).

On phones the sidebar is replaced by a sticky 48px translucent top bar and a five-tab translucent bottom bar (52px plus the safe-area inset). Controls that would wrap (the channel segmented control) scroll sideways in one row instead.

**The Continuous Sidebar Rule.** At 48rem and above the `<html>` background is a hard-stop gradient that paints the source-list colour across its first 232px, so rubber-band overscroll continues the sidebar rather than revealing the ground.

## Elevation & Depth

Depth is tonal first: white containers on a grey ground (or `#1c1c1e` on black). A single soft shadow lifts grouped containers just enough to separate them in light theme; dark theme shrinks it to a 1px contact shadow and lets tone do the work. Translucent material with blur and saturation is a second, separate depth device, used only for chrome that floats over moving content.

### Shadow Vocabulary
- **Soft** (`box-shadow: 0 1px 2px rgb(0 0 0 / 0.04), 0 4px 16px rgb(0 0 0 / 0.04)`; dark `0 1px 2px rgb(0 0 0 / 0.4)`): every grouped container, card, the twin stage and React Flow nodes (with a hairline ring).
- **Segment thumb** (`0 1px 3px rgb(0 0 0 / 0.12)`): the selected segment only.
- **Floating label** (`0 2px 10px rgb(0 0 0 / 0.12)` plus a 5% ring): 3D hotspot labels.
- **Media HUD** (`0 8px 32px rgb(0 0 0 / 0.12)` plus a 5% ring): the twin's transport bar.
- **Popover** (`0 4px 20px rgb(0 0 0 / 0.12)`): chart tooltips.

### Named Rules
**The Material Where It Floats Rule.** Translucent material (`material` plus `backdrop-blur-xl` or `2xl`, saturate 150%) appears only where content scrolls or renders beneath: the phone top bar, the phone tab bar, the twin media HUD, the stage buttons and the 3D labels. Static surfaces are opaque.

## Shapes

Soft, continuous-feeling corners scaled to the size of the object: 18px for grouped containers, cards, dialogs, the stage and the HUD; 14px for menus and the approval panel; 10px for select triggers, code blocks and chart tooltips; 9px / 7px for the segmented track and its thumb; 6-8px for sidebar rows and the app mark. Actions, status capsules, stage buttons and 3D labels are full capsules. Borders are hairlines only, and rows inside a group are divided by an inset hairline that starts at the text edge (16px in) and is omitted after the last row. Bars in charts have square baselines and 4px rounded data ends.

## Components

### Buttons
Quiet, rounded, and few.
- **Shape:** full capsule at every call site (`rounded-full`), 36px tall with 16-20px side padding. The primitive's own default is a 10px radius; call sites override it to a capsule.
- **Primary:** deep aqua with white text (Aqua Splash with near-black text in dark), 14px medium. Hover drops to 90% opacity.
- **Secondary / Outline:** both render as the secondary fill with ink text, no stroke.
- **Ghost icon:** 32px circle, aqua-wash hover; used for the theme toggle.
- **Focus:** a 3px ring in the focus-ring colour, 1px offset, on every focusable element.

### Status
- **Dot:** an 8px circle (6px in the sidebar footer and 3D labels) in the status hue; neutral is secondary ink at 45%.
- **Status word:** 13px, secondary ink beside the dot; only the red state colours the word itself.
- **Pill:** a 24px soft capsule (12.5px medium) for the one emphasised fact, tinted with the soft status fill and status text.

### Cards / Containers (Group)
- **Corner Style:** 18px.
- **Background:** container white.
- **Shadow Strategy:** Soft (see Elevation).
- **Border:** none; rows inside use inset hairlines.
- **Internal Padding:** 14px x 16px rows; 24px card interiors.
- **Heading:** a 17px semibold title above the container, with an optional trailing link action.

### Inputs / Fields
- **Select (pop-up button):** 32px tall, 10px radius, container white, no border; a hairline ring plus a 1px faint shadow stands in for the stroke. Its label is visible as a 12px caption when shown, otherwise screen-reader only.
- **Segmented control:** 2px-padded secondary-fill track at 9px; 28px segments at 7px, 13px medium; the selected segment is container white with the segment-thumb shadow.
- **Textarea (review note):** container white, 10px radius, hairline ring, no border.
- **Slider (twin scrubber):** 4px track in ink at 15%, ink range, 14px borderless thumb with a small shadow.

### Navigation
- **Sidebar (source list):** 232px, source-list ground, right hairline. App mark (28px aqua square, 8px radius) and wordmark at the top; route rows 32px tall, 14px, with deep-aqua icons; the active row takes the aqua-tinted selection and medium weight, others a 4% black hover. A "Fleet" section lists every asset with its status dot. The footer carries the engine note (dot plus "Offline engine" / "Simulated equipment") and the theme toggle.
- **Phone tab bar:** five tabs, 22px icons over 10px medium labels; the active tab is deep aqua with a heavier icon stroke, others secondary ink.
- **Phone top bar:** 48px, material, app mark and wordmark, theme toggle.

### Charts
- **Marks:** signal teal; line 2px, area wash at 10%, linear interpolation, active dot r4, no animation.
- **Axes:** no axis lines or tick marks; horizontal hairline grid only; ticks 12px secondary ink; value axis on the right.
- **Limit:** a dashed red reference line at 70% with a "Limit" caption.
- **Bars:** single-series horizontal bars, 8px thick here and never more than 24px, on a muted track with 4px rounded data ends; the value sits above the bar's right end.

### Fault Timeline (signature)
One discrete hairline segment per 10-minute sample (48 per window), 4px tall with 1px gaps and rounded ends: ink at 15% when normal, orange when elevated, red when over limit, ink at 5% when the signal is missing. Samples after the scrub position drop to 45% opacity. Clicking a segment seeks to it.

### Digital Twin Stage (signature)
An 18px stage on the stage neutral with a softly lit 3D model and contact shadow. Over it float material capsules: stage buttons at the top, an over-limit pill at top left, and the media HUD (18px material panel, max 640px, centred) holding play, clock, scrubber and timeline. Hotspot labels are 28px material capsules with dot, channel name and tabular value, placed in priority order (focused, then over limit, then elevated) and nudged to avoid collision, with a 1px secondary-ink leader back to the sensor when nudged. On stages under 560px wide only over-limit and focused labels are shown. A focused label takes a 2px accent ring.

## Do's and Don'ts

### Do:
- **Do** set every surface as a white 18px group on the grey ground, with its heading above it.
- **Do** show status as dot plus word, and colour only measured facts and run state.
- **Do** keep numerals proportional, switching to tabular only for columns and changing readouts.
- **Do** format numbers with grouped thousands, whole rpm and at most two decimals.
- **Do** draw chart marks in signal teal in both themes, with a 10% area wash and bars no thicker than 24px with 4px rounded data ends.
- **Do** use one series per chart; compare metrics as small multiples.
- **Do** reserve translucent material for chrome over scrolling or rendered content.
- **Do** design every surface in both light and dark themes from the same tokens.

### Don't:
- **Don't** use costume: rating plates, lockout tags, stamped caps, rivets or monospace readings.
- **Don't** use filled or saturated status tags, or colour agent-assessed severity.
- **Don't** use Aqua Splash as a surface field or background wash.
- **Don't** put two series on a shared or dual axis.
- **Don't** set readings, names or IDs in prose in monospace; monospace is for ticket IDs, evidence IDs and raw JSON.
- **Don't** make static surfaces translucent.
