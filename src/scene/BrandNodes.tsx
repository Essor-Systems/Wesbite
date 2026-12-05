import { useEffect, useMemo } from 'react';
import { SOFTWARE_NODES, type SoftwareNode } from '../engine/leakageEngine';
import { createBrandPillTexture } from './textures';
import type { ResponsiveSceneLayout } from './layout';
import type { ThemeMode } from '../engine/scrollStore';

interface BrandPillProps {
  node: SoftwareNode;
  theme: ThemeMode;
  position: readonly [number, number, number];
  width: number;
  height: number;
}

function BrandPill({ node, theme, position, width, height }: BrandPillProps) {
  const handle = useMemo(() => createBrandPillTexture(node, theme), [node, theme]);

  useEffect(() => {
    return () => {
      handle.dispose();
    };
  }, [handle]);

  return (
    <mesh position={[position[0], position[1], position[2] + 0.08]}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={handle.texture} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

export function BrandNodes({ theme, layout }: { theme: ThemeMode; layout: ResponsiveSceneLayout }) {
  return (
    <group>
      {SOFTWARE_NODES.map((node) => {
        const pos = layout.positions[node.id] ?? [0, 0, -1.5];
        return (
          <BrandPill
            key={node.id}
            node={node}
            theme={theme}
            position={pos}
            width={layout.pillWidth}
            height={layout.pillHeight}
          />
        );
      })}
    </group>
  );
}
