import { createFileRoute } from '@tanstack/solid-router';
import { Dynamic } from '@solidjs/web';
import { Site, type SiteFrame } from '~/components/Site';
import { Tracker } from '~/components/Tracker';
import { CalculatorLanding } from '~/components/landing/CalculatorLanding';
import { OfferLanding } from '~/components/landing/OfferLanding';
import type { LandingProps } from '~/components/landing/props';
import { RoadmapLanding } from '~/components/landing/RoadmapLanding';
import { VideoLanding } from '~/components/landing/VideoLanding';
import { startVisit } from '~/functions/landing.functions';
import { seo } from '~/lib/seo';
import {
  outcomeOfRedirect,
  parseContactRedirect,
  type ContactRedirect,
  type InitialContactState,
} from '~/shared/contact';
import type { Variant } from '~/shared/experiment';
import type { Component } from 'solid-js';

/** Each version of the page, with how it is framed. A new variant must be added here to compile. */
const pages: Record<Variant, { frame: SiteFrame; Page: Component<LandingProps> }> = {
  video: { frame: 'overlay', Page: VideoLanding },
  offer: { frame: 'bare', Page: OfferLanding },
  calculator: { frame: 'bare', Page: CalculatorLanding },
  roadmap: { frame: 'bare', Page: RoadmapLanding },
};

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
  calculator: {
    title: 'Combien d’heures votre exploitation transport perd-elle ? — Essor Systems',
    description:
      'Estimez le temps perdu chaque année par votre exploitation, puis parlons des logiciels sur mesure qui peuvent la simplifier.',
  },
  roadmap: {
    title: 'Votre logiciel transport sur mesure, étape par étape — Essor Systems',
    description:
      'Du besoin à la conception : l’itinéraire d’un projet de logiciel métier pour les transporteurs français et européens.',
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
  const contact = parseContactRedirect(search['contact']);
  return {
    ...(variant === undefined ? {} : { variant }),
    ...(contact === undefined ? {} : { contact }),
  };
}

const contactState = (contact: ContactRedirect | undefined): InitialContactState =>
  contact === undefined ? { kind: 'idle' } : outcomeOfRedirect(contact);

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
    <Site frame={pages[visit().variant].frame}>
      <Dynamic
        component={pages[visit().variant].Page}
        state={state()}
        fields={visit().fields}
        visitId={visit().visitId}
      />
      <Tracker visitId={visit().visitId} variant={visit().variant} />
    </Site>
  );
}
