// 3D model: rotary encoder — metal body, steel shaft and a dark knob with an
// indicator line. The indicator is what tells the user this part turns.
import { RoundedBox } from '@react-three/drei';
import { PinRow } from './shared';
import type { PartModelProps } from './types';
import { PIN_ROWS_3D } from '../wiring/pinRows3d';

const ROW = PIN_ROWS_3D.knob;

export function KnobModel({ pins = 4, angle = 0 }: Partial<PartModelProps>) {
  return (
    <group>
      <PinRow count={pins} spacing={ROW.spacing} z={ROW.z} base={ROW.base} length={ROW.length} />
      {/* Encoder body. */}
      <RoundedBox
        args={[20, 12, 20]}
        radius={1.6}
        smoothness={3}
        position={[0, 8, 0]}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial color="#a7b0ba" roughness={0.34} metalness={0.72} clearcoat={0.25} />
      </RoundedBox>
      {/* Shaft. */}
      <mesh position={[0, 16.5, 0]} castShadow>
        <cylinderGeometry args={[2.6, 2.6, 5, 24]} />
        <meshPhysicalMaterial color="#d5dbe3" roughness={0.24} metalness={0.92} clearcoat={0.35} />
      </mesh>
      <group rotation={[0, angle, 0]}>
        {/* Knob, faceted so the rim catches light like a real knurl. Two bright
            edge rings make the dark body readable against dark PCBs. */}
        <mesh position={[0, 22, 0]} castShadow>
          <cylinderGeometry args={[9.4, 9.8, 6.4, 36]} />
          <meshPhysicalMaterial color="#1f2937" roughness={0.5} clearcoat={0.45} clearcoatRoughness={0.35} />
        </mesh>
        {[19.2, 24.8].map((y) => (
          <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[9.55, 0.32, 8, 40]} />
            <meshStandardMaterial color="#475569" roughness={0.4} metalness={0.5} />
          </mesh>
        ))}
        {/* Position indicator. */}
        <mesh position={[0, 25.35, 3.2]}>
          <boxGeometry args={[1.4, 0.25, 6]} />
          <meshStandardMaterial color="#f8fafc" emissive="#e2e8f0" emissiveIntensity={0.35} roughness={0.4} />
        </mesh>
      </group>
    </group>
  );
}
