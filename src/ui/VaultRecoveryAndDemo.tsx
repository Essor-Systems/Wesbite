import { ArrowRight, PhoneCall } from '@lucide/solid';
import { Effect, Result } from 'effect';
import { For, Show, createEffect, createMemo, createSignal } from 'solid-js';
import { phoneCountries } from '../engine/countries';
import {
  SOFTWARE_NODES,
  formatCents,
  formatUsd,
  submitDemoRequest,
  type AuditSimulationResult,
} from '../engine/leakageEngine';
import {
  CALLBACK_CHALLENGE_SECONDS,
  VOLUME_BANDS,
  type ContactConfirmation,
  type VolumeBand,
} from '../shared/contact';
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

function formatCountdown(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function VaultRecoveryAndDemo(props: VaultRecoveryAndDemoProps) {
  const [fullName, setFullName] = createSignal('');
  const [workEmail, setWorkEmail] = createSignal('');
  const [phoneCountry, setPhoneCountry] = createSignal('FR');
  const [phone, setPhone] = createSignal('');
  const [company, setCompany] = createSignal('');
  const [volumeBand, setVolumeBand] = createSignal<VolumeBand>(VOLUME_BANDS[1]);
  const [notes, setNotes] = createSignal('');
  const [website, setWebsite] = createSignal('');
  const [submissionId, setSubmissionId] = createSignal(newSubmissionId());
  const [submitting, setSubmitting] = createSignal(false);
  const [errorMessage, setErrorMessage] = createSignal<string | null>(null);
  const [confirmation, setConfirmation] = createSignal<ContactConfirmation | null>(null);
  const [secondsLeft, setSecondsLeft] = createSignal(CALLBACK_CHALLENGE_SECONDS);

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
    setErrorMessage(null);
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
      setErrorMessage(outcome.failure.message);
    } else {
      setConfirmation(outcome.success);
    }
  }

  function handleReset() {
    setConfirmation(null);
    setErrorMessage(null);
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
              That&apos;s how much you&apos;re losing.
            </h2>
          </div>

          <div class="flex flex-col items-start gap-1.5 md:items-end md:gap-2">
            <div class="font-mono text-3xl font-semibold tracking-tight text-foreground sm:text-5xl">
              {formatUsd(props.audit().annualLeakageUsd)}
              <span class="ml-1.5 text-base font-normal text-muted">/yr</span>
            </div>
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-muted">
              <span>{formatUsd(props.audit().monthlyLeakageUsd)} / mo</span>
              <span>·</span>
              <span>{formatCents(props.audit().centsPerOrder)} per order</span>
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
                  <span class="text-foreground-soft">Monthly orders / shipments</span>
                  <span class="font-mono font-semibold text-foreground">
                    {props.monthlyOrders().toLocaleString()} / mo
                  </span>
                </div>
                <RangeSlider
                  id="orders-slider"
                  label="Monthly orders"
                  min={5000}
                  max={250000}
                  step={5000}
                  value={props.monthlyOrders()}
                  onChange={props.onMonthlyOrdersChange}
                />
              </div>

              <div>
                <div class="mb-1 flex items-center justify-between text-xs">
                  <span class="text-foreground-soft">Average order value</span>
                  <span class="font-mono font-semibold text-foreground">
                    ${props.avgOrderValue()}
                  </span>
                </div>
                <RangeSlider
                  id="aov-slider"
                  label="Average order value"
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
                Connected systems ({props.selectedTools().length})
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
                    <span class="text-foreground-soft">{cat.label}</span>
                    <span class="font-mono font-medium text-foreground">
                      {formatUsd(cat.annualUsd)} <span class="text-muted">({cat.sharePct}%)</span>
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
                      <span>60-second callback challenge</span>
                    </div>
                    <h3 class="mt-1.5 text-lg font-semibold tracking-tight text-foreground">
                      We call you back in 60 seconds.
                    </h3>
                    <p class="mt-1 text-xs leading-relaxed text-foreground-soft">
                      Put us to the test — drop your number and stack, and we&apos;ll call you back
                      within a minute to kick off your free leakage audit.
                    </p>
                  </div>

                  <form onSubmit={handleSubmit} class="space-y-4">
                    {/* Honeypot field to block automated spam without affecting visitors */}
                    <div class="sr-only" aria-hidden="true">
                      <label for="demo-website">Website</label>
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
                          Full name *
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
                          placeholder="Camille Laurent"
                          class="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-[16px] text-foreground placeholder:text-muted-faint outline-none transition-colors focus:border-border-strong sm:text-sm"
                        />
                      </div>

                      <div>
                        <label for="demo-email" class="mb-1.5 block text-xs font-medium text-muted">
                          Work email *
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
                          placeholder="camille@acme.com"
                          class="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-[16px] text-foreground placeholder:text-muted-faint outline-none transition-colors focus:border-border-strong sm:text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label for="demo-phone" class="mb-1.5 block text-xs font-medium text-muted">
                        Phone number (for the 60s callback) *
                      </label>
                      <div class="grid grid-cols-[minmax(0,9.5rem)_1fr] gap-2.5">
                        <select
                          id="demo-phone-country"
                          name="phoneCountry"
                          aria-label="Phone country code"
                          autocomplete="country"
                          value={phoneCountry()}
                          onChange={(e) => setPhoneCountry(e.currentTarget.value)}
                          class="w-full rounded-xl border border-border bg-background px-2.5 py-2.5 text-[16px] text-foreground outline-none transition-colors focus:border-border-strong sm:text-sm"
                        >
                          <For each={phoneCountries}>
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
                          placeholder="06 12 34 56 78"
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
                          Company *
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
                          placeholder="Maison Nord Logistics"
                          class="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-[16px] text-foreground placeholder:text-muted-faint outline-none transition-colors focus:border-border-strong sm:text-sm"
                        />
                      </div>

                      <div>
                        <label
                          for="demo-volume"
                          class="mb-1.5 block text-xs font-medium text-muted"
                        >
                          Monthly volume
                        </label>
                        <select
                          id="demo-volume"
                          name="monthlyOrders"
                          value={volumeBand()}
                          onChange={(e) => setVolumeBand(e.currentTarget.value as VolumeBand)}
                          class="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-[16px] text-foreground outline-none transition-colors focus:border-border-strong sm:text-sm"
                        >
                          <For each={VOLUME_BANDS}>
                            {(band) => <option value={band}>{band}</option>}
                          </For>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label for="demo-notes" class="mb-1.5 block text-xs font-medium text-muted">
                        Notes (optional)
                      </label>
                      <textarea
                        id="demo-notes"
                        name="notes"
                        rows={3}
                        maxlength={5000}
                        value={notes()}
                        onInput={(e) => setNotes(e.currentTarget.value)}
                        placeholder="e.g., Chronopost & DHL invoices don't match our SAP landed costs..."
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
                      <span>{submitting() ? 'Starting clock...' : 'Take the 60s challenge'}</span>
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
                      Challenge accepted · {receipt().referenceId}
                    </p>
                    <span class="rounded-full border border-border bg-background px-2.5 py-0.5 font-mono text-xs font-semibold text-foreground">
                      {formatCountdown(secondsLeft())}
                    </span>
                  </div>
                  <h4 class="mt-2 text-lg font-semibold text-foreground">
                    We&apos;re calling {receipt().phone} now.
                  </h4>
                  <p class="mt-2.5 text-sm leading-relaxed text-foreground-soft">
                    Clock&apos;s running for{' '}
                    <span class="text-foreground">{receipt().company}</span>. We&apos;ll also follow
                    up at <span class="font-mono text-foreground">{receipt().workEmail}</span> with
                    read-only connectors for your {receipt().connectedStackCount} selected platforms
                    — first leakage report in {receipt().estimatedAuditHours}h.
                  </p>
                  <div class="mt-5">
                    <Button variant="secondary" size="sm" onClick={handleReset}>
                      Submit another request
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
