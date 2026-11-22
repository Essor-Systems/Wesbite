import {
  Info,
  Mail,
  MailCheck,
  MailClock,
  MailExclamationPoint,
  Phone,
  UserX,
  type LucideIcon,
} from '@lucide/solid';
import { useQuery } from '@tanstack/solid-query';
import { createFileRoute, Link } from '@tanstack/solid-router';
import * as stylex from '@stylexjs/stylex';
import parsePhoneNumber from 'libphonenumber-js/min';
import { For, Show } from 'solid-js';
import { AdminHeader } from '~/components/admin/AdminHeader';
import { Icon } from '~/components/Icon';
import { ADMIN_DESCRIPTION, seo } from '~/lib/seo';
import { messagesQuery } from '~/queries/admin';
import { ERASURE_PATH } from '~/shared/admin';
import { VARIANT_LABELS } from '~/shared/experiment';
import { count, dateTimeFull } from '~/shared/format';
import type { Notification, StoredMessage } from '~/shared/messages';
import { admin, inbox } from '~/styles/admin.stylex';
import { base } from '~/styles/base.stylex';
import { s } from '~/styles/site.stylex';

export const Route = createFileRoute('/admin/messages')({
  loader: ({ context }) => context.queryClient.ensureQueryData(messagesQuery()),
  head: () =>
    seo({
      title: 'Messages — Administration Essor Systems',
      description: ADMIN_DESCRIPTION,
      noindex: true,
    }),
  component: Messages,
});

const displayPhone = (phone: string) => parsePhoneNumber(phone)?.formatInternational() ?? phone;
const replyLink = (message: StoredMessage) =>
  `mailto:${message.email}?subject=${encodeURIComponent('Votre demande auprès d’Essor Systems')}`;

interface Badge {
  icon: LucideIcon;
  label: string;
  problem: boolean;
}

/** One badge per lifecycle state. Waiting states show nothing when notifications are off. */
function badge(notification: Notification, notifying: boolean): Badge | undefined {
  switch (notification.status) {
    case 'sent':
      return { icon: MailCheck, label: 'Notifié par courriel', problem: false };
    case 'abandoned':
      return {
        icon: MailExclamationPoint,
        label: `Courriel non envoyé (${notification.error})`,
        problem: true,
      };
    case 'retrying':
      return {
        icon: MailExclamationPoint,
        label: `Courriel en échec, nouvel essai prévu (${notification.error})`,
        problem: true,
      };
    case 'pending':
    case 'sending':
      return notifying
        ? { icon: MailClock, label: 'Courriel en cours d’envoi', problem: false }
        : undefined;
    default:
      return notification satisfies never;
  }
}

function Messages() {
  const identity = Route.useRouteContext({ select: (context) => context.admin });
  // Loaded by the route, then refreshed every 30 seconds, so new messages appear on their own.
  const inboxQuery = useQuery(() => messagesQuery());

  return (
    <Show when={inboxQuery.data}>
      {(data) => (
        <>
          <AdminHeader
            title="Messages reçus"
            subtitle={`${count.format(data().total)} message${data().total > 1 ? 's' : ''} par le formulaire de contact · conservés 3 ans`}
            identity={identity()}
            current="messages"
          />

          <Show when={!data().notifying}>
            <p {...stylex.attrs(base.element, base.text, inbox.banner)} role="status">
              <Icon of={Info} size={18} />
              <span {...stylex.attrs(base.element)}>
                Les notifications par courriel ne sont pas activées : les nouveaux messages arrivent
                uniquement sur cette page. Le README explique comment les envoyer aussi à
                contact@essorsystems.com.
              </span>
            </p>
          </Show>

          <Show
            when={data().messages.length > 0}
            fallback={
              <p {...stylex.attrs(base.element, base.text, admin.empty)}>
                Aucun message pour l’instant.
              </p>
            }
          >
            <ol {...stylex.attrs(base.element, inbox.list)}>
              <For each={data().messages}>
                {(message) => (
                  <li {...stylex.attrs(base.element)}>
                    <MessageCard message={message} notifying={data().notifying} />
                  </li>
                )}
              </For>
            </ol>
          </Show>
        </>
      )}
    </Show>
  );
}

function MessageCard(props: { message: StoredMessage; notifying: boolean }) {
  const status = () => badge(props.message.notification, props.notifying);
  return (
    <article
      {...stylex.attrs(base.element, inbox.card)}
      aria-labelledby={`message-${props.message.id}`}
    >
      <div {...stylex.attrs(base.element, inbox.head)}>
        <h2
          id={`message-${props.message.id}`}
          {...stylex.attrs(base.element, base.text, inbox.name)}
        >
          {props.message.name} · {props.message.company}
        </h2>
        <time
          datetime={new Date(props.message.createdAt).toISOString()}
          {...stylex.attrs(base.element, admin.muted)}
        >
          {dateTimeFull.format(props.message.createdAt)}
        </time>
      </div>
      <div {...stylex.attrs(base.element, inbox.contacts)}>
        <a
          href={replyLink(props.message)}
          {...stylex.attrs(base.element, base.link, s.inlineLink, inbox.contact)}
        >
          <Icon of={Mail} />
          {props.message.email}
        </a>
        <a
          href={`tel:${props.message.phone}`}
          {...stylex.attrs(base.element, base.link, s.inlineLink, inbox.contact)}
        >
          <Icon of={Phone} />
          {displayPhone(props.message.phone)}
        </a>
      </div>
      <p {...stylex.attrs(base.element, base.text, inbox.body)}>{props.message.message}</p>
      <div {...stylex.attrs(base.element, inbox.foot)}>
        <Show when={props.message.variant}>
          {(variant) => (
            <span {...stylex.attrs(base.element)}>Page {VARIANT_LABELS[variant()]}</span>
          )}
        </Show>
        <Show when={status()}>
          {(current) => (
            <span
              {...stylex.attrs(base.element, inbox.badge, current().problem && inbox.badgeProblem)}
            >
              <Icon of={current().icon} size={14} />
              {current().label}
            </span>
          )}
        </Show>
        <Link
          to={ERASURE_PATH}
          search={{ q: props.message.email }}
          {...stylex.attrs(base.element, base.link, s.inlineLink, inbox.erase)}
        >
          <Icon of={UserX} size={14} />
          Effacer les données de cette personne
        </Link>
      </div>
    </article>
  );
}
