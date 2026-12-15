import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  omit,
  onCleanup,
  Show,
  type ParentProps,
} from 'solid-js';
import type { JSX } from '@solidjs/web';
import { createDisplacementMap, supportsRefraction } from '../engine/liquidGlass';
import { useLiquidUiEnabled, useLiquidUiPreferences } from '../engine/liquidUiPrefs';

export type LiquidGlassProps = ParentProps<
  Omit<JSX.HTMLAttributes<HTMLDivElement>, 'children' | 'style'> & {
    radius?: number;
    bevelDepth?: number;
    aberration?: number;
    refraction?: number;
    blur?: number;
    opacity?: number;
    style?: JSX.CSSProperties;
  }
>;

type DisplacementMap = {
  url: string;
  revoke: () => void;
  width: number;
  height: number;
  version: number;
};

const channelMatrix = {
  red: '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0',
  green: '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0',
  blue: '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0',
};

const tint = (percent: number) => `color-mix(in srgb, var(--background) ${percent}%, transparent)`;

export function LiquidGlass(props: LiquidGlassProps) {
  const rest = omit(
    props,
    'children',
    'class',
    'radius',
    'bevelDepth',
    'aberration',
    'refraction',
    'blur',
    'opacity',
    'style',
  );

  const liquidEnabled = useLiquidUiEnabled();
  const prefs = useLiquidUiPreferences();

  const radius = () => props.radius ?? 24;
  const bevelDepth = () => props.bevelDepth ?? 24;
  const aberration = () => props.aberration ?? 6;
  const refractionAmount = () => props.refraction ?? prefs().refraction;
  const blurAmount = () => props.blur ?? prefs().blur;
  const opacityAmount = () => props.opacity ?? prefs().opacity;

  const id = createUniqueId().replace(/[^\w-]/g, '');
  const refracts = supportsRefraction();
  const live = createMemo(() => liquidEnabled() && refracts);

  let root: HTMLDivElement | undefined;
  let current: DisplacementMap | null = null;
  const [size, setSize] = createSignal({ width: 0, height: 0 });
  const [map, setMap] = createSignal<DisplacementMap | null>(null);

  createEffect(live, (isLive) => {
    if (!root || !isLive || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const box = entry.borderBoxSize?.[0];
      setSize({
        width: Math.round(box?.inlineSize ?? entry.contentRect.width),
        height: Math.round(box?.blockSize ?? entry.contentRect.height),
      });
    });
    observer.observe(root);
    return () => observer.disconnect();
  });

  createEffect(
    () => ({
      live: live(),
      size: size(),
      radius: radius(),
      bevelDepth: bevelDepth(),
    }),
    ({ live, size, radius, bevelDepth }) => {
      if (!live || size.width <= 1 || size.height <= 1) return;
      let cancelled = false;
      void createDisplacementMap({
        width: size.width,
        height: size.height,
        radius: Math.min(radius, size.width / 2, size.height / 2),
        bevelDepth: Math.min(bevelDepth, Math.min(size.width, size.height) / 2),
        dpr: Math.min(window.devicePixelRatio || 1, 1.5),
      })
        .then(({ url, revoke }) => {
          if (cancelled) {
            revoke();
            return;
          }
          if (current) current.revoke();
          current = { url, revoke, ...size, version: (current?.version ?? 0) + 1 };
          setMap(current);
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    },
  );

  createEffect(live, (isLive) => {
    if (isLive) return;
    if (current) current.revoke();
    current = null;
    setMap(null);
  });

  onCleanup(() => {
    if (current) current.revoke();
  });

  const scale = () => Math.round(refractionAmount() * 1.05);
  const filterSpec = createMemo(() => {
    const activeMap = map();
    if (!activeMap || !live()) return null;
    return {
      id: `lg-${id}-${activeMap.version}-${scale()}-${aberration()}-${blurAmount()}`,
      map: activeMap,
      scale: scale(),
      aberration: aberration(),
      frost: blurAmount() / 8,
    };
  });

  const material = createMemo((): JSX.CSSProperties => {
    if (!liquidEnabled()) {
      return {
        background: 'var(--surface-raised)',
        'backdrop-filter': 'none',
      };
    }
    const filter = filterSpec();
    if (filter) {
      return {
        background: tint(Math.round(opacityAmount() * 0.65)),
        'backdrop-filter': `url(#${filter.id}) blur(0.25px) saturate(1.4) brightness(1.03)`,
      };
    }
    return {
      background: tint(opacityAmount()),
      'backdrop-filter': `blur(${blurAmount()}px) saturate(1.35)`,
    };
  });

  return (
    <div
      {...rest}
      ref={(el) => {
        root = el;
      }}
      class={['liquid-refract relative overflow-hidden', props.class]}
      style={{
        'border-radius': `${radius()}px`,
        ...material(),
        '-webkit-backdrop-filter': material()['backdrop-filter'],
        ...props.style,
      }}
    >
      <Show when={filterSpec()} keyed>
        {(filter) => <RefractionFilter {...filter} />}
      </Show>
      {props.children}
    </div>
  );
}

function RefractionFilter(props: {
  id: string;
  map: DisplacementMap;
  scale: number;
  aberration: number;
  frost: number;
}) {
  const pad = Math.ceil(props.scale + props.aberration + 4);
  const px = (pad / Math.max(1, props.map.width)) * 100;
  const py = (pad / Math.max(1, props.map.height)) * 100;

  const displace = (amount: number, result: string) => (
    <feDisplacementMap
      in="SourceGraphic"
      in2="map"
      scale={amount}
      xChannelSelector="R"
      yChannelSelector="G"
      result={result}
    />
  );

  const channel = (input: string, color: keyof typeof channelMatrix) => (
    <feColorMatrix in={input} type="matrix" values={channelMatrix[color]} result={color} />
  );

  return (
    <svg
      aria-hidden="true"
      width="0"
      height="0"
      class="pointer-events-none absolute size-0 overflow-hidden"
    >
      <filter
        id={props.id}
        color-interpolation-filters="sRGB"
        x={`-${px.toFixed(3)}%`}
        y={`-${py.toFixed(3)}%`}
        width={`${(100 + 2 * px).toFixed(3)}%`}
        height={`${(100 + 2 * py).toFixed(3)}%`}
      >
        <feImage
          href={props.map.url}
          x="0"
          y="0"
          width={props.map.width}
          height={props.map.height}
          result="map"
          preserveAspectRatio="none"
        />
        <Show when={props.aberration > 0} fallback={displace(props.scale, 'rgb')}>
          {displace(props.scale + props.aberration, 'dispR')}
          {channel('dispR', 'red')}
          {displace(props.scale, 'dispG')}
          {channel('dispG', 'green')}
          {displace(Math.max(0, props.scale - props.aberration), 'dispB')}
          {channel('dispB', 'blue')}
          <feBlend in="red" in2="green" mode="screen" result="rg" />
          <feBlend in="rg" in2="blue" mode="screen" result="rgb" />
        </Show>
        <feGaussianBlur in="rgb" stdDeviation={props.frost} />
      </filter>
    </svg>
  );
}
