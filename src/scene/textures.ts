import * as THREE from 'three';
import type { SoftwareNode } from '../engine/leakageEngine';
import type { CurrencySymbol } from '../engine/locale';
import type { ThemeMode } from '../engine/scrollStore';

const LOGO_URLS: Record<string, { readonly light: string; readonly dark: string }> = {
  stripe: { light: '/logos/stripe.png', dark: '/logos/stripe.png' },
  sap: { light: '/logos/sap.png', dark: '/logos/sap.png' },
  chronopost: { light: '/logos/chronopost.png', dark: '/logos/chronopost-dark.png' },
  dhl: { light: '/logos/dhl.png', dark: '/logos/dhl.png' },
  shopify: { light: '/logos/shopify.png', dark: '/logos/shopify-dark.png' },
  netsuite: { light: '/logos/netsuite.png', dark: '/logos/netsuite-dark.png' },
  shipbob: { light: '/logos/shipbob.png', dark: '/logos/shipbob-dark.png' },
  xero: { light: '/logos/xero.png', dark: '/logos/xero.png' },
  fedex: { light: '/logos/fedex.png', dark: '/logos/fedex-dark.png' },
  quickbooks: { light: '/logos/quickbooks.png', dark: '/logos/quickbooks-dark.png' },
};

const loadedImages = new Map<string, HTMLImageElement>();
const inflightImages = new Map<string, Promise<HTMLImageElement>>();

function loadLogoImage(url: string): Promise<HTMLImageElement> {
  const cached = loadedImages.get(url);
  if (cached) return Promise.resolve(cached);

  const pending = inflightImages.get(url);
  if (pending) return pending;

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      loadedImages.set(url, img);
      inflightImages.delete(url);
      resolve(img);
    };
    img.onerror = (err) => {
      inflightImages.delete(url);
      reject(err);
    };
    img.src = url;
  });

  inflightImages.set(url, promise);
  return promise;
}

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

function drawPillShell(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  theme: ThemeMode,
) {
  const isDark = theme === 'dark';
  const pillFill = isDark ? '#000000' : '#FFFFFF';
  const pillStroke = isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(0, 0, 0, 0.12)';
  const pad = 20;

  ctx.clearRect(0, 0, width, height);

  drawPillPath(ctx, pad, pad, width - pad * 2, height - pad * 2);
  ctx.fillStyle = pillFill;
  ctx.fill();

  drawPillPath(ctx, pad, pad, width - pad * 2, height - pad * 2);
  ctx.strokeStyle = pillStroke;
  ctx.lineWidth = 6;
  ctx.stroke();
}

function drawCenteredLogo(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  width: number,
  height: number,
) {
  const maxW = 680;
  const maxH = 136;
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (srcW <= 0 || srcH <= 0) return;

  const scale = Math.min(maxW / srcW, maxH / srcH);
  const drawW = srcW * scale;
  const drawH = srcH * scale;
  const dx = (width - drawW) / 2;
  const dy = (height - drawH) / 2;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, dx, dy, drawW, drawH);
}

export interface BrandPillTextureHandle {
  readonly texture: THREE.CanvasTexture;
  readonly dispose: () => void;
}

/**
 * Renders a high-resolution monochrome pill capsule containing the real brand logo PNG.
 * Adapts to light and dark browser themes.
 */
export function createBrandPillTexture(
  node: SoftwareNode,
  theme: ThemeMode,
): BrandPillTextureHandle {
  const width = 960;
  const height = 288;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  if (!ctx) {
    return {
      texture,
      dispose: () => texture.dispose(),
    };
  }

  drawPillShell(ctx, width, height, theme);

  let disposed = false;
  const entry = LOGO_URLS[node.id];
  const logoUrl = entry ? entry[theme] : null;

  if (logoUrl) {
    const cached = loadedImages.get(logoUrl);
    if (cached) {
      drawCenteredLogo(ctx, cached, width, height);
    } else {
      void loadLogoImage(logoUrl)
        .then((img) => {
          if (disposed) return;
          drawPillShell(ctx, width, height, theme);
          drawCenteredLogo(ctx, img, width, height);
          texture.needsUpdate = true;
        })
        .catch(() => {
          if (disposed) return;
          ctx.fillStyle = theme === 'dark' ? '#EDEDED' : '#141414';
          ctx.font = '700 84px "Geist Variable", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(node.name, width / 2, height / 2);
          texture.needsUpdate = true;
        });
    }
  } else {
    ctx.fillStyle = theme === 'dark' ? '#EDEDED' : '#141414';
    ctx.font = '700 84px "Geist Variable", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(node.name, width / 2, height / 2);
  }

  texture.needsUpdate = true;

  return {
    texture,
    dispose: () => {
      disposed = true;
      texture.dispose();
    },
  };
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
