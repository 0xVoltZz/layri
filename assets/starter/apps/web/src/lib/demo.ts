import { queryOptions, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import type { InferRequestType } from 'hono/client';
import { api, errorMessage, isRecord, unwrap } from './rpc';
import { useWrite } from './writes';
import { tasksQuery } from '@/features/tasks/queries';

export type Preset = InferRequestType<typeof api.demo.reset.$post>['json']['preset'];
const validIdentity = (value: unknown) => isRecord(value) && (value.preset === 'fresh' || value.preset === 'ready');
export const meQuery = queryOptions({
  queryKey: ['demo', 'me'],
  queryFn: ({ signal }) => unwrap(api.demo.me.$get({}, { init: { signal } }), validIdentity),
});
export const linksQuery = queryOptions({
  queryKey: ['demo', 'links'],
  queryFn: () => unwrap(api.demo.links.$get(), (body) => isRecord(body) && (body.public === null || typeof body.public === 'string')),
  staleTime: 60_000,
});

/** A refresh failure after a confirmed reset must never repeat the reset POST. */
export function useReset() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const mutation = useWrite('reset', {
    mutationFn: (preset: Preset) => unwrap(api.demo.reset.$post({ json: { preset } }), validIdentity),
    onMutate: () => { setRefreshError(null); },
    onSuccess: async (me) => {
      qc.setQueryData(meQuery.queryKey, me);
      try {
        await qc.cancelQueries({ queryKey: tasksQuery.queryKey });
        await qc.resetQueries({ queryKey: tasksQuery.queryKey }, { throwOnError: true });
        await navigate({ to: '/' });
      } catch (error) {
        setRefreshError(errorMessage(error));
      }
    },
  });
  return { ...mutation, refreshError, clearRefreshError: () => setRefreshError(null) };
}
