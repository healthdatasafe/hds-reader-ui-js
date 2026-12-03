import { useReaderQuota } from 'hds-forms-js/conversation';
import type { ReaderQuotaResult } from 'hds-forms-js/conversation';
import type { ReaderQuotaState } from 'hds-lib';
import type { ReaderClient } from './client';

/**
 * What the Reader can be asked now, for a session host (hds-forms-js `useReaderQuota`, plan 128 phase Q): the sessions
 * server's `GET /state` with the client's key (live; polled every 30 s while the page is shown, never recorded) and the
 * run's latest answer. A replay asks nothing of the Reader: `unknown`, everything is offered. Show `ReaderQuotaNotice`
 * (hds-forms-js) in place of the control `allows` refuses.
 */
export function useRunQuota (client: ReaderClient | null | undefined, run: { quota: ReaderQuotaState | null }): ReaderQuotaResult {
  return useReaderQuota({
    server: client?.mode === 'live' ? client.quotaServer ?? null : null,
    envelope: run.quota == null ? null : run
  });
}
