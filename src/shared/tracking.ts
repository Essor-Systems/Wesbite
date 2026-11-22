/**
 * What the browser tracker reports. Kept free of imports, because the page ships this module and
 * the schema library behind `analytics.ts` would come with it.
 */

/** Events the browser may report. Form outcomes are only recorded by the server. */
export const CLIENT_EVENT_TYPES = [
  'page_view',
  'navigate',
  'form_start',
  'form_field',
  'form_attempt',
  'scroll_depth',
  'engagement',
] as const;
export type ClientEventType = (typeof CLIENT_EVENT_TYPES)[number];

/** How far down the page a visitor has scrolled, in percent. */
export const SCROLL_MARKS = [25, 50, 75, 100] as const;
export type ScrollMark = (typeof SCROLL_MARKS)[number];

/** The fields each browser event carries. Adding a client event type requires listing it here. */
type ClientEventFields = {
  /** The referrer's host (or `direct`), and the viewport width in pixels. */
  page_view: { target: string; value: number };
  /** The page path or host a link leads to. */
  navigate: { target: string };
  /** The name of a form field, never what was typed in it. */
  form_start: { target: string };
  form_field: { target: string };
  form_attempt: Record<never, never>;
  scroll_depth: { value: ScrollMark };
  /** Milliseconds of active time since the last report. */
  engagement: { value: number };
};

/** An event as the browser builds it: the type decides which fields it has. */
export type TrackedEvent = {
  [T in ClientEventType]: { type: T } & ClientEventFields[T];
}[ClientEventType];
