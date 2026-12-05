import { createEffect, omit, type ParentProps } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { Button as UiButton } from '@ui-sdk/solid/button';
import { Toggle as UiToggle } from '@ui-sdk/solid/toggle';
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from '@ui-sdk/solid/slider';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

const baseBtn =
  'inline-flex items-center justify-center gap-2 rounded-full border font-medium leading-tight no-underline whitespace-nowrap select-none cursor-pointer transition-[color,background-color,border-color,transform] duration-150 ease-spring active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed';

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-primary-foreground border-primary hover:opacity-90',
  secondary: 'bg-surface-raised text-foreground border-border hover:border-border-strong',
  ghost:
    'bg-transparent text-foreground-soft border-transparent hover:text-foreground hover:bg-surface',
};

const sizes: Record<ButtonSize, string> = {
  sm: 'min-h-8 px-3.5 text-xs',
  md: 'min-h-10 px-4.5 text-sm',
  lg: 'min-h-11 px-6 text-sm',
};

export type ButtonProps = ParentProps<
  Omit<JSX.ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'type' | 'style'> & {
    type?: 'button' | 'submit' | 'reset';
    style?: string | JSX.CSSProperties;
    variant?: ButtonVariant;
    size?: ButtonSize;
  }
>;

export function Button(props: ButtonProps) {
  const rest = omit(props, 'variant', 'size', 'class', 'disabled', 'type', 'children');
  return (
    <UiButton
      type={props.type ?? 'button'}
      disabled={Boolean(props.disabled)}
      {...rest}
      class={[
        baseBtn,
        variants[props.variant ?? 'secondary'],
        sizes[props.size ?? 'md'],
        props.class,
      ]}
    >
      {props.children}
    </UiButton>
  );
}

export interface RangeSliderProps {
  id?: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}

export function RangeSlider(props: RangeSliderProps) {
  let thumbEl: HTMLDivElement | undefined;

  createEffect(
    () => props.value,
    (value) => {
      thumbEl?.querySelector('input')?.setAttribute('value', String(value));
    },
  );

  return (
    <Slider
      class="my-1 flex w-full flex-col"
      value={props.value}
      min={props.min}
      max={props.max}
      step={props.step}
      onValueChange={(next) => {
        if (typeof next === 'number') props.onChange(next);
      }}
    >
      <SliderControl class="relative flex min-h-10 cursor-pointer touch-none items-center select-none sm:min-h-7">
        <SliderTrack class="relative h-1.5 w-full rounded-full border border-border bg-background">
          <SliderIndicator class="h-full rounded-full bg-primary" />
          <SliderThumb
            ref={(el) => {
              thumbEl = el;
            }}
            id={props.id}
            aria-label={props.label}
            class="size-5 cursor-grab rounded-full border-[1.5px] border-primary bg-surface-raised shadow-sm transition-transform duration-150 ease-spring data-[dragging]:scale-110 data-[dragging]:cursor-grabbing sm:size-4"
          />
        </SliderTrack>
      </SliderControl>
    </Slider>
  );
}

export interface StackToggleProps {
  pressed: boolean;
  label: string;
  dotColor: string;
  onPressedChange: (pressed: boolean) => void;
}

export function StackToggle(props: StackToggleProps) {
  return (
    <UiToggle
      pressed={props.pressed}
      onPressedChange={props.onPressedChange}
      class={[
        'inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors duration-150 select-none sm:min-h-0 sm:px-3',
        props.pressed
          ? 'border-border-strong bg-surface-raised text-foreground shadow-xs'
          : 'border-border-subtle bg-background text-muted hover:border-border hover:text-foreground-soft',
      ]}
    >
      <span
        class="h-1.5 w-1.5 rounded-full"
        style={{ background: props.dotColor, opacity: props.pressed ? '1' : '0.45' }}
      />
      <span>{props.label}</span>
    </UiToggle>
  );
}
