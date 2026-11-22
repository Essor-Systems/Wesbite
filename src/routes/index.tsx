import { createFileRoute } from '@tanstack/solid-router';
import { Site } from '~/components/Site';
import { Tracker } from '~/components/Tracker';
import { OfferLanding } from '~/components/landing/OfferLanding';
import { VideoLanding } from '~/components/landing/VideoLanding';
import { startVisit } from '~/functions/landing.functions';
import { seo } from '~/lib/seo';
import { CONTACT_ERRORS, type ContactState } from '~/shared/contact';
import type { Variant } from '~/shared/experiment';
import { Show } from 'solid-js';

const meta: Record<Variant, { title: string; description: string }> = {
  video: {
    title: 'Essor Systems — Des logiciels métier pour le transport',
    description:
      'Des outils sur mesure pour les transporteurs français et européens. Simplifiez votre exploitation, reliez vos équipes et fluidifiez votre coordination interne.',
  },
  offer: {
    title: 'Un logiciel sur mesure pour simplifier votre exploitation transport — Essor Systems',
    description:
      'Essor Systems conçoit des outils métier sur mesure pour les transporteurs français et européens. Décrivez votre besoin : on vous rappelle en 60 secondes.',
  },
};

/**
 * `?variant=` lets the team preview a version (it also switches that browser to it). `?contact=`
 * carries the outcome of a form posted without JavaScript. Both are read leniently: a bad value
 * is ignored rather than breaking the page. Plain code, so the page does not ship a schema library.
 */
const text = (value: unknown) => (typeof value === 'string' ? value : undefined);
function validateSearch(search: Record<string, unknown>) {
  const variant = text(search['variant']);
  const contact = text(search['contact']);
  return {
    ...(variant === undefined ? {} : { variant }),
    ...(contact === undefined ? {} : { contact }),
  };
}

const contactState = (outcome: string | undefined): ContactState =>
  outcome === 'sent'
    ? { kind: 'success' }
    : outcome === 'invalid'
      ? CONTACT_ERRORS.invalid
      : outcome === 'unavailable'
        ? CONTACT_ERRORS.unavailable
        : { kind: 'idle' };

export const Route = createFileRoute('/')({
  validateSearch,
  loaderDeps: ({ search }) => ({ preview: search.variant }),
  // Every visit to the page starts a new measured visit.
  loader: ({ deps }) => startVisit({ data: { preview: deps.preview } }),
  staleTime: 0,
  head: ({ loaderData }) => seo(meta[loaderData?.variant ?? 'video']),
  component: Home,
});

function Home() {
  const visit = Route.useLoaderData();
  const search = Route.useSearch();
  const state = () => contactState(search().contact);
  return (
    <Site landing={visit().variant === 'video'} nav={visit().variant === 'video'}>
      <Show
        when={visit().variant === 'video'}
        fallback={
          <OfferLanding state={state()} fields={visit().fields} visitId={visit().visitId} />
        }
      >
        <VideoLanding state={state()} fields={visit().fields} visitId={visit().visitId} />
      </Show>
      <Tracker visitId={visit().visitId} variant={visit().variant} />
    </Site>
  );
}
