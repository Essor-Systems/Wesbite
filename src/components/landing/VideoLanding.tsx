import * as stylex from '@stylexjs/stylex';
import { createEffect } from 'solid-js';
import type { ContactFields, ContactState } from '~/shared/contact';
import { base } from '~/styles/base.stylex';
import { landing } from '~/styles/landing.stylex';
import { s } from '~/styles/site.stylex';
import { ContactForm } from '../ContactForm';

/**
 * Plays the background video that matches the colour scheme, slowly, and not at all for visitors
 * who prefer reduced motion. Returns a function that stops listening.
 */
function playBackground(video: HTMLVideoElement) {
  const darkMode = window.matchMedia('(prefers-color-scheme: dark)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function update() {
    if (reducedMotion.matches) {
      video.pause();
      video.removeAttribute('src');
      video.load();
      return;
    }
    video.muted = true;
    video.defaultPlaybackRate = 0.7;
    video.playbackRate = 0.7;
    video.src = darkMode.matches ? '/videos/truck-dark.mp4' : '/videos/truck-light.mp4';
    video.play().catch(() => {});
  }

  update();
  darkMode.addEventListener('change', update);
  reducedMotion.addEventListener('change', update);
  return () => {
    darkMode.removeEventListener('change', update);
    reducedMotion.removeEventListener('change', update);
  };
}

/** Version A: a full-screen video hero, then the About section and the contact form. */
export function VideoLanding(props: {
  state: ContactState;
  fields: ContactFields;
  visitId: string;
}) {
  let video: HTMLVideoElement | undefined;
  createEffect(
    () => video,
    (element) => (element ? playBackground(element) : undefined),
  );

  return (
    <>
      <section {...stylex.attrs(base.element, landing.hero)} aria-labelledby="hero-title">
        {/* The dark-mode video keeps its highlights from glaring: a filter has no CSS equivalent. */}
        <svg
          {...stylex.attrs(base.element, base.icon, landing.videoFilters)}
          width="0"
          height="0"
          aria-hidden="true"
        >
          <defs>
            <filter id="dark-video-highlights" color-interpolation-filters="sRGB">
              <feComponentTransfer>
                <feFuncR type="table" tableValues="0 0.25 0.5 0.6 0.7" />
                <feFuncG type="table" tableValues="0 0.25 0.5 0.6 0.7" />
                <feFuncB type="table" tableValues="0 0.25 0.5 0.6 0.7" />
              </feComponentTransfer>
            </filter>
          </defs>
        </svg>
        <picture
          {...stylex.attrs(base.element, landing.layer, landing.background)}
          aria-hidden="true"
        >
          <source srcset="/videos/truck-dark.jpg" media="(prefers-color-scheme: dark)" />
          <img
            {...stylex.attrs(base.element, landing.layer)}
            src="/videos/truck-light.jpg"
            alt=""
            fetchpriority="high"
          />
        </picture>
        <video
          ref={(element) => (video = element)}
          {...stylex.attrs(base.element, base.anchor, landing.layer, landing.background)}
          autoplay
          muted
          loop
          playsinline
          preload="none"
          aria-hidden="true"
        />
        <div {...stylex.attrs(base.element, landing.layer, landing.overlay)} aria-hidden="true" />
        <h1 id="hero-title" {...stylex.attrs(base.element, base.text, base.anchor, landing.title)}>
          Essor Systems
        </h1>
      </section>
      <div {...stylex.attrs(base.element, s.container)}>
        <section
          id="about"
          {...stylex.attrs(base.element, base.anchor, landing.about)}
          aria-labelledby="about-title"
        >
          <h2
            id="about-title"
            {...stylex.attrs(base.element, base.text, base.anchor, s.sectionTitle)}
          >
            À propos
          </h2>
          <p {...stylex.attrs(base.element, base.text, s.proseText)}>
            Essor Systems conçoit des logiciels sur mesure pour les transporteurs français et
            européens.
          </p>
        </section>
        <ContactForm initial={props.state} fields={props.fields} visitId={props.visitId} />
      </div>
    </>
  );
}
