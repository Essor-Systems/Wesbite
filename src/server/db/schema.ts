import { sql } from 'drizzle-orm';
import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import type { EventType } from '~/shared/analytics';
import type { Variant } from '~/shared/experiment';

export type NotifyStatus = 'pending' | 'sending' | 'sent' | 'failed';

/**
 * Visitor behaviour log for the landing page A/B test.
 * Mirrors migrations/0001_events.sql and the index added in 0003_erasures.sql.
 */
export const events = sqliteTable(
  'events',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    visitId: text('visit_id').notNull(),
    visitorId: text('visitor_id'),
    variant: text('variant').$type<Variant>().notNull(),
    type: text('type').$type<EventType>().notNull(),
    target: text('target'),
    value: integer('value'),
    /** Milliseconds since the epoch. */
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    index('events_visit_id').on(table.visitId),
    index('events_created_at').on(table.createdAt),
    index('events_visitor_id').on(table.visitorId),
  ],
);

/**
 * Contact form messages, stored before the team is notified so a failed email never loses a
 * request. Mirrors migrations/0002_contact_messages.sql and 0003_erasures.sql.
 */
export const contactMessages = sqliteTable(
  'contact_messages',
  {
    /** The form's submission UUID, so a resubmitted form is stored once. */
    id: text('id').primaryKey(),
    createdAt: integer('created_at').notNull(),
    name: text('name').notNull(),
    company: text('company').notNull(),
    email: text('email').notNull(),
    phone: text('phone').notNull(),
    message: text('message').notNull(),
    /** The landing page version and visit that sent it, when known. */
    variant: text('variant').$type<Variant>(),
    visitId: text('visit_id'),
    notifyStatus: text('notify_status').$type<NotifyStatus>().notNull().default('pending'),
    notifyAttempts: integer('notify_attempts').notNull().default(0),
    notifyUpdatedAt: integer('notify_updated_at'),
    notifyError: text('notify_error'),
  },
  (table) => [
    index('contact_messages_created_at').on(table.createdAt),
    index('contact_messages_notify').on(table.notifyStatus, table.createdAt),
    index('contact_messages_email').on(sql`lower(${table.email})`),
    index('contact_messages_visit_id').on(table.visitId),
  ],
);

/**
 * Proof that erasure requests were carried out. It records who ran each one and how much was
 * deleted, but nothing about the person whose data was deleted. Mirrors 0003_erasures.sql.
 */
export const erasures = sqliteTable(
  'erasures',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    createdAt: integer('created_at').notNull(),
    admin: text('admin').notNull(),
    messagesDeleted: integer('messages_deleted').notNull(),
    eventsDeleted: integer('events_deleted').notNull(),
  },
  (table) => [index('erasures_created_at').on(table.createdAt)],
);

/**
 * Whether each landing page variant participates in random A/B assignment. Variants with no row
 * default to enabled. Mirrors 0004_variant_settings.sql.
 */
export const variantSettings = sqliteTable('variant_settings', {
  variant: text('variant').$type<Variant>().primaryKey(),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  updatedAt: integer('updated_at').notNull(),
  updatedBy: text('updated_by').notNull(),
});
