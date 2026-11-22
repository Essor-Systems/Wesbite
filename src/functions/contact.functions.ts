import { createServerFn } from '@tanstack/solid-start';
import { readContactPost } from '~/shared/contact';
import { submitContact } from '~/server/contact.server';
import { runServer } from '~/server/runtime.server';
import { visitorContext } from '~/server/visit.server';

/** The contact form, posted from the page. Returns the outcome to show, never throws for a bad form. */
export const sendContact = createServerFn({ method: 'POST' })
  .validator((data: unknown) => {
    if (!(data instanceof FormData)) throw new Error('Expected form data');
    return readContactPost(data);
  })
  .handler(({ data }) => runServer(submitContact({ post: data, ...visitorContext() })));
