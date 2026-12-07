import { useMutation, type UseMutationOptions } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';

const active = new Set<string>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

function blocked(key: string) {
  return key === 'reset' ? active.size > 0 : active.has('reset') || active.has(key);
}

export function useWriteBlocked(key: string) {
  return useSyncExternalStore(subscribe, () => blocked(key), () => false);
}

/** The synchronous claim covers repeated events before React renders the pending state. */
export function useWrite<TData, TVariables>(key: string, options: UseMutationOptions<TData, Error, TVariables>) {
  const mutation = useMutation({ ...options, networkMode: 'always', retry: false });
  const run = async (variables: TVariables) => {
    if (blocked(key)) return false;
    active.add(key);
    notify();
    try {
      await mutation.mutateAsync(variables);
      return true;
    } catch {
      return false;
    } finally {
      active.delete(key);
      notify();
    }
  };
  return { ...mutation, run };
}
