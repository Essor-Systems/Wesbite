import * as THREE from 'three';
import type { SoftwareNode } from '../engine/leakageEngine';
import type { CurrencySymbol } from '../engine/locale';
import type { ThemeMode } from '../engine/scrollStore';

function drawPillPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const r = h / 2;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

/**
 * Renders a crisp, clean monochrome pill island containing each company logo.
 * Adapts smoothly to light and dark browser themes.
 */
export function createBrandPillTexture(node: SoftwareNode, theme: ThemeMode): THREE.CanvasTexture {
  const width = 480;
  const height = 144;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    return new THREE.CanvasTexture(canvas);
  }

  ctx.clearRect(0, 0, width, height);

  const isDark = theme === 'dark';
  const ink = isDark ? '#EDEDED' : '#141414';
  const pillFill = isDark ? '#000000' : '#FFFFFF';
  const pillStroke = isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(0, 0, 0, 0.12)';

  // Flat monochrome pill capsule body (no gradient shading)
  const pad = 10;
  drawPillPath(ctx, pad, pad, width - pad * 2, height - pad * 2);
  ctx.fillStyle = pillFill;
  ctx.fill();

  // Crisp hairline pill outline
  drawPillPath(ctx, pad, pad, width - pad * 2, height - pad * 2);
  ctx.strokeStyle = pillStroke;
  ctx.lineWidth = 3;
  ctx.stroke();

  const cy = height / 2;
  ctx.save();
  ctx.textBaseline = 'middle';

  switch (node.id) {
    case 'stripe': {
      ctx.fillStyle = isDark ? '#818CF8' : '#635BFF';
      ctx.font = '800 62px "Geist Variable", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('stripe', width / 2, cy);
      break;
    }

    case 'sap': {
      const x = 148;
      ctx.beginPath();
      ctx.moveTo(x, 38);
      ctx.lineTo(x + 184, 38);
      ctx.lineTo(x + 142, 106);
      ctx.lineTo(x, 106);
      ctx.closePath();
      ctx.fillStyle = '#0FAAFF';
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 42px "Geist Variable", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('SAP', x + 18, cy + 2);
      break;
    }

    case 'chronopost': {
      const mx = 92;
      ctx.beginPath();
      ctx.arc(mx, cy, 24, 0, Math.PI * 2);
      ctx.fillStyle = '#007CC3';
      ctx.fill();

      ctx.fillStyle = '#FFD100';
      ctx.beginPath();
      ctx.moveTo(mx - 15, cy - 4);
      ctx.lineTo(mx + 15, cy - 11);
      ctx.lineTo(mx + 11, cy - 1);
      ctx.lineTo(mx - 16, cy + 4);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(mx - 11, cy + 7);
      ctx.lineTo(mx + 12, cy + 2);
      ctx.lineTo(mx + 8, cy + 10);
      ctx.lineTo(mx - 12, cy + 14);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = ink;
      ctx.font = '700 44px "Geist Variable", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('chronopost', mx + 38, cy + 1);
      break;
    }

    case 'dhl': {
      ctx.fillStyle = '#FFCC00';
      ctx.fillRect(140, 42, 200, 60);

      ctx.fillStyle = '#D40511';
      ctx.font = 'italic 900 46px "Geist Variable", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DHL', width / 2, cy + 2);
      break;
    }

    case 'shopify': {
      const mx = 122;
      ctx.beginPath();
      ctx.moveTo(mx - 18, 54);
      ctx.lineTo(mx + 18, 51);
      ctx.lineTo(mx + 21, 98);
      ctx.lineTo(mx - 21, 100);
      ctx.closePath();
      ctx.fillStyle = '#5E8E3E';
      ctx.fill();

      ctx.strokeStyle = '#95BF47';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(mx, 52, 9, Math.PI, 0);
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'italic 800 26px "Geist Variable", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('S', mx, 78);

      ctx.fillStyle = ink;
      ctx.font = '700 46px "Geist Variable", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('shopify', mx + 34, cy + 1);
      break;
    }

    case 'netsuite': {
      ctx.fillStyle = '#EA580C';
      ctx.font = '700 17px "Geist Mono Variable", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('ORACLE', width / 2, cy - 22);

      ctx.fillStyle = ink;
      ctx.font = '700 42px "Geist Variable", system-ui, sans-serif';
      ctx.fillText('NetSuite', width / 2, cy + 14);
      break;
    }

    case 'shipbob': {
      const mx = 120;
      ctx.strokeStyle = isDark ? '#38BDF8' : '#0284C7';
      ctx.lineWidth = 4.5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(mx, 46);
      ctx.lineTo(mx + 22, 58);
      ctx.lineTo(mx + 22, 86);
      ctx.lineTo(mx, 98);
      ctx.lineTo(mx - 22, 86);
      ctx.lineTo(mx - 22, 58);
      ctx.closePath();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(mx - 22, 58);
      ctx.lineTo(mx, 70);
      ctx.lineTo(mx + 22, 58);
      ctx.moveTo(mx, 70);
      ctx.lineTo(mx, 98);
      ctx.stroke();

      ctx.fillStyle = ink;
      ctx.font = '700 46px "Geist Variable", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('ShipBob', mx + 36, cy + 1);
      break;
    }

    case 'xero': {
      const mx = 160;
      ctx.beginPath();
      ctx.arc(mx, cy, 25, 0, Math.PI * 2);
      ctx.fillStyle = '#13B5EA';
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 18px "Geist Variable", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('xero', mx, cy + 1);

      ctx.fillStyle = ink;
      ctx.font = '700 46px "Geist Variable", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('xero', mx + 38, cy + 1);
      break;
    }

    case 'fedex': {
      ctx.font = '900 58px "Geist Variable", system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillStyle = isDark ? '#A855F7' : '#4D148C';
      ctx.fillText('Fed', width / 2 + 18, cy + 2);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#FF6600';
      ctx.fillText('Ex', width / 2 + 18, cy + 2);
      break;
    }

    case 'quickbooks': {
      const mx = 92;
      ctx.beginPath();
      ctx.arc(mx, cy, 24, 0, Math.PI * 2);
      ctx.fillStyle = '#2CA01C';
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 24px "Geist Variable", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('qb', mx, cy + 1);

      ctx.fillStyle = ink;
      ctx.font = '700 42px "Geist Variable", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('quickbooks', mx + 36, cy + 1);
      break;
    }

    default: {
      ctx.fillStyle = ink;
      ctx.font = '700 44px "Geist Variable", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(node.name, width / 2, cy);
    }
  }

  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

export function createCurrencyGlyphTexture(
  theme: ThemeMode,
  symbol: CurrencySymbol,
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = theme === 'dark' ? '#FFFFFF' : '#141414';
    ctx.font = '500 176px "Geist Mono Variable", "Geist Variable", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(symbol, size / 2, size / 2 + 6);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}
