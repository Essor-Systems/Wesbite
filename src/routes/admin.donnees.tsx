import { CircleCheck, Eraser, UserSearch } from '@lucide/solid';
import { useMutation, useQuery, useQueryClient } from '@tanstack/solid-query';
import { createFileRoute, useNavigate } from '@tanstack/solid-router';
import * as stylex from '@stylexjs/stylex';
import { createSignal, For, Match, Show, Switch, type ParentProps } from 'solid-js';
import { AdminHeader } from '~/components/admin/AdminHeader';
import { Icon } from '~/components/Icon';
import { erasePerson, type PersonSearchResult } from '~/functions/admin.functions';
import { ADMIN_DESCRIPTION, seo } from '~/lib/seo';
import { erasuresQuery, personQuery } from '~/queries/admin';
import { ERASURE_PATH } from '~/shared/admin';
import { dateTimeLong, plural } from '~/shared/format';
import { admin, erasure, inbox } from '~/styles/admin.stylex';
import { base } from '~/styles/base.stylex';
import { s } from '~/styles/site.stylex';

export const Route = createFileRoute('/admin/donnees')({
  validateSearch: (search: Record<string, unknown>) => ({
    ...(typeof search['q'] === 'string' ? { q: search['q'] } : {}),
    ...(typeof search['effacement'] === 'number' ? { effacement: search['effacement'] } : {}),
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(erasuresQuery()),
  head: () =>
    seo({
      title: 'Données personnelles — Administration Essor Systems',
      description: ADMIN_DESCRIPTION,
      noindex: true,
    }),
  component: Erasure,
});

function Erasure() {
  const identity = Route.useRouteContext({ select: (context) => context.admin });
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });

  const input = () => search().q?.trim() ?? '';
  const history = useQuery(() => erasuresQuery());
  const done = () => history.data?.find((row) => row.id === search().effacement);

  const searchFor = (event: SubmitEvent & { currentTarget: HTMLFormElement }) => {
    event.preventDefault();
    const q = new FormData(event.currentTarget).get('q');
    void navigate({ search: { q: typeof q === 'string' ? q : '' } });
  };

  return (
    <>
      <AdminHeader
        title="Données personnelles"
        subtitle="Demandes d’effacement (article 17 du RGPD)"
        identity={identity()}
        current="erasure"
      />

      <Show when={done()}>
        {(result) => (
          <div {...stylex.attrs(base.element, inbox.banner)} role="status">
            <Icon of={CircleCheck} size={18} />
            <div {...stylex.attrs(base.element)}>
              <p {...stylex.attrs(base.element, base.text)}>
                Effacement terminé : {plural(result().messagesDeleted, 'message')} et{' '}
                {plural(result().eventsDeleted, 'événement')} de mesure supprimés du site.
              </p>
              <p {...stylex.attrs(base.element, base.text)}>Il reste à :</p>
              <ul {...stylex.attrs(base.element, erasure.steps)}>
                <li {...stylex.attrs(base.element)}>
                  supprimer les courriels échangés avec cette personne dans la messagerie
                  contact@essorsystems.com, et ses coordonnées partout où vous les avez recopiées ;
                </li>
                <li {...stylex.attrs(base.element)}>
                  lui confirmer l’effacement, au plus tard un mois après sa demande.
                </li>
              </ul>
              <p {...stylex.attrs(base.element, base.text, admin.muted)}>
                Les sauvegardes automatiques de la base (Time Travel de Cloudflare D1) s’effacent
                d’elles-mêmes sous 30 jours.
              </p>
            </div>
          </div>
        )}
      </Show>

      <p {...stylex.attrs(base.element, base.text, erasure.intro)}>
        Quand une personne demande l’effacement de ses données, saisissez l’adresse électronique ou
        le numéro de téléphone qu’elle nous a donné, ou un identifiant de message, de visite ou de
        navigateur. La recherche montre ce qui sera supprimé : ses messages, et toute la mesure
        d’audience des visites et des navigateurs liés à ces messages. Rien n’est supprimé avant
        votre confirmation.
      </p>

      <form
        method="get"
        action={ERASURE_PATH}
        role="search"
        onSubmit={searchFor}
        {...stylex.attrs(base.element, erasure.search)}
      >
        <label for="q" {...stylex.attrs(base.element, erasure.field)}>
          Personne concernée
          <input
            id="q"
            name="q"
            type="search"
            required
            maxlength="254"
            autocomplete="off"
            spellcheck={false}
            placeholder="camille@exemple.fr, 06 12 34 56 78 ou identifiant"
            value={input()}
            {...stylex.attrs(base.element, base.control, s.input)}
          />
        </label>
        <button type="submit" {...stylex.attrs(base.element, base.control, base.button, s.button)}>
          <Icon of={UserSearch} /> Rechercher
        </button>
      </form>

      {/* The search only exists while there is something to look for: a disabled query would
          hold the page, so it is mounted per search rather than read while idle. */}
      <Show when={input().length > 0}>
        <PersonResult q={input()} />
      </Show>

      <section aria-labelledby="history-title" {...stylex.attrs(base.element, admin.section)}>
        <h2 id="history-title" {...stylex.attrs(base.element, base.text, admin.sectionTitle)}>
          Effacements réalisés
        </h2>
        <p {...stylex.attrs(base.element, base.text, admin.muted, erasure.intro)}>
          Ce registre prouve que les demandes ont été traitées. Il ne contient rien sur les
          personnes concernées.
        </p>
        <Show
          when={(history.data?.length ?? 0) > 0}
          fallback={
            <p {...stylex.attrs(base.element, base.text, admin.empty)}>
              Aucun effacement pour l’instant.
            </p>
          }
        >
          <div {...stylex.attrs(base.element, admin.tableWrap)}>
            <table {...stylex.attrs(base.element, admin.table)}>
              <thead {...stylex.attrs(base.element)}>
                <tr {...stylex.attrs(base.element)}>
                  <th scope="col" {...stylex.attrs(base.element, admin.th)}>
                    Date
                  </th>
                  <th scope="col" {...stylex.attrs(base.element, admin.th)}>
                    Par
                  </th>
                  <th scope="col" {...stylex.attrs(base.element, admin.th, admin.numeric)}>
                    Messages
                  </th>
                  <th scope="col" {...stylex.attrs(base.element, admin.th, admin.numeric)}>
                    Événements
                  </th>
                </tr>
              </thead>
              <tbody {...stylex.attrs(base.element)}>
                <For each={history.data}>
                  {(row) => (
                    <tr {...stylex.attrs(base.element)}>
                      <td {...stylex.attrs(base.element, admin.td)}>
                        {dateTimeLong.format(row.createdAt)}
                      </td>
                      <td {...stylex.attrs(base.element, admin.td)}>{row.admin}</td>
                      <td {...stylex.attrs(base.element, admin.td, admin.numeric)}>
                        {row.messagesDeleted}
                      </td>
                      <td {...stylex.attrs(base.element, admin.td, admin.numeric)}>
                        {row.eventsDeleted}
                      </td>
                    </tr>
                  )}
                </For>
              </tbody>
            </table>
          </div>
        </Show>
      </section>
    </>
  );
}

const foundOf = (result: PersonSearchResult) =>
  result.status === 'found' ? result.data : undefined;

/** The result box for one search: its heading, then whatever the search turned up. */
function ResultPanel(props: ParentProps<{ q: string }>) {
  return (
    <section
      aria-labelledby="found-title"
      {...stylex.attrs(base.element, admin.panel, admin.section)}
    >
      <h2 id="found-title" {...stylex.attrs(base.element, base.text, admin.panelTitle)}>
        Données trouvées pour « {props.q} »
      </h2>
      {props.children}
    </section>
  );
}

/** What an erasure of one person would delete, and the confirmation that does it. */
function PersonResult(props: { q: string }) {
  const navigate = useNavigate({ from: Route.fullPath });
  const queryClient = useQueryClient();
  const person = useQuery(() => personQuery(props.q));

  // The confirmation belongs to the person it was given for. This component stays mounted while
  // the search changes, so a plain flag would carry a tick for one person over to the next.
  const [confirmedFor, setConfirmedFor] = createSignal<string>();
  const confirmed = () => confirmedFor() === props.q;
  const erase = useMutation(() => ({
    mutationFn: (q: string) => erasePerson({ data: { q, confirm: true } }),
    // Not awaited: Solid holds the screen until a mutation settles, and the navigation that
    // shows its result would wait for the screen.
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
      void navigate({ search: { effacement: result.id } });
    },
  }));
  // Likewise a failure is shown only beside the person it failed for.
  const failed = () => erase.isError && erase.variables === props.q;

  return (
    <Show when={person.data}>
      {(result) => (
        <Switch>
          <Match when={result().status === 'invalid'}>
            <p role="alert" {...stylex.attrs(base.element, base.text, s.message)}>
              Saisissez une adresse électronique, un numéro de téléphone ou un identifiant (UUID).
            </p>
          </Match>
          <Match when={result().status === 'empty'}>
            <ResultPanel q={props.q}>
              <p {...stylex.attrs(base.element, base.text, admin.muted)}>
                Aucune donnée liée à cette personne n’est enregistrée par le site. Vérifiez tout de
                même la messagerie contact@essorsystems.com.
              </p>
            </ResultPanel>
          </Match>
          <Match when={foundOf(result())}>
            {(data) => (
              <ResultPanel q={props.q}>
                <div {...stylex.attrs(base.element, erasure.summary)}>
                  <p {...stylex.attrs(base.element, base.text)}>
                    {plural(data().messages.length, 'message')} de contact
                  </p>
                  <p {...stylex.attrs(base.element, base.text)}>
                    {plural(data().events, 'événement')} de mesure d’audience, venant de{' '}
                    {plural(data().browsers, 'navigateur')}
                  </p>
                </div>
                <Show when={data().messages.length > 0}>
                  <ul {...stylex.attrs(base.element, erasure.found)}>
                    <For each={data().messages}>
                      {(message) => (
                        <li {...stylex.attrs(base.element, erasure.foundItem)}>
                          <strong {...stylex.attrs(base.element)}>
                            {message.name} · {message.company}
                          </strong>
                          <br />
                          <span {...stylex.attrs(base.element, admin.muted)}>
                            {message.email} · {message.phone} ·{' '}
                            {dateTimeLong.format(message.createdAt)}
                          </span>
                        </li>
                      )}
                    </For>
                  </ul>
                </Show>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (confirmed()) erase.mutate(props.q);
                  }}
                  {...stylex.attrs(base.element)}
                >
                  <label for="confirm" {...stylex.attrs(base.element, erasure.confirm)}>
                    <input
                      id="confirm"
                      name="confirm"
                      type="checkbox"
                      required
                      checked={confirmed()}
                      onChange={(event) =>
                        setConfirmedFor(event.currentTarget.checked ? props.q : undefined)
                      }
                      {...stylex.attrs(base.element, base.control, erasure.checkbox)}
                    />
                    Je confirme que cette personne a demandé l’effacement de ses données. La
                    suppression est définitive.
                  </label>
                  <Show when={failed()}>
                    <p role="alert" {...stylex.attrs(base.element, base.text, s.message)}>
                      L’effacement a échoué. Rien n’a été enregistré comme terminé : relancez la
                      recherche et réessayez.
                    </p>
                  </Show>
                  <button
                    type="submit"
                    disabled={erase.isPending}
                    {...stylex.attrs(base.element, base.control, base.button, s.button)}
                  >
                    <Icon of={Eraser} /> Effacer définitivement
                  </button>
                </form>
              </ResultPanel>
            )}
          </Match>
        </Switch>
      )}
    </Show>
  );
}
