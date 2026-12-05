import { ArrowRight, PhoneCall } from '@lucide/solid';
import { Effect, Result } from 'effect';
import { For, Show, createEffect, createMemo, createSignal } from 'solid-js';
import { detectDefaultPhoneCountry, getPhoneCountries } from '../engine/countries';
import { useCurrency, useCurrencyFormatConfig, useLocale, useTranslations } from '../engine/i18n';
import {
  SOFTWARE_NODES,
  submitDemoRequest,
  type AuditSimulationResult,
  type DemoSubmissionErrorCode,
} from '../engine/leakageEngine';
import {
  CALLBACK_CHALLENGE_SECONDS,
  VOLUME_BANDS,
  type ContactConfirmation,
  type VolumeBand,
} from '../shared/contact';
import { AnimatedCounter } from './AnimatedCounter';
import { Button, RangeSlider, StackToggle } from './UiPrimitives';

interface VaultRecoveryAndDemoProps {
  monthlyOrders: () => number;
  onMonthlyOrdersChange: (value: number) => void;
  avgOrderValue: () => number;
  onAvgOrderValueChange: (value: number) => void;
  selectedTools: () => string[];
  onToggleTool: (id: string) => void;
  audit: () => AuditSimulationResult;
}

const newSubmissionId = () => crypto.randomUUID();

export function VaultRecoveryAndDemo(props: VaultRecoveryAndDemoProps) {
  const locale = useLocale();
  const currency = useCurrency();
  const t = useTranslations();
  const currencyFormat = useCurrencyFormatConfig();

  const defaultPhoneCountry = createMemo(() => detectDefaultPhoneCountry(locale(), currency()));
  const phoneCountries = createMemo(() => getPhoneCountries(locale(), defaultPhoneCountry()));

  const [fullName, setFullName] = createSignal('');
  const [workEmail, setWorkEmail] = createSignal('');
  const [phoneCountry, setPhoneCountry] = createSignal<string>(defaultPhoneCountry());
  const [phone, setPhone] = createSignal('');
  const [company, setCompany] = createSignal('');
  const [volumeBand, setVolumeBand] = createSignal<VolumeBand>(VOLUME_BANDS[1]);
  const [notes, setNotes] = createSignal('');
  const [website, setWebsite] = createSignal('');
  const [submissionId, setSubmissionId] = createSignal(newSubmissionId());
  const [submitting, setSubmitting] = createSignal(false);
  const [errorState, setErrorState] = createSignal<{
    code: string;
    fallbackMessage: string;
  } | null>(null);
  const [confirmation, setConfirmation] = createSignal<ContactConfirmation | null>(null);
  const [secondsLeft, setSecondsLeft] = createSignal(CALLBACK_CHALLENGE_SECONDS);

  const errorMessage = createMemo(() => {
    const err = errorState();
    if (!err) return null;
    const errors = t().errors;
    return err.code in errors ? errors[err.code as DemoSubmissionErrorCode] : err.fallbackMessage;
  });

  const selectedNames = createMemo(() => {
    const selectedSet = new Set(props.selectedTools());
    return SOFTWARE_NODES.filter((n) => selectedSet.has(n.id)).map((n) => n.name);
  });

  createEffect(
    () => confirmation(),
    (receipt) => {
      if (!receipt) return;
      setSecondsLeft(CALLBACK_CHALLENGE_SECONDS);
      const startedAt = Date.now();
      const id = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAt) / 1000);
        const remaining = Math.max(0, CALLBACK_CHALLENGE_SECONDS - elapsed);
        setSecondsLeft(remaining);
        if (remaining <= 0) {
          window.clearInterval(id);
        }
      }, 250);
      return () => window.clearInterval(id);
    },
  );

  async function handleSubmit(e: SubmitEvent) {
    e.preventDefault();
    if (submitting()) return;
    setErrorState(null);
    setSubmitting(true);

    const outcome = await Effect.runPromise(
      Effect.result(
        submitDemoRequest({
          fullName: fullName(),
          workEmail: workEmail(),
          phoneCountry: phoneCountry(),
          phone: phone(),
          company: company(),
          monthlyOrders: volumeBand(),
          stack: selectedNames().length > 0 ? selectedNames() : ['Stripe', 'SAP', 'Chronopost'],
          notes: notes(),
          submissionId: submissionId(),
          website: website(),
          estimatedAnnualLeakageUsd: props.audit().annualLeakageUsd,
          estimatedMonthlyOrders: props.monthlyOrders(),
          estimatedAvgOrderValue: props.avgOrderValue(),
        }),
      ),
    );

    setSubmitting(false);

    if (Result.isFailure(outcome)) {
      setErrorState({
        code: outcome.failure.code,
        fallbackMessage: outcome.failure.message,
      });
    } else {
      setConfirmation(outcome.success);
    }
  }

  function handleReset() {
    setConfirmation(null);
    setErrorState(null);
    setFullName('');
    setWorkEmail('');
    setPhone('');
    setCompany('');
    setNotes('');
    setWebsite('');
    setSubmissionId(newSubmissionId());
  }

  return (
    <section id="demo" class="relative z-10 px-4 pt-8 pb-20 sm:px-6 sm:pt-10 sm:pb-24">
      <div class="mx-auto max-w-5xl rounded-3xl border border-border bg-surface-raised p-5 sm:p-9">
        {/* Top summary band: core punchline + live total */}
        <div class="flex flex-col gap-4 border-b border-border-subtle pb-6 md:flex-row md:items-end md:justify-between md:pb-8">
          <div>
            <h2 class="text-2xl font-semibold tracking-tight text-foreground sm:text-4xl">
              {t().demo.title}
            </h2>
          </div>

          <div class="flex flex-col items-start gap-1.5 md:items-end md:gap-2">
            <div class="inline-flex items-baseline font-mono text-3xl font-semibold tracking-tight text-foreground sm:text-5xl">
              <AnimatedCounter
                value={props.audit().annualLeakageUsd}
                prefix={currencyFormat().prefix || undefined}
                suffix={currencyFormat().suffix || undefined}
                separator={currencyFormat().separator}
                decimalSeparator={currencyFormat().decimalSeparator}
                duration={0.55}
              />
              <span class="ml-1.5 text-base font-normal text-muted">{t().demo.perYear}</span>
            </div>
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-muted">
              <span class="inline-flex items-center gap-1">
                <AnimatedCounter
                  value={props.audit().monthlyLeakageUsd}
                  prefix={currencyFormat().prefix || undefined}
                  suffix={currencyFormat().suffix || undefined}
                  separator={currencyFormat().separator}
                  decimalSeparator={currencyFormat().decimalSeparator}
                  duration={0.5}
                />
                <span>{t().demo.perMonth}</span>
              </span>
              <span>·</span>
              <span class="inline-flex items-center gap-1">
                <AnimatedCounter
                  value={props.audit().centsPerOrder / 100}
                  decimals={2}
                  prefix={currencyFormat().prefix || undefined}
                  suffix={currencyFormat().suffix || undefined}
                  separator={currencyFormat().separator}
                  decimalSeparator={currencyFormat().decimalSeparator}
                  duration={0.45}
                />
                <span>{t().demo.perOrder}</span>
              </span>
            </div>
          </div>
        </div>

        {/* Unified 2-column body: estimator + 60-second callback challenge form */}
        <div class="mt-8 grid gap-10 lg:grid-cols-12">
          {/* Left: Interactive Estimator */}
          <div class="lg:col-span-6">
            <div class="space-y-5">
              <div>
                <div class="mb-1 flex items-center justify-between text-xs">
                  <span class="text-foreground-soft">{t().demo.monthlyOrdersLabel}</span>
                  <span class="inline-flex items-center gap-1 font-mono font-semibold text-foreground">
                    <AnimatedCounter
                      value={props.monthlyOrders()}
                      separator={currencyFormat().separator}
                      decimalSeparator={currencyFormat().decimalSeparator}
                      duration={0.4}
                    />
                    <span>{t().demo.perMonth}</span>
                  </span>
                </div>
                <RangeSlider
                  id="orders-slider"
                  label={t().demo.monthlyOrdersAria}
                  min={5000}
                  max={250000}
                  step={5000}
                  value={props.monthlyOrders()}
                  onChange={props.onMonthlyOrdersChange}
                />
              </div>

              <div>
                <div class="mb-1 flex items-center justify-between text-xs">
                  <span class="text-foreground-soft">{t().demo.avgOrderValueLabel}</span>
                  <span class="font-mono font-semibold text-foreground">
                    <AnimatedCounter
                      value={props.avgOrderValue()}
                      prefix={currencyFormat().prefix || undefined}
                      suffix={currencyFormat().suffix || undefined}
                      separator={currencyFormat().separator}
                      decimalSeparator={currencyFormat().decimalSeparator}
                      duration={0.4}
                    />
                  </span>
                </div>
                <RangeSlider
                  id="aov-slider"
                  label={t().demo.avgOrderValueAria}
                  min={25}
                  max={450}
                  step={5}
                  value={props.avgOrderValue()}
                  onChange={props.onAvgOrderValueChange}
                />
              </div>
            </div>

            <div class="mt-6">
              <span class="text-xs font-medium text-muted">
                {t().demo.connectedSystems(props.selectedTools().length)}
              </span>
              <div class="mt-2.5 flex flex-wrap gap-2">
                <For each={SOFTWARE_NODES}>
                  {(node) => (
                    <StackToggle
                      pressed={props.selectedTools().includes(node.id)}
                      label={node.name}
                      dotColor={node.primaryColor}
                      onPressedChange={() => props.onToggleTool(node.id)}
                    />
                  )}
                </For>
              </div>
            </div>

            <div class="mt-6 space-y-2.5">
              <For each={props.audit().breakdown}>
                {(cat) => (
                  <div class="flex items-center justify-between text-xs">
                    <span class="text-foreground-soft">{t().demo.breakdownLabels[cat.id]}</span>
                    <span class="inline-flex items-center gap-1.5 font-mono font-medium text-foreground">
                      <AnimatedCounter
                        value={cat.annualUsd}
                        prefix={currencyFormat().prefix || undefined}
                        suffix={currencyFormat().suffix || undefined}
                        separator={currencyFormat().separator}
                        decimalSeparator={currencyFormat().decimalSeparator}
                        duration={0.5}
                      />
                      <span class="text-muted">
                        (<AnimatedCounter value={cat.sharePct} suffix="%" duration={0.45} />)
                      </span>
                    </span>
                  </div>
                )}
              </For>
            </div>
          </div>

          {/* Right: 60-Second Callback Challenge Form */}
          <div class="lg:col-span-6 lg:border-l lg:border-border-subtle lg:pl-10">
            <Show
              when={confirmation()}
              fallback={
                <div>
                  <div class="mb-5 rounded-2xl border border-border bg-background p-4">
                    <div class="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium tracking-wide text-foreground uppercase">
                      <PhoneCall size={13} stroke-width={1.75} aria-hidden="true" />
                      <span>{t().demo.challengeBadge}</span>
                    </div>
                    <h3 class="mt-1.5 text-lg font-semibold tracking-tight text-foreground">
                      {t().demo.challengeTitle}
                    </h3>
                    <p class="mt-1 text-xs leading-relaxed text-foreground-soft">
                      {t().demo.challengeBody}
                    </p>
                  </div>

                  <form onSubmit={handleSubmit} class="space-y-4">
                    {/* Honeypot field to block automated spam without affecting visitors */}
                    <div class="sr-only" aria-hidden="true">
                      <label for="demo-website">{t().demo.websiteHoneypot}</label>
                      <input
                        id="demo-website"
                        name="website"
                        type="text"
                        tabindex={-1}
                        autocomplete="off"
                        value={website()}
                        onInput={(e) => setWebsite(e.currentTarget.value)}
                      />
                    </div>

                    <div class="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label for="demo-name" class="mb-1.5 block text-xs font-medium text-muted">
                          {t().demo.fullNameLabel}
                        </label>
                        <input
                          id="demo-name"
                          name="fullName"
                          type="text"
                          required
                          minlength={2}
                          maxlength={100}
                          autocomplete="name"
                          value={fullName()}
                          onInput={(e) => setFullName(e.currentTarget.value)}
                          placeholder={t().demo.fullNamePlaceholder}
                          class="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-[16px] text-foreground placeholder:text-muted-faint outline-none transition-colors focus:border-border-strong sm:text-sm"
                        />
                      </div>

                      <div>
                        <label for="demo-email" class="mb-1.5 block text-xs font-medium text-muted">
                          {t().demo.workEmailLabel}
                        </label>
                        <input
                          id="demo-email"
                          name="workEmail"
                          type="email"
                          required
                          maxlength={254}
                          autocomplete="email"
                          value={workEmail()}
                          onInput={(e) => setWorkEmail(e.currentTarget.value)}
                          placeholder={t().demo.workEmailPlaceholder}
                          class="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-[16px] text-foreground placeholder:text-muted-faint outline-none transition-colors focus:border-border-strong sm:text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label for="demo-phone" class="mb-1.5 block text-xs font-medium text-muted">
                        {t().demo.phoneLabel}
                      </label>
                      <div class="grid grid-cols-[minmax(0,9.5rem)_1fr] gap-2.5">
                        <select
                          id="demo-phone-country"
                          name="phoneCountry"
                          aria-label={t().demo.phoneCountryAria}
                          autocomplete="country"
                          value={phoneCountry()}
                          onChange={(e) => setPhoneCountry(e.currentTarget.value)}
                          class="w-full rounded-xl border border-border bg-background px-2.5 py-2.5 text-[16px] text-foreground outline-none transition-colors focus:border-border-strong sm:text-sm"
                        >
                          <For each={phoneCountries()}>
                            {(country) => (
                              <option value={country.code}>
                                {country.flag} {country.code} (+{country.callingCode})
                              </option>
                            )}
                          </For>
                        </select>
                        <input
                          id="demo-phone"
                          name="phone"
                          type="tel"
                          required
                          minlength={4}
                          maxlength={40}
                          autocomplete="tel"
                          inputmode="tel"
                          value={phone()}
                          onInput={(e) => setPhone(e.currentTarget.value)}
                          placeholder={
                            phoneCountry() === 'FR' ? '06 12 34 56 78' : t().demo.phonePlaceholder
                          }
                          class="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-[16px] text-foreground placeholder:text-muted-faint outline-none transition-colors focus:border-border-strong sm:text-sm"
                        />
                      </div>
                    </div>

                    <div class="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          for="demo-company"
                          class="mb-1.5 block text-xs font-medium text-muted"
                        >
                          {t().demo.companyLabel}
                        </label>
                        <input
                          id="demo-company"
                          name="company"
                          type="text"
                          required
                          minlength={2}
                          maxlength={100}
                          autocomplete="organization"
                          value={company()}
                          onInput={(e) => setCompany(e.currentTarget.value)}
                          placeholder={t().demo.companyPlaceholder}
                          class="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-[16px] text-foreground placeholder:text-muted-faint outline-none transition-colors focus:border-border-strong sm:text-sm"
                        />
                      </div>

                      <div>
                        <label
                          for="demo-volume"
                          class="mb-1.5 block text-xs font-medium text-muted"
                        >
                          {t().demo.monthlyVolumeLabel}
                        </label>
                        <select
                          id="demo-volume"
                          name="monthlyOrders"
                          value={volumeBand()}
                          onChange={(e) => setVolumeBand(e.currentTarget.value as VolumeBand)}
                          class="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-[16px] text-foreground outline-none transition-colors focus:border-border-strong sm:text-sm"
                        >
                          <For each={VOLUME_BANDS}>
                            {(band) => <option value={band}>{t().demo.volumeBands[band]}</option>}
                          </For>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label for="demo-notes" class="mb-1.5 block text-xs font-medium text-muted">
                        {t().demo.notesLabel}
                      </label>
                      <textarea
                        id="demo-notes"
                        name="notes"
                        rows={3}
                        maxlength={5000}
                        value={notes()}
                        onInput={(e) => setNotes(e.currentTarget.value)}
                        placeholder={t().demo.notesPlaceholder}
                        class="w-full resize-none rounded-xl border border-border bg-background px-3.5 py-2.5 text-[16px] text-foreground placeholder:text-muted-faint outline-none transition-colors focus:border-border-strong sm:text-sm"
                      />
                    </div>

                    <Show when={errorMessage()}>
                      {(msg) => (
                        <p
                          role="alert"
                          class="rounded-xl border border-error/40 bg-background px-3.5 py-2 text-xs text-error"
                        >
                          {msg()}
                        </p>
                      )}
                    </Show>

                    <Button
                      type="submit"
                      variant="primary"
                      size="lg"
                      disabled={submitting()}
                      class="w-full"
                    >
                      <span>{submitting() ? t().demo.submitBusy : t().demo.submitIdle}</span>
                      <ArrowRight size={15} stroke-width={1.75} aria-hidden="true" />
                    </Button>
                  </form>
                </div>
              }
            >
              {(receipt) => (
                <div role="status" class="rounded-2xl border border-border bg-background p-6">
                  <div class="flex items-center justify-between gap-4">
                    <p class="font-mono text-xs text-muted">
                      {t().demo.confirmationEyebrow(receipt().referenceId)}
                    </p>
                    <span class="inline-flex items-center rounded-full border border-border bg-background px-2.5 py-0.5 font-mono text-xs font-semibold text-foreground">
                      <AnimatedCounter
                        value={Math.floor(Math.max(0, secondsLeft()) / 60)}
                        padStart={2}
                        separator=""
                        duration={0.4}
                      />
                      <span>:</span>
                      <AnimatedCounter
                        value={Math.max(0, secondsLeft()) % 60}
                        padStart={2}
                        separator=""
                        duration={0.4}
                      />
                    </span>
                  </div>
                  <h4 class="mt-2 text-lg font-semibold text-foreground">
                    {t().demo.confirmationTitle(receipt().phone)}
                  </h4>
                  <p class="mt-2.5 text-sm leading-relaxed text-foreground-soft">
                    {t().demo.confirmationClockPrefix}
                    <span class="text-foreground">{receipt().company}</span>
                    {t().demo.confirmationFollowUpMid}
                    <span class="font-mono text-foreground">{receipt().workEmail}</span>
                    {t().demo.confirmationFollowUpSuffix(
                      receipt().connectedStackCount,
                      receipt().estimatedAuditHours,
                    )}
                  </p>
                  <div class="mt-5">
                    <Button variant="secondary" size="sm" onClick={handleReset}>
                      {t().demo.submitAnother}
                    </Button>
                  </div>
                </div>
              )}
            </Show>
          </div>
        </div>
      </div>
    </section>
  );
}
