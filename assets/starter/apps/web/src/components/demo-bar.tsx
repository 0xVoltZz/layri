import { Button } from '@app/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { linksQuery, useReset } from '@/lib/demo';
import { errorMessage, uncertainWrite } from '@/lib/rpc';
import { useWriteBlocked } from '@/lib/writes';
import { tasksQuery } from '@/features/tasks/queries';

export function DemoBar() {
  const links = useQuery(linksQuery);
  const reset = useReset();
  const qc = useQueryClient();
  const busy = useWriteBlocked('reset');
  const [reviewed, setReviewed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  const uncertain = uncertainWrite(reset.error);
  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setReadError(null);
    try {
      await qc.fetchQuery({ ...tasksQuery, staleTime: 0 });
      setReviewed(true);
      reset.clearRefreshError();
    } catch (error) {
      setReadError(errorMessage(error));
    } finally {
      setRefreshing(false);
    }
  };
  const start = () => {
    if (busy || refreshing || (uncertain && !reviewed)) return;
    setReviewed(false);
    setReadError(null);
    void reset.run('fresh');
  };
  return (
    <div className="border-b border-line bg-accent-soft px-4 py-2 text-sm">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="font-semibold text-accent">نسخة تجريبية · بيانات توضيحية</span>
        {links.data?.public && (
          <a className="text-muted underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-accent" href={links.data.public} target="_blank" rel="noreferrer">
            رابط المشاركة
          </a>
        )}
        <Button tone="quiet" className="ms-auto min-h-8 px-3 text-sm" aria-disabled={busy || refreshing || (uncertain && !reviewed)} onClick={start}>
          {reset.isPending ? 'جارٍ البدء من جديد…' : uncertain && reviewed ? 'إعادة الضبط بعد المراجعة' : 'ابدأ من جديد'}
        </Button>
      </div>
      <p role="status" className="mt-1 text-muted">{reset.isPending ? 'جارٍ إعادة البيانات إلى البداية…' : reset.isSuccess ? 'أُعيدت البيانات إلى البداية.' : ''}</p>
      {reset.error && (
        <p role="alert" className="mt-2 text-bad">
          {uncertain ? 'لم نتمكن من تأكيد إعادة الضبط. حدّث القائمة وراجعها قبل أن تقرر إعادة الضبط مرة أخرى.' : errorMessage(reset.error)}
        </p>
      )}
      {(uncertain || reset.refreshError) && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {reset.refreshError && <p role="alert" className="text-bad">تمت إعادة الضبط، لكن تعذّر تحديث القائمة.</p>}
          <Button tone="quiet" aria-disabled={refreshing || busy} onClick={() => void refresh()}>
            {refreshing ? 'جارٍ تحديث القائمة…' : 'تحديث القائمة فقط'}
          </Button>
          {reviewed && uncertain && <p role="status">القائمة محدّثة. إعادة الضبط مرة أخرى ستحذف التغييرات الحالية.</p>}
        </div>
      )}
      {readError && <p role="alert" className="mt-2 text-bad">{readError}</p>}
    </div>
  );
}
