import { Clock, MousePointerClick, Trophy } from '@lucide/solid';
import { useQuery } from '@tanstack/solid-query';
import { createFileRoute, Link } from '@tanstack/solid-router';
import * as stylex from '@stylexjs/stylex';
import { For, Show } from 'solid-js';
import { AdminHeader } from '~/components/admin/AdminHeader';
import { Icon } from '~/components/Icon';
import { ADMIN_DESCRIPTION, seo } from '~/lib/seo';
import { reportQuery } from '~/queries/admin';
import { ERASURE_PATH, PERIOD_DAYS, PERIOD_LABELS, periodOf } from '~/shared/admin';
import type { EventType, Report } from '~/shared/analytics';
import { VARIANT_LABELS, VARIANTS, type Variant } from '~/shared/experiment';
import { count, dateTimeShort, duration, percent } from '~/shared/format';
import { admin } from '~/styles/admin.stylex';
import { base } from '~/styles/base.stylex';
import { s } from '~/styles/site.stylex';

export const Route = createFileRoute('/admin/')({
  validateSearch: (search: Record<string, unknown>) =>
    typeof search['days'] === 'number' ? { days: search['days'] } : {},
  loaderDeps: ({ search }) => ({ days: periodOf(search.days) }),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(reportQuery(deps.days)),
  head: () =>
    seo({
      title: 'Résultats A/B — Administration Essor Systems',
      description: ADMIN_DESCRIPTION,
      noindex: true,
    }),
  component: Results,
});

const EVENT_LABELS: Record<EventType, string> = {
  page_view: 'Visite',
  navigate: 'Clic sur un lien',
  form_start: 'Formulaire commencé',
  form_field: 'Champ rempli',
  form_attempt: 'Envoi tenté',
  form_submitted: 'Formulaire envoyé',
  form_error: 'Envoi refusé',
  scroll_depth: 'Défilement',
  engagement: 'Temps actif',
};

function eventDetail(type: EventType, target: string | null, value: number | null) {
  if (type === 'engagement' && value !== null) return `+${duration(value)}`;
  if (type === 'scroll_depth' && value !== null) return `${value} %`;
  if (type === 'page_view') return `${target ?? ''}${value ? ` · ${value} px` : ''}`;
  if (type === 'form_error' && target) return `HTTP ${target}`;
  return target ?? '';
}

function verdictOf(report: Report) {
  const { significance } = report;
  const leader = report.byFormUse[0];
  if (!significance || !leader || leader.visits === 0) {
    return 'Pas encore assez de données pour comparer les versions.';
  }
  return significance.pValue < 0.05
    ? `L’écart est statistiquement significatif (p corrigé = ${significance.pValue.toFixed(3)}) : ${leader.label} convertit mieux que chacune des autres versions.`
    : `L’avance de la première version n’est pas encore significative (p corrigé = ${significance.pValue.toFixed(2)}). Laissez le test tourner.`;
}

function Results() {
  const identity = Route.useRouteContext({ select: (context) => context.admin });
  const search = Route.useSearch();
  const days = () => periodOf(search().days);
  // Loaded by the route, then refreshed every minute.
  const report = useQuery(() => reportQuery(days()));

  return (
    <>
      <AdminHeader
        title="Résultats du test A/B"
        subtitle="Page d’accueil · une visite = un chargement de la page avec JavaScript actif"
        identity={identity()}
        current="results"
      />

      <nav aria-label="Période" {...stylex.attrs(base.element, admin.periods)}>
        <For each={PERIOD_DAYS}>
          {(period) => (
            <Link
              to="/admin"
              search={{ days: period }}
              aria-current={period === days() ? 'page' : undefined}
              {...stylex.attrs(
                base.element,
                base.link,
                admin.period,
                period === days() && admin.periodActive,
              )}
            >
              {PERIOD_LABELS[period]}
            </Link>
          )}
        </For>
      </nav>

      <Show when={report.data}>{(data) => <Dashboard report={data()} />}</Show>
    </>
  );
}

function Rank(props: { index: number; visits: number }) {
  return (
    <span {...stylex.attrs(base.element, admin.rankNumber)}>
      <Show when={props.index === 0 && props.visits > 0} fallback={props.index + 1}>
        <Icon of={Trophy} size={22} label="Première place" />
      </Show>
    </span>
  );
}

function Dashboard(props: { report: Report }) {
  const eventTypes = () => [...new Set(props.report.typeCounts.map((row) => row.type))];
  const countFor = (variant: Variant, type: EventType) =>
    props.report.typeCounts.find((row) => row.variant === variant && row.type === type)?.count ?? 0;

  return (
    <>
      <div {...stylex.attrs(base.element, admin.rankings)}>
        <section {...stylex.attrs(base.element, admin.panel)} aria-labelledby="rank-form">
          <h2 id="rank-form" {...stylex.attrs(base.element, base.text, admin.panelTitle)}>
            <Icon of={MousePointerClick} size={18} />
            Formulaire envoyé par visite
          </h2>
          <p {...stylex.attrs(base.element, base.text, admin.muted)}>
            Classement par taux d’envoi réussi, puis par taux de formulaires commencés.
          </p>
          <ol {...stylex.attrs(base.element, admin.rankList)}>
            <For each={props.report.byFormUse}>
              {(row, index) => (
                <li {...stylex.attrs(base.element, admin.rankItem)}>
                  <Rank index={index()} visits={row.visits} />
                  <span {...stylex.attrs(base.element)}>
                    <span {...stylex.attrs(base.element, admin.rankLabel)}>{row.label}</span>
                    <br />
                    <span {...stylex.attrs(base.element, admin.rankDetail)}>
                      {count.format(row.submissions)} envois · {count.format(row.visits)} visites ·{' '}
                      {percent.format(row.startRate)} ont commencé le formulaire
                    </span>
                  </span>
                  <span {...stylex.attrs(base.element, admin.rankValue)}>
                    {percent.format(row.submissionRate)}
                  </span>
                </li>
              )}
            </For>
          </ol>
          <p {...stylex.attrs(base.element, base.text, admin.verdict)}>{verdictOf(props.report)}</p>
        </section>

        <section {...stylex.attrs(base.element, admin.panel)} aria-labelledby="rank-time">
          <h2 id="rank-time" {...stylex.attrs(base.element, base.text, admin.panelTitle)}>
            <Icon of={Clock} size={18} />
            Temps actif par visite
          </h2>
          <p {...stylex.attrs(base.element, base.text, admin.muted)}>
            Page visible et visiteur actif dans la dernière minute, plafonné à 30 minutes par
            visite.
          </p>
          <ol {...stylex.attrs(base.element, admin.rankList)}>
            <For each={props.report.byTimeOnPage}>
              {(row, index) => (
                <li {...stylex.attrs(base.element, admin.rankItem)}>
                  <Rank index={index()} visits={row.visits} />
                  <span {...stylex.attrs(base.element)}>
                    <span {...stylex.attrs(base.element, admin.rankLabel)}>{row.label}</span>
                    <br />
                    <span {...stylex.attrs(base.element, admin.rankDetail)}>
                      {percent.format(row.engagedRate)} des visites dépassent 30 s ·{' '}
                      {count.format(row.visitors)} visiteurs distincts
                    </span>
                  </span>
                  <span {...stylex.attrs(base.element, admin.rankValue)}>
                    {duration(row.avgActiveMs)}
                  </span>
                </li>
              )}
            </For>
          </ol>
        </section>
      </div>

      <section {...stylex.attrs(base.element, admin.section)} aria-labelledby="counts">
        <h2 id="counts" {...stylex.attrs(base.element, base.text, admin.sectionTitle)}>
          Événements par version
        </h2>
        <div {...stylex.attrs(base.element, admin.tableWrap)}>
          <Show
            when={eventTypes().length > 0}
            fallback={
              <p {...stylex.attrs(base.element, base.text, admin.empty)}>
                Aucun événement sur cette période.
              </p>
            }
          >
            <table {...stylex.attrs(base.element, admin.table)}>
              <thead {...stylex.attrs(base.element)}>
                <tr {...stylex.attrs(base.element)}>
                  <th scope="col" {...stylex.attrs(base.element, admin.th)}>
                    Événement
                  </th>
                  <For each={VARIANTS}>
                    {(variant) => (
                      <th scope="col" {...stylex.attrs(base.element, admin.th, admin.numeric)}>
                        {VARIANT_LABELS[variant]}
                      </th>
                    )}
                  </For>
                </tr>
              </thead>
              <tbody {...stylex.attrs(base.element)}>
                <For each={eventTypes()}>
                  {(type) => (
                    <tr {...stylex.attrs(base.element)}>
                      <th scope="row" {...stylex.attrs(base.element, admin.td)}>
                        {EVENT_LABELS[type]}
                      </th>
                      <For each={VARIANTS}>
                        {(variant) => (
                          <td {...stylex.attrs(base.element, admin.td, admin.numeric)}>
                            {count.format(countFor(variant, type))}
                          </td>
                        )}
                      </For>
                    </tr>
                  )}
                </For>
              </tbody>
            </table>
          </Show>
        </div>
      </section>

      <section {...stylex.attrs(base.element, admin.section)} aria-labelledby="log">
        <h2 id="log" {...stylex.attrs(base.element, base.text, admin.sectionTitle)}>
          Journal des 100 derniers événements
        </h2>
        <div {...stylex.attrs(base.element, admin.tableWrap)}>
          <Show
            when={props.report.log.length > 0}
            fallback={
              <p {...stylex.attrs(base.element, base.text, admin.empty)}>
                Aucun événement sur cette période.
              </p>
            }
          >
            <table {...stylex.attrs(base.element, admin.table)}>
              <thead {...stylex.attrs(base.element)}>
                <tr {...stylex.attrs(base.element)}>
                  <For each={['Date', 'Version', 'Événement', 'Détail', 'Visite']}>
                    {(label) => (
                      <th scope="col" {...stylex.attrs(base.element, admin.th)}>
                        {label}
                      </th>
                    )}
                  </For>
                </tr>
              </thead>
              <tbody {...stylex.attrs(base.element)}>
                <For each={props.report.log}>
                  {(entry) => (
                    <tr {...stylex.attrs(base.element)}>
                      <td {...stylex.attrs(base.element, admin.td, admin.numeric)}>
                        {dateTimeShort.format(entry.createdAt)}
                      </td>
                      <td {...stylex.attrs(base.element, admin.td)}>
                        {VARIANT_LABELS[entry.variant].charAt(0)}
                      </td>
                      <td {...stylex.attrs(base.element, admin.td)}>{EVENT_LABELS[entry.type]}</td>
                      <td {...stylex.attrs(base.element, admin.td)}>
                        {eventDetail(entry.type, entry.target, entry.value)}
                      </td>
                      <td {...stylex.attrs(base.element, admin.td, admin.code)}>
                        <Link
                          to={ERASURE_PATH}
                          search={{ q: entry.visitId }}
                          title={`Données de la visite ${entry.visitId}`}
                          {...stylex.attrs(base.element, base.link, s.inlineLink)}
                        >
                          {entry.visitId.slice(0, 8)}
                        </Link>
                      </td>
                    </tr>
                  )}
                </For>
              </tbody>
            </table>
          </Show>
        </div>
      </section>
    </>
  );
}
