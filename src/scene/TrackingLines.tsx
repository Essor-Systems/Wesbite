import type { ResponsiveSceneLayout } from './layout';
import type { ThemeMode } from '../engine/scrollStore';

export function TrackingLines({
  theme,
  layout,
}: {
  theme: ThemeMode;
  layout: ResponsiveSceneLayout;
}) {
  const wireColor = theme === 'dark' ? '#FFFFFF' : '#141414';

  return (
    <group>
      {layout.wires.map((wire) => (
        <mesh key={wire.id} position={wire.midpoint} quaternion={wire.quaternion}>
          <cylinderGeometry args={[layout.wireRadius, layout.wireRadius, wire.length, 6]} />
          <meshBasicMaterial
            color={wireColor}
            transparent
            opacity={theme === 'dark' ? 0.24 : 0.2}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
}
