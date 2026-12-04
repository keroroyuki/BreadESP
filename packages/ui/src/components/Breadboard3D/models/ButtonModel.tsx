// 3D model: 6×6 mm tactile push button — dark plastic housing, light round cap
// and four legs at the corners. The cap is what makes it readable as "press me".
import { RoundedBox } from '@react-three/drei';
import { Leg } from './shared';

import type { PartModelProps } from './types';

export function ButtonModel({ pressed = false }: Partial<PartModelProps>) {
  const travel = pressed ? 1.3 : 0;
  return (
    <group>
      {[-9, 9].map((x) =>
        [-9, 9].map((z) => <Leg key={`${x}:${z}`} x={x} z={z} from={3} to={0} r={0.8} />),
      )}
      {/* Housing. */}
      <RoundedBox
        args={[22, 9, 22]}
        radius={1.8}
        smoothness={3}
        position={[0, 7.5, 0]}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial color="#232830" roughness={0.58} clearcoat={0.2} clearcoatRoughness={0.5} />
      </RoundedBox>
      {/* Stamped steel cover plate, as used on common 6×6 tactile switches. */}
      <RoundedBox args={[19, 0.7, 19]} radius={0.5} smoothness={2} position={[0, 12.25, 0]} castShadow>
        <meshPhysicalMaterial color="#c9d0d8" roughness={0.3} metalness={0.9} clearcoat={0.25} />
      </RoundedBox>
      {/* Actuator cap, slightly narrower at the top so it reads as a dome-less
          button rather than a cylinder. */}
      <mesh position={[0, 13.4 - travel, 0]} castShadow>
        <cylinderGeometry args={[7.2, 7.8, 3.4, 40]} />
        <meshPhysicalMaterial color="#f1f5f9" roughness={0.36} clearcoat={0.55} clearcoatRoughness={0.3} />
      </mesh>
      <mesh position={[0, 15.2 - travel, 0]}>
        <cylinderGeometry args={[6.3, 6.3, 0.6, 40]} />
        <meshPhysicalMaterial color="#ffffff" roughness={0.28} clearcoat={0.7} clearcoatRoughness={0.2} />
      </mesh>
    </group>
  );
}
