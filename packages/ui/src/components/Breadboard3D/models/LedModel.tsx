// 3D model: 5 mm through-hole LED — flange, epoxy dome and two legs. The dome is
// emissive with `level` (0..1), so the identical model reads as "off" and "lit".
import { Leg } from './shared';
import type { PartModelProps } from './types';
import { PIN_ROWS_3D } from '../wiring/pinRows3d';

const ROW = PIN_ROWS_3D.led;

export function LedModel({ level = 0, color = '#ef4444' }: Partial<PartModelProps> & { color?: string }) {
  return (
    <group>
      <Leg x={-ROW.spacing / 2} z={ROW.z} from={ROW.base + ROW.length} to={ROW.base} />
      <Leg x={ROW.spacing / 2} z={ROW.z} from={ROW.base + ROW.length} to={ROW.base} />
      {/* Flange: the wider rim the dome grows out of. Epoxy keeps a little of
          the LED colour even when it is unlit, so the part reads correctly. */}
      <mesh position={[0, 2.4, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[8.6, 8.6, 1.8, 40]} />
        <meshPhysicalMaterial
          color={color}
          roughness={0.24}
          metalness={0}
          clearcoat={0.9}
          clearcoatRoughness={0.18}
          transparent
          opacity={0.72}
        />
      </mesh>
      {/* Half-sphere dome: only the upper hemisphere is drawn, so nothing dips
          under the board and the silhouette stays a clean bulb. */}
      <mesh position={[0, 3.2, 0]} scale={[1, 1.32, 1]} castShadow>
        <sphereGeometry args={[8, 40, 22, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshPhysicalMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.08 + level * 2.6}
          roughness={0.14}
          metalness={0.02}
          clearcoat={1}
          clearcoatRoughness={0.08}
          transparent
          opacity={0.9}
        />
      </mesh>
      {/* Emissive die inside the epoxy: gives the lit state a hot centre rather
          than a uniformly coloured ball. */}
      <mesh position={[0, 5.2, 0]} scale={[1, 0.8, 1]}>
        <sphereGeometry args={[3.1, 20, 14]} />
        <meshStandardMaterial color="#fff7ed" emissive={color} emissiveIntensity={level * 5} roughness={0.4} />
      </mesh>
      {/* A real light spill on the board: the strongest cue that the LED is on. */}
      {level > 0.01 && (
        <pointLight position={[0, 10, 0]} color={color} intensity={level * 75} distance={110} decay={2} />
      )}
    </group>
  );
}
