import { Button } from '@app/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter, type ErrorComponentProps } from '@tanstack/react-router';
import { useState } from 'react';
import { errorMessage } from '@/lib/rpc';

export function PageLoading() {
  return <main className="mx-auto max-w-xl px-4 py-10"><p role="status">جارٍ تحميل البيانات…</p></main>;
}

export function PageError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const qc = useQueryClient();
  const [pending, setPending] = useState(false);
  const retry = async () => {
    if (pending) return;
    setPending(true);
    try {
      await qc.resetQueries();
      await router.invalidate();
      reset();
    } finally {
      setPending(false);
    }
  };
  return (
    <main className="mx-auto max-w-xl px-4 py-10">
      <h1 className="font-display text-2xl font-bold">تعذّر تحميل الصفحة</h1>
      <p role="alert" className="mt-2 text-bad">{errorMessage(error)}</p>
      <Button className="mt-4" aria-disabled={pending} onClick={() => void retry()}>
        {pending ? 'جارٍ التحميل…' : 'إعادة تحميل البيانات'}
      </Button>
    </main>
  );
}
