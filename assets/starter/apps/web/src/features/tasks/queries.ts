// Tasks area: the list query and the add and tick-off mutations.
import { queryOptions, useQueryClient } from '@tanstack/react-query';
import type { InferResponseType } from 'hono/client';
import { api, isRecord, unwrap } from '@/lib/rpc';
import { useWrite } from '@/lib/writes';

export type Task = InferResponseType<typeof api.tasks.$get>[number];
const validTask = (value: unknown): value is Task => isRecord(value)
  && typeof value.id === 'string' && typeof value.title === 'string'
  && typeof value.done === 'boolean' && typeof value.createdAt === 'string';
export const tasksQuery = queryOptions({
  queryKey: ['tasks'],
  queryFn: ({ signal }) => unwrap(api.tasks.$get({}, { init: { signal } }), (body) => Array.isArray(body) && body.every(validTask)),
});

export function useAddTask() {
  const qc = useQueryClient();
  return useWrite('add-task', {
    mutationFn: (title: string) => unwrap(api.tasks.$post({ json: { title } }), validTask),
    onSuccess: async (task) => {
      await qc.cancelQueries({ queryKey: tasksQuery.queryKey });
      qc.setQueryData(tasksQuery.queryKey, (old) => [task, ...(old ?? []).filter((row) => row.id !== task.id)]);
      await qc.invalidateQueries({ queryKey: tasksQuery.queryKey });
    },
  });
}

export function useSetDone(id: string) {
  const qc = useQueryClient();
  return useWrite(`task:${id}`, {
    mutationFn: (done: boolean) => unwrap(api.tasks[':id'].$patch({ param: { id }, json: { done } }), validTask),
    onSuccess: async (task) => {
      await qc.cancelQueries({ queryKey: tasksQuery.queryKey });
      qc.setQueryData(tasksQuery.queryKey, (old) => old?.map((row) => row.id === task.id ? task : row));
      await qc.invalidateQueries({ queryKey: tasksQuery.queryKey });
    },
  });
}
