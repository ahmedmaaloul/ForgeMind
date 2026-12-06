"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  CameraControls,
  ContactShadows,
  Environment,
  Lightformer,
} from "@react-three/drei";
import * as THREE from "three";
import { cn } from "@/lib/utils";
import { fmtUnit } from "@/lib/api";
import {
  CHANNELS,
  COMPONENTS,
  type Channel,
  type Family,
  type Reading,
} from "@/lib/twin";
import { softwareWebGL } from "./gpu";
import { EquipmentModel, HOTSPOTS } from "./models";
import { TwinContext } from "./parts";

type Vec3 = [number, number, number];
type LabelRefs = React.RefObject<Partial<Record<Channel, HTMLElement | null>>>;
type LeaderRefs = React.RefObject<Partial<Record<Channel, SVGLineElement | null>>>;
const HOME: { position: Vec3; target: Vec3 } = {
  position: [4.8, 3.1, 5.8],
  target: [0, 0.55, 0],
};

const labelTone: Record<Reading["state"], string> = {
  nominal: "text-foreground",
  elevated: "text-warning-text",
  over_limit: "text-danger-text",
  no_signal: "text-muted-foreground",
};
const labelDot: Record<Reading["state"], string> = {
  nominal: "bg-success",
  elevated: "bg-warning",
  over_limit: "bg-danger",
  no_signal: "bg-muted-foreground/50",
};

const rank: Record<Reading["state"], number> = {
  over_limit: 3,
  elevated: 2,
  nominal: 1,
  no_signal: 0,
};
/** Below this stage width only the labels that matter stay on the machine. */
const COMPACT_STAGE = 560;

/**
 * Projects each hotspot to screen space every frame and moves its DOM label.
 * Labels are placed in priority order (focused, then over limit) and nudged
 * upward when they would collide; a hairline leader keeps a nudged label tied
 * to its sensor. Writing styles directly avoids a React render per frame.
 */
function LabelProjector({
  family,
  labels,
  leaders,
  readings,
  focus,
}: {
  family: Family;
  labels: LabelRefs;
  leaders: LeaderRefs;
  readings: Record<Channel, Reading>;
  focus: Channel | null;
}) {
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    const compact = size.width < COMPACT_STAGE;
    const order = [...CHANNELS].sort(
      (a, b) =>
        Number(b === focus) - Number(a === focus) ||
        rank[readings[b].state] - rank[readings[a].state],
    );
    const placed: { x: number; y: number; w: number; h: number }[] = [];
    const leadersDrawn: { x: number; y1: number; y2: number }[] = [];
    for (const c of order) {
      const el = labels.current?.[c],
        line = leaders.current?.[c];
      if (!el) continue;
      v.set(...HOTSPOTS[family][c]).project(camera);
      const x = (v.x * 0.5 + 0.5) * size.width,
        y = (-v.y * 0.5 + 0.5) * size.height;
      const wanted =
        v.z <= 1 && (!compact || c === focus || readings[c].state === "over_limit");
      const w = el.offsetWidth,
        h = el.offsetHeight,
        step = h + 6;
      const boxHits = (yy: number) =>
        placed.some(
          (p) => Math.abs(p.x - x) < (p.w + w) / 2 + 6 && Math.abs(p.y - yy) < (p.h + h) / 2 + 4,
        ) ||
        leadersDrawn.some(
          (s) =>
            Math.abs(s.x - x) < w / 2 + 2 &&
            Math.min(s.y1, s.y2) < yy + h / 2 &&
            Math.max(s.y1, s.y2) > yy - h / 2,
        );
      // A nudged label's leader runs vertically from the anchor; it must not cross a placed label.
      const leaderHits = (yy: number) =>
        placed.some(
          (p) =>
            Math.abs(p.x - x) < p.w / 2 + 2 &&
            Math.min(y, yy) < p.y + p.h / 2 &&
            Math.max(y, yy) > p.y - p.h / 2,
        );
      // Try the anchor, then alternate above and below, nearest first.
      const ly = wanted
        ? [0, -step, step, -2 * step, 2 * step]
            .map((d) => y + d)
            .find((yy) => !boxHits(yy) && (yy === y || !leaderHits(yy)))
        : undefined;
      const visible = ly !== undefined;
      el.style.visibility = visible ? "visible" : "hidden";
      if (visible) {
        placed.push({ x, y: ly, w, h });
        if (ly !== y) leadersDrawn.push({ x, y1: y, y2: ly });
        el.style.transform = `translate(${x}px, ${ly}px) translate(-50%, -50%)`;
      }
      if (line) {
        const nudged = visible && Math.abs(ly - y) > 1;
        line.style.visibility = nudged ? "visible" : "hidden";
        if (nudged) {
          line.setAttribute("x1", String(x));
          line.setAttribute("y1", String(y));
          line.setAttribute("x2", String(x));
          line.setAttribute("y2", String(ly > y ? ly - h / 2 : ly + h / 2));
        }
      }
    }
  });
  return null;
}

/** Draws at most `fps` frames a second; the canvas must run on demand. */
function FrameCap({ fps }: { fps: number }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const id = setInterval(() => invalidate(), 1000 / fps);
    return () => clearInterval(id);
  }, [invalidate, fps]);
  return null;
}

function Rig({
  family,
  focus,
  reducedMotion,
}: {
  family: Family;
  focus: Channel | null;
  reducedMotion: boolean;
}) {
  const ref = useRef<CameraControls>(null);
  // Portrait stages see less of a wide machine, so the camera backs away to keep it whole.
  const aspect = useThree((s) => s.size.width / s.size.height);
  const pull = aspect < 1.2 ? Math.min(1.7, Math.pow(1.2 / aspect, 0.65)) : 1;
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    if (focus) {
      const [x, y, z] = HOTSPOTS[family][focus];
      void c.setLookAt(x + 1.7 * pull, y + 0.9 * pull, z + 2.3 * pull, x, y - 0.15, z, !reducedMotion);
    } else {
      const [px, py, pz] = HOME.position,
        [tx, ty, tz] = HOME.target;
      void c.setLookAt(
        tx + (px - tx) * pull,
        ty + (py - ty) * pull,
        tz + (pz - tz) * pull,
        tx,
        ty,
        tz,
        !reducedMotion,
      );
    }
  }, [family, focus, reducedMotion, pull]);
  return (
    <CameraControls
      ref={ref}
      makeDefault
      minDistance={1.8}
      maxDistance={12}
      maxPolarAngle={Math.PI / 2 - 0.06}
      smoothTime={0.45}
    />
  );
}

export default function TwinScene({
  family,
  readings,
  focus,
  onFocus,
  reducedMotion,
  dark,
  showLabels,
}: {
  family: Family;
  readings: Record<Channel, Reading>;
  focus: Channel | null;
  onFocus: (c: Channel | null) => void;
  reducedMotion: boolean;
  dark: boolean;
  showLabels: boolean;
}) {
  const labels: LabelRefs = useRef({});
  const leaders: LeaderRefs = useRef({});
  // Without a GPU every pass costs CPU, so the scene drops the shadow map, multisampling and
  // high-density pixels, bakes its contact shadow, and draws 30 frames a second. Decided
  // before the canvas exists, because antialiasing is fixed when the WebGL context is made.
  const [lite] = useState(softwareWebGL);
  return (
    <div className="relative size-full">
      <Canvas
        shadows={lite ? false : "percentage"}
        dpr={lite ? 1 : [1, 2]}
        frameloop={lite ? "demand" : "always"}
        camera={{ position: HOME.position, fov: 38 }}
        gl={{ antialias: !lite }}
      >
        {lite && <FrameCap fps={30} />}
        <TwinContext.Provider value={{ readings, reducedMotion }}>
          <hemisphereLight args={["#ffffff", "#b9bec4", 1.2]} />
          <directionalLight
            castShadow
            position={[5, 8, 4]}
            intensity={2.4}
            shadow-mapSize={[1024, 1024]}
            shadow-camera-left={-5}
            shadow-camera-right={5}
            shadow-camera-top={5}
            shadow-camera-bottom={-5}
          />
          {/* Local light cards stand in for an HDR file, keeping the twin offline. */}
          <Environment resolution={128}>
            <Lightformer intensity={2.5} position={[0, 5, -6]} scale={[10, 3, 1]} />
            <Lightformer intensity={1.6} position={[-6, 2, 2]} rotation-y={Math.PI / 2} scale={[6, 2, 1]} />
            <Lightformer intensity={1} color="#ffb48a" position={[6, 1, 2]} rotation-y={-Math.PI / 2} scale={[6, 2, 1]} />
            <Lightformer intensity={1.2} position={[0, 2, 7]} scale={[8, 2, 1]} />
          </Environment>
          <group key={family}>
            <EquipmentModel family={family} />
          </group>
          {/* Re-mounted per machine so a baked shadow follows the model that is shown. */}
          <ContactShadows
            key={family}
            frames={lite ? 1 : Infinity}
            position-y={0.002}
            opacity={dark ? 0.7 : 0.35}
            scale={12}
            blur={3}
            far={3}
          />
          {showLabels && (
            <LabelProjector
              family={family}
              labels={labels}
              leaders={leaders}
              readings={readings}
              focus={focus}
            />
          )}
          <Rig family={family} focus={focus} reducedMotion={reducedMotion} />
        </TwinContext.Provider>
      </Canvas>
      {showLabels && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <svg aria-hidden className="absolute inset-0 size-full">
            {CHANNELS.map((c) => (
              <line
                key={c}
                ref={(el) => {
                  leaders.current[c] = el;
                }}
                stroke="var(--muted-foreground)"
                strokeWidth={1}
                strokeOpacity={0.6}
                visibility="hidden"
              />
            ))}
          </svg>
          {CHANNELS.map((c) => {
            const reading = readings[c],
              active = focus === c;
            return (
              <button
                key={c}
                type="button"
                ref={(el) => {
                  labels.current[c] = el;
                }}
                onClick={() => onFocus(active ? null : c)}
                aria-pressed={active}
                aria-label={`Focus ${COMPONENTS[family][c]}`}
                style={{ visibility: "hidden" }}
                className={cn(
                  "pointer-events-auto absolute top-0 left-0 flex h-7 items-center gap-1.5 rounded-full bg-material px-2.5 text-[12px] whitespace-nowrap shadow-[0_2px_10px_rgb(0_0_0/0.12)] ring-1 ring-black/5 backdrop-blur-xl select-none dark:ring-white/10",
                  labelTone[reading.state],
                  active && "ring-2 ring-primary",
                )}
              >
                <span aria-hidden className={cn("size-1.5 rounded-full", labelDot[reading.state])} />
                <span className="font-medium">{c.charAt(0).toUpperCase() + c.slice(1)}</span>
                <b className="font-semibold tabular">
                  {reading.value == null ? "—" : fmtUnit(reading.value, reading.unit)}
                </b>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
