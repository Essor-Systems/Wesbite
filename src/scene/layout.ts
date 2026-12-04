import * as THREE from 'three';
import { DATA_LINKS } from '../engine/leakageEngine';
import { SCENE_PLANE_Z } from '../engine/scrollStore';

export interface ResponsiveSceneLayout {
  isMobile: boolean;
  pillWidth: number;
  pillHeight: number;
  glyphScale: number;
  wireRadius: number;
  positions: Record<string, readonly [number, number, number]>;
  wires: StraightWire[];
}

export interface StraightWire {
  id: string;
  start: THREE.Vector3;
  end: THREE.Vector3;
  length: number;
  midpoint: THREE.Vector3;
  quaternion: THREE.Quaternion;
}

const UP = new THREE.Vector3(0, 1, 0);

// Desktop wide-ring layout (aspect >= 0.85)
const DESKTOP_POSITIONS: Record<string, readonly [number, number, number]> = {
  stripe: [-5.6, 2.35, SCENE_PLANE_Z],
  shopify: [-2.6, 3.45, SCENE_PLANE_Z],
  fedex: [0.0, 3.7, SCENE_PLANE_Z],
  netsuite: [2.7, 3.45, SCENE_PLANE_Z],
  sap: [5.6, 2.35, SCENE_PLANE_Z],
  chronopost: [-6.1, -0.35, SCENE_PLANE_Z],
  dhl: [6.1, -0.35, SCENE_PLANE_Z],
  shipbob: [-4.5, -2.75, SCENE_PLANE_Z],
  quickbooks: [0.0, -3.25, SCENE_PLANE_Z],
  xero: [4.5, -2.75, SCENE_PLANE_Z],
};

// Mobile portrait links: crisp top canopy + left/right framing rails + bottom foundation
const MOBILE_LINKS: readonly { id: string; from: string; to: string }[] = [
  // Upper canopy
  { id: 'm-stripe-shopify', from: 'stripe', to: 'shopify' },
  { id: 'm-shopify-sap', from: 'shopify', to: 'sap' },
  { id: 'm-stripe-fedex', from: 'stripe', to: 'fedex' },
  { id: 'm-fedex-netsuite', from: 'fedex', to: 'netsuite' },
  { id: 'm-netsuite-sap', from: 'netsuite', to: 'sap' },
  // Left & right vertical framing rails flanking the hero text
  { id: 'm-stripe-chronopost', from: 'stripe', to: 'chronopost' },
  { id: 'm-sap-dhl', from: 'sap', to: 'dhl' },
  // Lower foundation
  { id: 'm-chronopost-shipbob', from: 'chronopost', to: 'shipbob' },
  { id: 'm-shipbob-quickbooks', from: 'shipbob', to: 'quickbooks' },
  { id: 'm-quickbooks-xero', from: 'quickbooks', to: 'xero' },
  { id: 'm-xero-dhl', from: 'xero', to: 'dhl' },
  { id: 'm-chronopost-dhl', from: 'chronopost', to: 'dhl' },
];

function createWiresFromPositions(
  links: readonly { id: string; from: string; to: string }[],
  positions: Record<string, readonly [number, number, number]>,
): StraightWire[] {
  return links.map((link) => {
    const a = positions[link.from] ?? [0, 0, SCENE_PLANE_Z];
    const b = positions[link.to] ?? [0, 0, SCENE_PLANE_Z];
    const start = new THREE.Vector3(a[0], a[1], SCENE_PLANE_Z - 0.06);
    const end = new THREE.Vector3(b[0], b[1], SCENE_PLANE_Z - 0.06);
    const dir = end.clone().sub(start);
    const length = dir.length();
    const midpoint = start.clone().add(end).multiplyScalar(0.5);
    const quaternion = new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize());

    return {
      id: link.id,
      start,
      end,
      length,
      midpoint,
      quaternion,
    };
  });
}

/**
 * Builds a responsive 3D pill & straight-wire topology tailored to the live
 * viewport width & height at SCENE_PLANE_Z.
 *
 * - On desktop/landscape: wide perimeter constellation around the hero.
 * - On mobile portrait: upper 5-pill canopy + crisp left/right edge rails +
 *   lower 5-pill foundation framing the hero headline with zero clipping.
 */
export function buildResponsiveLayout(
  viewportWidth: number,
  viewportHeight: number,
): ResponsiveSceneLayout {
  const aspect = viewportWidth / Math.max(0.01, viewportHeight);
  const isMobile = aspect < 0.85;

  if (!isMobile) {
    // Smoothly scale desktop coordinates if window is a narrower laptop/tablet
    const scaleX = Math.min(1, (viewportWidth * 0.44) / 6.1);
    const positions: Record<string, readonly [number, number, number]> = {};
    for (const [id, [x, y, z]] of Object.entries(DESKTOP_POSITIONS)) {
      positions[id] = [x * scaleX, y, z];
    }

    const pillWidth = Math.max(1.65, Math.min(2.25, 2.25 * scaleX));
    const pillHeight = pillWidth * (0.68 / 2.25);

    return {
      isMobile: false,
      pillWidth,
      pillHeight,
      glyphScale: 0.34,
      wireRadius: 0.011,
      positions,
      wires: createWiresFromPositions(DATA_LINKS, positions),
    };
  }

  // Portrait mobile: compute exact safe X/Y bounds inside the phone viewport
  const halfW = viewportWidth / 2;
  const halfH = viewportHeight / 2;

  const pillWidth = Math.max(1.22, Math.min(1.68, viewportWidth * 0.305));
  const pillHeight = pillWidth * (0.68 / 2.25);

  const outerX = Math.max(0.95, halfW - pillWidth * 0.56);
  const innerX = outerX * 0.54;

  // Keep top canopy cleanly below the floating navbar and above hero headline
  const topRow1 = halfH * 0.67;
  const topRow2 = halfH * 0.47;

  // Keep bottom foundation cleanly below the hero CTA
  const botRow1 = -halfH * 0.53;
  const botRow2 = -halfH * 0.74;

  const positions: Record<string, readonly [number, number, number]> = {
    // Upper canopy (5 pills)
    stripe: [-outerX, topRow1, SCENE_PLANE_Z],
    shopify: [0, topRow1 + halfH * 0.05, SCENE_PLANE_Z],
    sap: [outerX, topRow1, SCENE_PLANE_Z],
    fedex: [-innerX, topRow2, SCENE_PLANE_Z],
    netsuite: [innerX, topRow2, SCENE_PLANE_Z],
    // Lower foundation (5 pills)
    chronopost: [-outerX, botRow1, SCENE_PLANE_Z],
    dhl: [outerX, botRow1, SCENE_PLANE_Z],
    shipbob: [-innerX, botRow2, SCENE_PLANE_Z],
    quickbooks: [0, botRow2 - halfH * 0.08, SCENE_PLANE_Z],
    xero: [innerX, botRow2, SCENE_PLANE_Z],
  };

  return {
    isMobile: true,
    pillWidth,
    pillHeight,
    glyphScale: Math.max(0.24, Math.min(0.3, viewportWidth * 0.058)),
    wireRadius: 0.009,
    positions,
    wires: createWiresFromPositions(MOBILE_LINKS, positions),
  };
}
