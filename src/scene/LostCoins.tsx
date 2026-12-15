import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { ResponsiveSceneLayout } from './layout';
import { createCurrencyGlyphTexture } from './textures';
import type { CurrencySymbol } from '../engine/locale';
import { SCENE_PLANE_Z, scrollState, type ThemeMode } from '../engine/scrollStore';

const ACTIVE_COUNT = 26;
const UNIFORM_WIRE_SPEED = 1.65;
const MOBILE_WIRE_SPEED = 1.25;
const GRAVITY = 5.4;
const MAX_FALL_SPEED = 7.4;
const FALL_DURATION = 1.85;
const BASE_DROP_CHANCE = 0.36;
const STOP_FALLING_SCROLL = 0.55;

interface ActiveEuro {
  mode: 'flowing' | 'falling';
  wireIndex: number;
  u: number;
  willDrop: boolean;
  dropU: number;
  x: number;
  y: number;
  vy: number;
  fallAge: number;
}

export function LostCoins({
  theme,
  currencySymbol,
  layout,
}: {
  theme: ThemeMode;
  currencySymbol: CurrencySymbol;
  layout: ResponsiveSceneLayout;
}) {
  const instancedRef = useRef<THREE.InstancedMesh>(null);
  const { camera } = useThree();

  const glyphMap = useMemo(
    () => createCurrencyGlyphTexture(theme, currencySymbol),
    [theme, currencySymbol],
  );

  useEffect(() => {
    return () => {
      glyphMap.dispose();
    };
  }, [glyphMap]);

  const activesRef = useRef<ActiveEuro[] | null>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tapWorld = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, delta) => {
    const mesh = instancedRef.current;
    const wires = layout.wires;
    if (!mesh || wires.length === 0) return;

    const glyphScale = layout.glyphScale;
    const wireSpeed = layout.isMobile ? MOBILE_WIRE_SPEED : UNIFORM_WIRE_SPEED;

    if (!activesRef.current) {
      activesRef.current = Array.from({ length: ACTIVE_COUNT }, (_, i) => {
        const wireIndex = i % wires.length;
        const u = Math.random();
        const willDrop = Math.random() < BASE_DROP_CHANCE;
        const dropU = 0.18 + Math.random() * 0.64;
        const w = wires[wireIndex]!;
        return {
          mode: 'flowing',
          wireIndex,
          u,
          willDrop,
          dropU,
          x: THREE.MathUtils.lerp(w.start.x, w.end.x, u),
          y: THREE.MathUtils.lerp(w.start.y, w.end.y, u),
          vy: 0,
          fallAge: 0,
        };
      });
    }

    const actives = activesRef.current;
    const dt = Math.min(delta, 0.05);
    const scrollProgress = Math.max(
      0,
      Math.min(1, scrollState.scrollY / Math.max(1, scrollState.maxScroll)),
    );

    const fallFactor = Math.max(0, 1 - scrollProgress / STOP_FALLING_SCROLL);
    const currentDropChance = BASE_DROP_CHANCE * fallFactor;

    // Handle tactile tap-to-drop impulse anywhere on the hero
    if (scrollState.tapImpulse && !scrollState.tapImpulse.consumed && fallFactor > 0.05) {
      const imp = scrollState.tapImpulse;
      imp.consumed = true;

      // Project NDC tap onto the SCENE_PLANE_Z plane
      tapWorld.set(imp.ndcX, imp.ndcY, 0.5).unproject(camera);
      const dir = tapWorld.sub(camera.position).normalize();
      const dist = (SCENE_PLANE_Z - camera.position.z) / Math.min(-0.001, dir.z);
      const hitX = camera.position.x + dir.x * dist;
      const hitY = camera.position.y + dir.y * dist;

      // Release up to 2 nearest flowing € signs cleanly under gravity
      let bestIdx1 = -1;
      let bestDist1 = Infinity;
      let bestIdx2 = -1;
      let bestDist2 = Infinity;

      for (let i = 0; i < ACTIVE_COUNT; i++) {
        const item = actives[i]!;
        if (item.mode !== 'flowing') continue;
        const d = Math.hypot(item.x - hitX, item.y - hitY);
        if (d < bestDist1) {
          bestDist2 = bestDist1;
          bestIdx2 = bestIdx1;
          bestDist1 = d;
          bestIdx1 = i;
        } else if (d < bestDist2) {
          bestDist2 = d;
          bestIdx2 = i;
        }
      }

      for (const idx of [bestIdx1, bestIdx2]) {
        if (idx >= 0) {
          const target = actives[idx]!;
          target.mode = 'falling';
          target.vy = -0.8;
          target.fallAge = 0;
        }
      }
    }

    const respawnOnWire = (item: ActiveEuro) => {
      item.mode = 'flowing';
      item.wireIndex = Math.floor(Math.random() * wires.length);
      item.u = 0;
      item.willDrop = Math.random() < currentDropChance;
      item.dropU = 0.18 + Math.random() * 0.64;
      item.vy = 0;
      item.fallAge = 0;
      const w = wires[item.wireIndex]!;
      item.x = w.start.x;
      item.y = w.start.y;
    };

    for (let i = 0; i < ACTIVE_COUNT; i++) {
      const item = actives[i]!;
      const wire = wires[item.wireIndex % wires.length]!;
      let visibleScale = glyphScale;

      if (item.mode === 'flowing') {
        const du = (wireSpeed * dt) / Math.max(0.2, wire.length);
        item.u += du;

        if (item.willDrop && fallFactor > 0.02 && item.u >= item.dropU) {
          item.u = item.dropU;
          item.x = THREE.MathUtils.lerp(wire.start.x, wire.end.x, item.u);
          item.y = THREE.MathUtils.lerp(wire.start.y, wire.end.y, item.u);
          item.mode = 'falling';
          item.vy = -0.5;
          item.fallAge = 0;
        } else if (item.u >= 1) {
          respawnOnWire(item);
        } else {
          item.x = THREE.MathUtils.lerp(wire.start.x, wire.end.x, item.u);
          item.y = THREE.MathUtils.lerp(wire.start.y, wire.end.y, item.u);
        }
      } else {
        item.fallAge += dt;
        item.vy = Math.max(-MAX_FALL_SPEED, item.vy - GRAVITY * dt);
        item.y += item.vy * dt;

        if (item.fallAge >= FALL_DURATION) {
          respawnOnWire(item);
          visibleScale = 0;
        } else if (item.fallAge > FALL_DURATION - 0.35) {
          const remaining = (FALL_DURATION - item.fallAge) / 0.35;
          visibleScale = glyphScale * Math.max(0, remaining);
        }
      }

      dummy.position.set(item.x, item.y, SCENE_PLANE_Z + 0.02);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(visibleScale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }

    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={instancedRef}
      args={[undefined, undefined, ACTIVE_COUNT]}
      frustumCulled={false}
    >
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial
        map={glyphMap}
        transparent
        opacity={theme === 'dark' ? 0.9 : 0.85}
        depthWrite={false}
        toneMapped={false}
      />
    </instancedMesh>
  );
}
