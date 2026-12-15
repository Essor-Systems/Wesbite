import { Check, ChevronDown, Globe, Search } from '@lucide/solid';
import type { CountryCode } from 'libphonenumber-js/min';
import { For, Show, createEffect, createMemo, createSignal } from 'solid-js';
import {
  applyCountryToPhoneInput,
  detectCountryFromPhoneInput,
  getPhonePlaceholder,
  normalizeSearchText,
  type PhoneCountry,
} from '../engine/countries';

export interface PhoneInputProps {
  id: string;
  name?: string;
  value: string;
  country: CountryCode;
  countries: ReadonlyArray<PhoneCountry>;
  countryAriaLabel: string;
  searchPlaceholder: string;
  noResultsLabel: string;
  onValueChange: (value: string) => void;
  onCountryChange: (country: CountryCode) => void;
}

export function PhoneInput(props: PhoneInputProps) {
  const [open, setOpen] = createSignal(false);
  const [query, setQuery] = createSignal('');
  const [activeIndex, setActiveIndex] = createSignal(0);

  let containerEl: HTMLDivElement | undefined;
  let triggerEl: HTMLButtonElement | undefined;
  let searchEl: HTMLInputElement | undefined;
  let phoneEl: HTMLInputElement | undefined;

  const detectedCountry = createMemo(() => detectCountryFromPhoneInput(props.value, props.country));

  const selectedCountry = createMemo(() => {
    const code = detectedCountry();
    if (!code) return null;
    return props.countries.find((item) => item.code === code) ?? null;
  });

  const filteredCountries = createMemo(() => {
    const normalized = normalizeSearchText(query());
    if (!normalized) return props.countries;
    const strippedPlus = normalized.startsWith('+') ? normalized.slice(1) : normalized;
    return props.countries.filter(
      (country) =>
        country.searchText.includes(normalized) ||
        (strippedPlus.length > 0 && country.callingCode.startsWith(strippedPlus)),
    );
  });

  createEffect(
    () => open(),
    (isOpen) => {
      if (!isOpen) return;
      setQuery('');
      setActiveIndex(0);
      queueMicrotask(() => searchEl?.focus());

      const handlePointerDown = (event: PointerEvent) => {
        if (containerEl && !containerEl.contains(event.target as Node)) {
          setOpen(false);
        }
      };

      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          setOpen(false);
          triggerEl?.focus();
        }
      };

      document.addEventListener('pointerdown', handlePointerDown);
      document.addEventListener('keydown', handleKeyDown);
      return () => {
        document.removeEventListener('pointerdown', handlePointerDown);
        document.removeEventListener('keydown', handleKeyDown);
      };
    },
  );

  createEffect(
    () => filteredCountries().length,
    (len) => {
      if (activeIndex() >= len) {
        setActiveIndex(0);
      }
    },
  );

  function handlePhoneInput(nextValue: string) {
    props.onValueChange(nextValue);
    const inferred = detectCountryFromPhoneInput(nextValue, props.country);
    if (inferred && inferred !== props.country) {
      props.onCountryChange(inferred);
    }
  }

  function handleSelectCountry(country: PhoneCountry) {
    props.onCountryChange(country.code);
    const updatedValue = applyCountryToPhoneInput(props.value, country.code);
    props.onValueChange(updatedValue);
    setOpen(false);
    queueMicrotask(() => {
      if (!phoneEl) return;
      phoneEl.focus();
      const end = updatedValue.length;
      phoneEl.setSelectionRange(end, end);
    });
  }

  function handleSearchKeyDown(event: KeyboardEvent) {
    const list = filteredCountries();
    if (list.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((idx) => (idx + 1) % list.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((idx) => (idx - 1 + list.length) % list.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const picked = list[activeIndex()] ?? list[0];
      if (picked) {
        handleSelectCountry(picked);
      }
    }
  }

  return (
    <div
      ref={(el) => {
        containerEl = el;
      }}
      class="relative"
    >
      <div class="flex w-full items-center rounded-xl border border-border bg-background transition-colors focus-within:border-border-strong">
        <button
          ref={(el) => {
            triggerEl = el;
          }}
          type="button"
          aria-label={props.countryAriaLabel}
          aria-haspopup="listbox"
          aria-expanded={open() ? 'true' : 'false'}
          onClick={() => setOpen((prev) => !prev)}
          class="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-l-xl border-r border-border-subtle px-3 py-2.5 text-foreground transition-colors hover:bg-surface/70"
        >
          <Show
            when={selectedCountry()}
            fallback={<Globe size={16} stroke-width={1.6} class="text-muted" aria-hidden="true" />}
          >
            {(current) => (
              <span class="text-base leading-none" aria-hidden="true">
                {current().flag}
              </span>
            )}
          </Show>
          <ChevronDown
            size={13}
            stroke-width={1.75}
            class={`text-muted transition-transform duration-150 ${open() ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>

        <input
          ref={(el) => {
            phoneEl = el;
          }}
          id={props.id}
          name={props.name ?? 'phone'}
          type="tel"
          maxlength={40}
          autocomplete="tel"
          inputmode="tel"
          value={props.value}
          onInput={(e) => handlePhoneInput(e.currentTarget.value)}
          placeholder={getPhonePlaceholder(detectedCountry())}
          class="min-w-0 flex-1 rounded-r-xl bg-transparent px-3.5 py-2.5 text-[16px] text-foreground placeholder:text-muted-faint outline-none sm:text-sm"
        />
      </div>

      <Show when={open()}>
        <div class="absolute top-full left-0 z-30 mt-1.5 w-full overflow-hidden rounded-2xl border border-border bg-surface-raised shadow-xl">
          <div class="flex items-center gap-2 border-b border-border-subtle px-3 py-2">
            <Search size={14} stroke-width={1.75} class="shrink-0 text-muted" aria-hidden="true" />
            <input
              ref={(el) => {
                searchEl = el;
              }}
              type="text"
              value={query()}
              onInput={(e) => {
                setQuery(e.currentTarget.value);
                setActiveIndex(0);
              }}
              onKeyDown={handleSearchKeyDown}
              placeholder={props.searchPlaceholder}
              class="w-full bg-transparent text-sm text-foreground placeholder:text-muted-faint outline-none"
            />
          </div>

          <div role="listbox" class="max-h-56 overflow-y-auto p-1">
            <Show
              when={filteredCountries().length > 0}
              fallback={
                <div class="px-3 py-4 text-center text-xs text-muted">{props.noResultsLabel}</div>
              }
            >
              <For each={filteredCountries()}>
                {(country, idx) => {
                  const isSelected = () => selectedCountry()?.code === country.code;
                  const isActive = () => activeIndex() === idx();
                  return (
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected() ? 'true' : 'false'}
                      onMouseEnter={() => setActiveIndex(idx())}
                      onClick={() => handleSelectCountry(country)}
                      class={[
                        'flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors',
                        isActive()
                          ? 'bg-surface text-foreground'
                          : 'text-foreground-soft hover:bg-surface/60 hover:text-foreground',
                      ]}
                    >
                      <span class="flex min-w-0 items-center gap-2.5">
                        <span class="shrink-0 text-base leading-none" aria-hidden="true">
                          {country.flag}
                        </span>
                        <span class="truncate font-medium">{country.name}</span>
                      </span>

                      <span class="flex shrink-0 items-center gap-2">
                        <span class="font-mono text-[11px] text-muted">+{country.callingCode}</span>
                        <Show when={isSelected()}>
                          <Check size={13} stroke-width={2} class="text-foreground" />
                        </Show>
                      </span>
                    </button>
                  );
                }}
              </For>
            </Show>
          </div>
        </div>
      </Show>
    </div>
  );
}
