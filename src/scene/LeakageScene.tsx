import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { BrandNodes } from './BrandNodes';
import { TrackingLines } from './TrackingLines';
import { LostCoins } from './LostCoins';
import { buildResponsiveLayout } from './layout';
import type { CurrencySymbol } from '../engine/locale';
import {
  CAMERA_FOV,
  CAMERA_Z,
  PARALLAX_FACTOR,
  SCENE_PLANE_Z,
  getVisibleWorldHeight,
  scrollState,
  subscribeCurrencySymbol,
  subscribeTheme,
  triggerTapImpulse,
  type ThemeMode,
} from '../engine/scrollStore';

/**
 * Pure vertical parallax camera with subtle mobile tilt depth.
 * Scrolls smoothly at 44% of frontend speed across desktop and mobile.
 */
function ParallaxCameraRig() {
  const { camera } = useThree();
  const smoothedTilt = useRef({ x: 0, y: 0 });

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const liveScrollY = Math.max(0, Math.min(scrollState.maxScroll, window.scrollY));
    scrollState.scrollY = liveScrollY;

    smoothedTilt.current.x = THREE.MathUtils.lerp(
      smoothedTilt.current.x,
      scrollState.tiltX,
      1 - Math.exp(-6 * dt),
    );
    smoothedTilt.current.y = THREE.MathUtils.lerp(
      smoothedTilt.current.y,
      scrollState.tiltY,
      1 - Math.exp(-6 * dt),
    );

    const visH = getVisibleWorldHeight();
    const vh = Math.max(1, scrollState.viewportHeight);
    const camY = -(liveScrollY / vh) * visH * PARALLAX_FACTOR;

    camera.position.set(
      smoothedTilt.current.x * 0.24,
      camY + smoothedTilt.current.y * 0.14,
      CAMERA_Z,
    );
    camera.lookAt(0, camY, SCENE_PLANE_Z);
  });

  return null;
}

/**
 * Computes exact frustum dimensions at SCENE_PLANE_Z whenever the viewport
 * resizes or rotates, keeping all 10 pills and straight wires framed cleanly.
 */
function ResponsiveStage({
  theme,
  currencySymbol,
}: {
  theme: ThemeMode;
  currencySymbol: CurrencySymbol;
}) {
  const { size, camera } = useThree();
  const getCurrentViewport = useThree((s) => s.viewport.getCurrentViewport);

  const layout = useMemo(() => {
    const vp = getCurrentViewport(camera, new THREE.Vector3(0, 0, SCENE_PLANE_Z));
    return buildResponsiveLayout(vp.width, vp.height);
    // Recompute whenever canvas pixel dimensions change (resize / orientation change)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.width, size.height, camera, getCurrentViewport]);

  return (
    <>
      <TrackingLines theme={theme} layout={layout} />
      <BrandNodes theme={theme} layout={layout} />
      <LostCoins theme={theme} currencySymbol={currencySymbol} layout={layout} />
    </>
  );
}

export function LeakageScene() {
  const [theme, setTheme] = useState<ThemeMode>(() => scrollState.theme);
  const [currencySymbol, setCurrencySymbol] = useState<CurrencySymbol>(
    () => scrollState.currencySymbol,
  );

  useEffect(() => {
    const unsubTheme = subscribeTheme(setTheme);
    const unsubCurrency = subscribeCurrencySymbol(setCurrencySymbol);

    const syncMetrics = () => {
      // Use documentElement.clientHeight to stay steady when mobile browser chrome shows/hides
      const vh = window.visualViewport?.height || window.innerHeight;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);

      scrollState.viewportHeight = vh;
      scrollState.maxScroll = maxScroll;
      scrollState.scrollY = Math.max(0, Math.min(maxScroll, window.scrollY));
    };

    const handleScroll = () => {
      scrollState.scrollY = Math.max(0, Math.min(scrollState.maxScroll, window.scrollY));
    };

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('a, button, input, select, textarea, label, [role="dialog"]')) {
        return;
      }
      triggerTapImpulse(e.clientX, e.clientY);
    };

    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (typeof e.gamma === 'number' && typeof e.beta === 'number') {
        scrollState.tiltX = Math.max(-1, Math.min(1, e.gamma / 30));
        scrollState.tiltY = Math.max(-1, Math.min(1, (e.beta - 45) / 35));
      }
    };

    syncMetrics();

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', syncMetrics, { passive: true });
    window.addEventListener('orientationchange', syncMetrics, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('deviceorientation', handleOrientation, { passive: true });

    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(syncMetrics);
      ro.observe(document.documentElement);
    }

    return () => {
      unsubTheme();
      unsubCurrency();
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', syncMetrics);
      window.removeEventListener('orientationchange', syncMetrics);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('deviceorientation', handleOrientation);
      ro?.disconnect();
    };
  }, []);

  const bgColor = theme === 'dark' ? '#000000' : '#ffffff';

  return (
    <div className="pointer-events-none fixed inset-0 z-0 h-lvh w-full" aria-hidden="true">
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [0, 0, CAMERA_Z], fov: CAMERA_FOV, near: 0.1, far: 100 }}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: 'high-performance',
        }}
      >
        <color attach="background" args={[bgColor]} />

        <ParallaxCameraRig />
        <ResponsiveStage theme={theme} currencySymbol={currencySymbol} />
      </Canvas>
    </div>
  );
}
