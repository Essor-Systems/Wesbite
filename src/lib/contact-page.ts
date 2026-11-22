import type { AstroGlobal } from 'astro';
import { recordServerEvent } from './analytics';
import { emptyContactFields, submitContact, type ContactState } from './contact';
import { isUuid, type Variant } from './experiment';
import { notifyMessage } from './messages';
import { notifyConfig, runDb } from './runtime';

/** Runs the contact form POST for a landing page and logs its outcome for the A/B test. */
export async function handleContactPage(Astro: AstroGlobal, variant: Variant) {
  Astro.response.headers.set('Cache-Control', 'no-store');
  let state: ContactState = { kind: 'idle' };
  let fields = emptyContactFields();
  let visitId: string = crypto.randomUUID();
  if (Astro.request.method === 'POST') {
    const result = await runDb(
      submitContact({ request: Astro.request, publicOrigin: Astro.site?.origin, variant }),
    );
    state = result.state;
    fields = result.fields;
    if (state.kind === 'error') Astro.response.status = state.status;
    // The visitor does not wait for the email. A failed notification is retried by the
    // scheduled job, and the message is already listed in /admin/messages.
    if (result.messageId) {
      const notification = runDb(notifyMessage(result.messageId, notifyConfig())).catch(
        (error: unknown) => console.error('Could not notify the team', error),
      );
      Astro.locals.cfContext.waitUntil(notification);
    }
    // A re-rendered form keeps its visit, so the outcome joins the visit's other events.
    if (isUuid(result.visitId)) {
      visitId = result.visitId;
      await runDb(
        recordServerEvent({
          visitId,
          visitorId: Astro.locals.visitorId ?? null,
          variant,
          type: state.kind === 'success' ? 'form_submitted' : 'form_error',
          target: state.kind === 'error' ? String(state.status) : undefined,
        }),
      ).catch((error: unknown) => console.error('Could not log the form outcome', error));
    }
  }
  return { state, fields, visitId };
}
