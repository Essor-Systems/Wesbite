import { queryOptions } from '@tanstack/solid-query';
import {
  getErasures,
  getMessages,
  getReport,
  getVariants,
  searchPerson,
} from '~/functions/admin.functions';
import type { PeriodDays } from '~/shared/admin';

/**
 * The dashboard's data, as TanStack Query options. Route loaders prefetch them on the server and
 * components read them, so the pages render with data and then refresh by polling.
 */
export const reportQuery = (days: PeriodDays) =>
  queryOptions({
    queryKey: ['admin', 'report', days],
    queryFn: () => getReport({ data: { days } }),
    refetchInterval: 60_000,
  });

export const variantsQuery = () =>
  queryOptions({
    queryKey: ['admin', 'variants'],
    queryFn: () => getVariants(),
    refetchInterval: 60_000,
  });

export const messagesQuery = () =>
  queryOptions({
    queryKey: ['admin', 'messages'],
    queryFn: () => getMessages(),
    refetchInterval: 30_000,
  });

export const erasuresQuery = () =>
  queryOptions({ queryKey: ['admin', 'erasures'], queryFn: () => getErasures() });

/** What an erasure of this person would delete. Never cached: it must reflect the database now. */
export const personQuery = (q: string) =>
  queryOptions({
    queryKey: ['admin', 'person', q],
    queryFn: () => searchPerson({ data: { q } }),
    staleTime: 0,
    gcTime: 0,
  });
