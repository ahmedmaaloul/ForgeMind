"use client";
import { createContext, useContext, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Channel, Reading } from "@/lib/twin";

export interface TwinContextValue {
  readings: Record<Channel, Reading>;
  reducedMotion: boolean;
}
export const TwinContext = createContext<TwinContextValue | null>(null);

export function useReading(channel: Channel) {
  const ctx = useContext(TwinContext);
  if (!ctx) throw Error("useReading must be used inside TwinContext");
  return { reading: ctx.readings[channel], reducedMotion: ctx.reducedMotion };
}

/** Visual stress is capped so an extreme reading cannot blow out the scene. */
const MAX_VISUAL_STRESS = 1.4;
const HOT = new THREE.Color("#ff6a1f");
const CRITICAL = new THREE.Color("#ff2b14");
const NO_SIGNAL = new THREE.Color("#3c444b");

/** Eases a displayed stress value toward the latest reading each frame. */
function useDampedStress(reading: Reading) {
  const value = useRef(0);
  return (dt: number) => {
    const target = Math.min(reading.stress, MAX_VISUAL_STRESS);
    value.current = THREE.MathUtils.damp(value.current, target, 4, dt);
    return value.current;
  };
}

export type Response = "heat" | "glow" | "pulse";

/**
 * A standard material that reacts to one channel.
 * heat: the paint shifts from its base colour through orange to red.
 * glow / pulse: the paint stays, and an emissive highlight rises with stress.
 */
export function Reactive({
  channel,
  response,
  color,
  metalness = 0.25,
  roughness = 0.5,
}: {
  channel: Channel;
  response: Response;
  color: string;
  metalness?: number;
  roughness?: number;
}) {
  const ref = useRef<THREE.MeshStandardMaterial>(null);
  const { reading, reducedMotion } = useReading(channel);
  const step = useDampedStress(reading);
  const base = useMemo(() => new THREE.Color(color), [color]);
  useFrame(({ clock }, dt) => {
    const m = ref.current;
    if (!m) return;
    const s = step(dt);
    if (reading.state === "no_signal") {
      m.color.copy(NO_SIGNAL);
      m.emissiveIntensity = 0;
      return;
    }
    const peak = s > 1 ? CRITICAL : HOT;
    if (response === "heat") {
      if (s <= 1) m.color.copy(base).lerp(HOT, s);
      else m.color.copy(HOT).lerp(CRITICAL, (s - 1) / (MAX_VISUAL_STRESS - 1));
      m.emissive.copy(m.color);
      m.emissiveIntensity = Math.max(0, s - 0.35) * 0.8;
      return;
    }
    m.color.copy(base);
    m.emissive.copy(peak);
    const beat =
      response === "pulse" && !reducedMotion
        ? 0.7 + 0.3 * Math.sin(clock.elapsedTime * (2 + s * 7))
        : 1;
    m.emissiveIntensity = Math.max(0, s - 0.25) * 1.8 * beat;
  });
  return (
    <meshStandardMaterial
      ref={ref}
      color={color}
      metalness={metalness}
      roughness={roughness}
    />
  );
}

export function Paint({
  color,
  metalness = 0.2,
  roughness = 0.6,
}: {
  color: string;
  metalness?: number;
  roughness?: number;
}) {
  return (
    <meshStandardMaterial
      color={color}
      metalness={metalness}
      roughness={roughness}
    />
  );
}

/** Jitters its children with an amplitude that grows with vibration stress. */
export function Shaker({
  children,
  amplitude = 0.04,
}: {
  children: React.ReactNode;
  amplitude?: number;
}) {
  const ref = useRef<THREE.Group>(null);
  const { reading, reducedMotion } = useReading("vibration");
  const step = useDampedStress(reading);
  useFrame(({ clock }, dt) => {
    const g = ref.current;
    if (!g) return;
    const s = step(dt);
    const a = reducedMotion || reading.state === "no_signal" ? 0 : amplitude * s * s;
    const t = clock.elapsedTime;
    g.position.set(
      Math.sin(t * 61) * a,
      Math.sin(t * 47 + 1) * a * 0.7,
      Math.sin(t * 53 + 2) * a * 0.6,
    );
  });
  return <group ref={ref}>{children}</group>;
}

/** Rotates its children at a rate proportional to the measured speed. */
export function Spinner({
  children,
  axis = "x",
  gain = 1,
  ...props
}: {
  children: React.ReactNode;
  axis?: "x" | "y" | "z";
  gain?: number;
} & React.ComponentProps<"group">) {
  const ref = useRef<THREE.Group>(null);
  const { reading, reducedMotion } = useReading("speed");
  const rate = useRef(0);
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    // 1500 rpm is ~25 rev/s, which aliases on screen. Scale it to a readable spin.
    const target =
      reading.value == null ? 0 : (reading.value / 1500) * 1.2 * gain;
    rate.current = THREE.MathUtils.damp(rate.current, target, 2, dt);
    g.rotation[axis] +=
      rate.current * Math.PI * 2 * dt * (reducedMotion ? 0.2 : 1);
  });
  return (
    <group {...props}>
      <group ref={ref}>{children}</group>
    </group>
  );
}

/** Round dial whose needle sweeps 270 degrees up to 1.3 times the limit. */
export function Gauge({
  channel,
  ...props
}: { channel: Channel } & React.ComponentProps<"group">) {
  const needle = useRef<THREE.Group>(null);
  const { reading } = useReading(channel);
  const angle = useRef(0);
  const sweep = (Math.PI * 3) / 2;
  const full = reading.limit * 1.3;
  const limitAt = sweep * (reading.limit / full);
  useFrame((_, dt) => {
    if (!needle.current) return;
    const v = reading.value ?? 0;
    const target = sweep * Math.min(1, Math.max(0, v / full));
    angle.current = THREE.MathUtils.damp(angle.current, target, 5, dt);
    needle.current.rotation.z = (Math.PI * 5) / 4 - angle.current;
  });
  return (
    <group {...props}>
      <mesh rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.17, 0.17, 0.06, 40]} />
        <Paint color="#cfd5da" metalness={0.8} roughness={0.25} />
      </mesh>
      <mesh position-z={0.031}>
        <circleGeometry args={[0.145, 40]} />
        <meshStandardMaterial color="#f4f1ea" roughness={0.8} />
      </mesh>
      {/* Red arc from the operating limit to full scale. */}
      <mesh position-z={0.033} rotation-z={(Math.PI * 5) / 4 - sweep}>
        <ringGeometry args={[0.115, 0.138, 32, 1, 0, sweep - limitAt]} />
        <meshBasicMaterial color="#d8361f" />
      </mesh>
      <group ref={needle} position-z={0.036}>
        <mesh position-x={0.055}>
          <boxGeometry args={[0.11, 0.012, 0.004]} />
          <meshBasicMaterial color="#1d2328" />
        </mesh>
      </group>
      <mesh position-z={0.038}>
        <circleGeometry args={[0.015, 16]} />
        <meshBasicMaterial color="#1d2328" />
      </mesh>
    </group>
  );
}

/** A tube through the given points that reacts like a pressurised line. */
export function Pipe({
  points,
  radius = 0.06,
  channel = "pressure",
  color = "#6f7d89",
}: {
  points: [number, number, number][];
  radius?: number;
  channel?: Channel;
  color?: string;
}) {
  const geometry = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(...p)),
      false,
      "catmullrom",
      0.05,
    );
    return new THREE.TubeGeometry(curve, points.length * 24, radius, 16);
  }, [points, radius]);
  return (
    <mesh geometry={geometry} castShadow>
      <Reactive channel={channel} response="pulse" color={color} />
    </mesh>
  );
}

/** Ring of cooling fins around an axis, used on motor housings. */
export function Fins({
  count = 18,
  radius = 0.58,
  length = 1.3,
  channel,
  color,
}: {
  count?: number;
  radius?: number;
  length?: number;
  channel?: Channel;
  color: string;
}) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2;
        return (
          <mesh
            key={i}
            position={[0, Math.cos(a) * radius, Math.sin(a) * radius]}
            rotation-x={a}
            castShadow
          >
            <boxGeometry args={[length, 0.11, 0.035]} />
            {channel ? (
              <Reactive channel={channel} response="heat" color={color} />
            ) : (
              <Paint color={color} />
            )}
          </mesh>
        );
      })}
    </>
  );
}
