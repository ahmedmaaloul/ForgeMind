"use client";
import type { Channel, Family } from "@/lib/twin";
import {
  Fins,
  Gauge,
  Paint,
  Pipe,
  Reactive,
  Shaker,
  Spinner,
} from "./parts";

type Vec3 = [number, number, number];

const FRAME = "#aab0b6";
const HOUSING = "#c7ccd1";
const DARK = "#3b3e43";
const STEEL = "#e4e7ea";
const CASING = "#9aa3ab";
const ACCENT = "#85ced1";

/** Where each channel's sensor sits on a model, for labels and camera focus. */
export const HOTSPOTS: Record<Family, Record<Channel, Vec3>> = {
  motor: {
    vibration: [0.88, 1.12, 0.3],
    temperature: [-0.2, 1.48, 0.3],
    pressure: [0.95, 0.62, 0.78],
    power: [0.15, 1.78, 0],
    speed: [1.45, 1.02, 0],
  },
  pump: {
    vibration: [0.85, 1.12, 0.3],
    temperature: [-1.1, 1.48, 0.3],
    pressure: [1.35, 1.98, 0.22],
    power: [-0.75, 1.78, 0],
    speed: [0.42, 1.12, 0],
  },
  compressor: {
    vibration: [0.95, 0.4, 0.62],
    temperature: [1.15, 1.6, 0.25],
    pressure: [0.3, 1.55, -1.1],
    power: [-0.95, 1.78, 0.25],
    speed: [0.02, 0.3, 0.9],
  },
  bearing: {
    vibration: [1.0, 1.25, 0.25],
    temperature: [-1.0, 1.3, 0.45],
    pressure: [0, 1.98, -0.35],
    power: [-2.2, 0.75, 0.45],
    speed: [0, 1.75, 0.15],
  },
  cooling: {
    vibration: [0.55, 1.05, 0.5],
    temperature: [-0.3, 1.82, 0],
    pressure: [1.72, 1.3, 0.12],
    power: [-1.75, 1.08, 0.3],
    speed: [-0.55, 1.05, 0.5],
  },
};

function Skid({ size }: { size: [number, number] }) {
  return (
    <group>
      <mesh position-y={0.06} receiveShadow castShadow>
        <boxGeometry args={[size[0], 0.12, size[1]]} />
        <Paint color={FRAME} metalness={0.3} roughness={0.7} />
      </mesh>
      <mesh position-y={0.125} receiveShadow>
        <boxGeometry args={[size[0] - 0.08, 0.01, size[1] - 0.08]} />
        <Paint color="#bcc2c8" metalness={0.3} roughness={0.55} />
      </mesh>
    </group>
  );
}

/**
 * A TEFC induction motor along +X. `bind` chooses which channels this motor
 * reports, because some assemblies measure them elsewhere.
 */
function Motor({
  bind,
  ...props
}: {
  bind: Partial<Record<"temperature" | "power" | "speed" | "vibration", true>>;
} & React.ComponentProps<"group">) {
  const shell = (color: string) =>
    bind.temperature ? (
      <Reactive channel="temperature" response="heat" color={color} />
    ) : (
      <Paint color={color} />
    );
  const bearing = (
    <mesh position={[0.86, 0.8, 0]} rotation-y={Math.PI / 2}>
      <torusGeometry args={[0.17, 0.05, 16, 40]} />
      {bind.vibration ? (
        <Reactive channel="vibration" response="glow" color={STEEL} />
      ) : (
        <Paint color={STEEL} metalness={0.8} />
      )}
    </mesh>
  );
  return (
    <group {...props}>
      {[-0.5, 0.5].map((x) => (
        <mesh key={x} position={[x, 0.3, 0]} castShadow>
          <boxGeometry args={[0.3, 0.32, 0.95]} />
          <Paint color={DARK} />
        </mesh>
      ))}
      <mesh position-y={0.8} rotation-z={Math.PI / 2} castShadow>
        <cylinderGeometry args={[0.52, 0.52, 1.5, 48]} />
        {shell(HOUSING)}
      </mesh>
      <group position-y={0.8}>
        <Fins channel={bind.temperature && "temperature"} color={HOUSING} />
      </group>
      {[-0.8, 0.8].map((x) => (
        <mesh key={x} position={[x, 0.8, 0]} rotation-z={Math.PI / 2} castShadow>
          <cylinderGeometry args={[0.5, 0.56, 0.12, 48]} />
          {shell("#6f7c87")}
        </mesh>
      ))}
      <mesh position={[-1.08, 0.8, 0]} rotation-z={Math.PI / 2} castShadow>
        <cylinderGeometry args={[0.55, 0.55, 0.45, 48, 1, true]} />
        <meshStandardMaterial color={DARK} side={2} metalness={0.4} roughness={0.6} />
      </mesh>
      {[0.42, 0.3, 0.18].map((r) => (
        <mesh key={r} position={[-1.3, 0.8, 0]} rotation-y={Math.PI / 2}>
          <torusGeometry args={[r, 0.018, 8, 40]} />
          <Paint color="#20262b" />
        </mesh>
      ))}
      <mesh position={[0.15, 1.47, 0]} castShadow>
        <boxGeometry args={[0.44, 0.3, 0.4]} />
        {bind.power ? (
          <Reactive channel="power" response="pulse" color={DARK} />
        ) : (
          <Paint color={DARK} />
        )}
      </mesh>
      <mesh position={[0.15, 1.47, 0.205]}>
        <planeGeometry args={[0.22, 0.12]} />
        <meshBasicMaterial color={ACCENT} />
      </mesh>
      {bind.vibration ? <Shaker>{bearing}</Shaker> : bearing}
      <Spinner position={[1.22, 0.8, 0]}>
        <mesh rotation-z={Math.PI / 2} castShadow>
          <cylinderGeometry args={[0.075, 0.075, 0.75, 24]} />
          <Paint color={STEEL} metalness={0.9} roughness={0.2} />
        </mesh>
        <mesh position-y={0.075}>
          <boxGeometry args={[0.6, 0.025, 0.04]} />
          <meshBasicMaterial color={ACCENT} />
        </mesh>
      </Spinner>
    </group>
  );
}

function MotorAssembly() {
  return (
    <group>
      <Skid size={[3.4, 1.7]} />
      <Motor bind={{ temperature: true, power: true, vibration: true }} />
      <Spinner position={[1.62, 0.8, 0]}>
        <mesh rotation-z={Math.PI / 2} castShadow>
          <cylinderGeometry args={[0.22, 0.22, 0.14, 32]} />
          <Paint color={DARK} />
        </mesh>
        {[0, 1, 2, 3].map((i) => (
          <mesh
            key={i}
            position={[0.075, Math.cos((i * Math.PI) / 2) * 0.15, Math.sin((i * Math.PI) / 2) * 0.15]}
            rotation-z={Math.PI / 2}
          >
            <cylinderGeometry args={[0.025, 0.025, 0.04, 12]} />
            <meshBasicMaterial color={ACCENT} />
          </mesh>
        ))}
      </Spinner>
      <Pipe
        points={[
          [0.86, 0.38, 0.32],
          [0.86, 0.3, 0.6],
          [0.95, 0.3, 0.72],
        ]}
        radius={0.03}
      />
      <Gauge channel="pressure" position={[0.95, 0.42, 0.74]} scale={0.8} />
    </group>
  );
}

function PumpAssembly() {
  return (
    <group>
      <Skid size={[4.7, 1.8]} />
      <Motor
        position-x={-0.9}
        bind={{ temperature: true, power: true }}
      />
      <Spinner position={[0.42, 0.8, 0]}>
        <mesh rotation-z={Math.PI / 2} castShadow>
          <cylinderGeometry args={[0.19, 0.19, 0.24, 32]} />
          <Paint color={DARK} />
        </mesh>
        <mesh position-y={0.19}>
          <boxGeometry args={[0.24, 0.02, 0.05]} />
          <meshBasicMaterial color={ACCENT} />
        </mesh>
      </Spinner>
      <Shaker>
        <mesh position={[0.85, 0.55, 0]} castShadow>
          <boxGeometry args={[0.36, 0.5, 0.55]} />
          <Paint color={CASING} />
        </mesh>
        <mesh position={[0.85, 0.82, 0]} rotation-z={Math.PI / 2} castShadow>
          <cylinderGeometry args={[0.22, 0.22, 0.4, 32]} />
          <Reactive channel="vibration" response="glow" color={CASING} />
        </mesh>
      </Shaker>
      <mesh position={[1.35, 0.85, 0]} rotation-z={Math.PI / 2} castShadow>
        <cylinderGeometry args={[0.56, 0.56, 0.42, 48]} />
        <Paint color={CASING} />
      </mesh>
      <mesh position={[1.35, 0.85, 0]} rotation-y={Math.PI / 2}>
        <torusGeometry args={[0.56, 0.06, 12, 48]} />
        <Paint color="#4c6476" />
      </mesh>
      <Pipe
        points={[
          [1.56, 0.85, 0],
          [2.05, 0.85, 0],
        ]}
        radius={0.14}
        channel="pressure"
        color="#6f7d89"
      />
      <Pipe
        points={[
          [1.35, 1.35, 0],
          [1.35, 1.95, 0],
          [1.5, 2.12, 0],
          [2.05, 2.12, 0],
        ]}
        radius={0.1}
      />
      <Gauge channel="pressure" position={[1.35, 1.7, 0.13]} />
    </group>
  );
}

function CompressorAssembly() {
  return (
    <group>
      <Skid size={[3.8, 2.9]} />
      <group position-z={-0.6}>
        <mesh position={[0.3, 0.55, -0.55]} rotation-z={Math.PI / 2} castShadow>
          <capsuleGeometry args={[0.42, 1.6, 12, 32]} />
          <Reactive channel="pressure" response="pulse" color="#5f6f7c" />
        </mesh>
        <mesh position={[0.3, 1.0, -0.55]}>
          <cylinderGeometry args={[0.03, 0.03, 0.2, 12]} />
          <Paint color={STEEL} metalness={0.8} />
        </mesh>
        <Gauge channel="pressure" position={[0.3, 1.18, -0.5]} />
      </group>
      <Motor position={[-1.1, 0, 0.25]} bind={{ power: true }} />
      <Spinner position={[0.02, 0.85, 0.25]}>
        <mesh rotation-z={Math.PI / 2} castShadow>
          <cylinderGeometry args={[0.62, 0.62, 0.08, 48]} />
          <Paint color={DARK} />
        </mesh>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh
            key={i}
            rotation-x={(i * Math.PI * 2) / 5}
            position-x={0.045}
          >
            <boxGeometry args={[0.02, 1.1, 0.06]} />
            <meshBasicMaterial color={i === 0 ? ACCENT : "#59636c"} />
          </mesh>
        ))}
      </Spinner>
      <Shaker>
        <mesh position={[0.75, 0.55, 0.25]} castShadow>
          <boxGeometry args={[0.85, 0.72, 0.7]} />
          <Reactive channel="vibration" response="glow" color={CASING} />
        </mesh>
        {[0.55, 0.95].map((x) => (
          <group key={x} position={[x, 1.2, 0.25]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.18, 0.2, 0.5, 32]} />
              <Reactive channel="temperature" response="heat" color={HOUSING} />
            </mesh>
            {[-0.12, 0, 0.12].map((y) => (
              <mesh key={y} position-y={y}>
                <cylinderGeometry args={[0.27, 0.27, 0.025, 32]} />
                <Reactive channel="temperature" response="heat" color={HOUSING} />
              </mesh>
            ))}
          </group>
        ))}
      </Shaker>
      <Pipe
        points={[
          [0.75, 1.47, 0.25],
          [0.75, 1.6, -0.2],
          [0.65, 1.3, -0.9],
          [0.6, 0.95, -1.12],
        ]}
        radius={0.05}
      />
    </group>
  );
}

function PillowBlock({
  channel,
  ...props
}: { channel: "temperature" | "vibration" } & React.ComponentProps<"group">) {
  const response = channel === "temperature" ? "heat" : "glow";
  return (
    <group {...props}>
      <mesh position-y={0.22} castShadow>
        <boxGeometry args={[0.38, 0.2, 0.85]} />
        <Paint color={DARK} />
      </mesh>
      <mesh position-y={0.78} rotation-z={Math.PI / 2} castShadow>
        <cylinderGeometry args={[0.32, 0.32, 0.4, 40]} />
        <Reactive channel={channel} response={response} color={CASING} />
      </mesh>
      <mesh position-y={0.5} castShadow>
        <boxGeometry args={[0.4, 0.4, 0.5]} />
        <Reactive channel={channel} response={response} color={CASING} />
      </mesh>
      <mesh position-y={1.1}>
        <cylinderGeometry args={[0.05, 0.05, 0.08, 12]} />
        <meshBasicMaterial color={ACCENT} />
      </mesh>
    </group>
  );
}

function BearingAssembly() {
  return (
    <group>
      <Skid size={[5.6, 1.6]} />
      <Motor
        position-x={-1.9}
        scale={0.62}
        bind={{ power: true }}
      />
      <PillowBlock channel="temperature" position-x={-1} />
      <Shaker amplitude={0.05}>
        <PillowBlock channel="vibration" position-x={1} />
      </Shaker>
      <Spinner position={[0, 0.78, 0]}>
        <mesh rotation-z={Math.PI / 2} castShadow>
          <cylinderGeometry args={[0.1, 0.1, 3.3, 24]} />
          <Paint color={STEEL} metalness={0.9} roughness={0.2} />
        </mesh>
        <mesh rotation-z={Math.PI / 2} castShadow>
          <cylinderGeometry args={[0.75, 0.75, 0.22, 64]} />
          <Paint color="#4e5961" metalness={0.7} roughness={0.35} />
        </mesh>
        {Array.from({ length: 8 }, (_, i) => {
          const a = (i / 8) * Math.PI * 2;
          return (
            <mesh
              key={i}
              position={[0.115, Math.cos(a) * 0.5, Math.sin(a) * 0.5]}
              rotation-z={Math.PI / 2}
            >
              <cylinderGeometry args={[0.05, 0.05, 0.02, 16]} />
              <meshBasicMaterial color={i === 0 ? ACCENT : "#2a3137"} />
            </mesh>
          );
        })}
      </Spinner>
      <Pipe
        points={[
          [-1, 1.1, -0.1],
          [-1, 1.75, -0.35],
          [1, 1.75, -0.35],
          [1, 1.1, -0.1],
        ]}
        radius={0.035}
      />
      <Gauge channel="pressure" position={[0, 1.75, -0.3]} />
    </group>
  );
}

function Fan(props: React.ComponentProps<"group">) {
  return (
    <group {...props}>
      <mesh>
        <torusGeometry args={[0.5, 0.04, 12, 48]} />
        <Paint color={DARK} />
      </mesh>
      <Spinner axis="z" gain={0.7}>
        <mesh rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.1, 0.1, 0.12, 24]} />
          <Reactive channel="vibration" response="glow" color={STEEL} />
        </mesh>
        {Array.from({ length: 5 }, (_, i) => (
          <group key={i} rotation-z={(i * Math.PI * 2) / 5}>
            <mesh position={[0, 0.27, 0.01]} rotation-y={0.35}>
              <boxGeometry args={[0.16, 0.36, 0.015]} />
              <meshStandardMaterial
                color={i === 0 ? ACCENT : "#9aa6b0"}
                metalness={0.6}
                roughness={0.35}
              />
            </mesh>
          </group>
        ))}
      </Spinner>
    </group>
  );
}

function CoolingAssembly() {
  return (
    <group>
      <Skid size={[4.4, 1.6]} />
      {[-1, 1].map((x) => (
        <mesh key={x} position={[x, 0.22, 0]} castShadow>
          <boxGeometry args={[0.12, 0.2, 0.6]} />
          <Paint color={DARK} />
        </mesh>
      ))}
      <mesh position={[0, 1.0, 0]} castShadow>
        <boxGeometry args={[2.3, 1.4, 0.45]} />
        <Reactive channel="temperature" response="heat" color="#7b8893" />
      </mesh>
      {Array.from({ length: 13 }, (_, i) => (
        <mesh key={i} position={[0, 0.4 + i * 0.1, 0.235]}>
          <boxGeometry args={[2.2, 0.02, 0.02]} />
          <Reactive channel="temperature" response="heat" color="#5b6670" />
        </mesh>
      ))}
      <Shaker amplitude={0.03}>
        <Fan position={[-0.55, 1.0, 0.32]} />
        <Fan position={[0.55, 1.0, 0.32]} />
      </Shaker>
      <mesh position={[-1.75, 0.55, 0.3]} castShadow>
        <boxGeometry args={[0.5, 0.85, 0.3]} />
        <Paint color="#4d585f" />
      </mesh>
      <mesh position={[-1.75, 0.72, 0.452]}>
        <circleGeometry args={[0.06, 20]} />
        <Reactive channel="power" response="pulse" color="#2b3136" />
      </mesh>
      <mesh position={[-1.75, 0.5, 0.452]}>
        <planeGeometry args={[0.3, 0.16]} />
        <Reactive channel="power" response="pulse" color="#262c31" />
      </mesh>
      <mesh position={[1.72, 0.4, 0.3]} rotation-z={Math.PI / 2} castShadow>
        <cylinderGeometry args={[0.2, 0.2, 0.34, 32]} />
        <Paint color={CASING} />
      </mesh>
      <Pipe
        points={[
          [1.15, 0.5, 0],
          [1.55, 0.5, 0.1],
          [1.72, 0.45, 0.3],
        ]}
        radius={0.06}
      />
      <Pipe
        points={[
          [1.72, 0.6, 0.3],
          [1.72, 1.6, 0.1],
          [1.45, 1.85, 0],
          [0.9, 1.75, 0],
        ]}
        radius={0.06}
      />
      <Gauge channel="pressure" position={[1.72, 1.1, 0.42]} scale={0.8} />
    </group>
  );
}

export function EquipmentModel({ family }: { family: Family }) {
  switch (family) {
    case "pump":
      return <PumpAssembly />;
    case "compressor":
      return <CompressorAssembly />;
    case "bearing":
      return <BearingAssembly />;
    case "cooling":
      return <CoolingAssembly />;
    default:
      return <MotorAssembly />;
  }
}
