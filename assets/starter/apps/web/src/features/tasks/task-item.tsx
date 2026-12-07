import { Button } from '@app/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { errorMessage, uncertainWrite } from '@/lib/rpc';
import { useWriteBlocked } from '@/lib/writes';
import { tasksQuery, useSetDone, type Task } from './queries';

export function TaskItem({ task }: { task: Task }) {
  const update = useSetDone(task.id);
  const blocked = useWriteBlocked(`task:${task.id}`);
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  const id = `task-${task.id}`;
  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setReadError(null);
    try {
      await qc.fetchQuery({ ...tasksQuery, staleTime: 0 });
      update.reset();
    } catch (error) {
      setReadError(errorMessage(error));
    } finally {
      setRefreshing(false);
    }
  };
  return (
    <li className="min-w-0 px-4 py-3">
      <label htmlFor={id} className="flex min-h-8 min-w-0 cursor-pointer items-center gap-3">
        <input
          id={id}
          type="checkbox"
          name={`done-${task.id}`}
          checked={update.isPending ? update.variables ?? task.done : task.done}
          aria-disabled={blocked || refreshing}
          onClick={(event) => { if (blocked || refreshing) event.preventDefault(); }}
          onChange={(event) => {
            if (blocked || refreshing) return;
            setReadError(null);
            void update.run(event.target.checked);
          }}
          aria-describedby={update.error ? `${id}-error` : undefined}
          className="size-5 shrink-0 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-disabled:cursor-wait"
        />
        <span dir="auto" className={`min-w-0 wrap-anywhere ${task.done ? 'text-muted line-through' : ''}`}>{task.title}</span>
      </label>
      <p role="status" className="text-sm text-muted">
        {update.isPending ? 'جارٍ حفظ الحالة…' : update.isSuccess ? 'حُفظت الحالة.' : ''}
      </p>
      {update.error && (
        <div className="mt-2">
          <p id={`${id}-error`} role="alert" className="text-sm text-bad">
            {uncertainWrite(update.error) ? 'لم نتمكن من تأكيد الحالة. حدّث القائمة للتحقق، ثم اختر الحالة المطلوبة.' : errorMessage(update.error)}
          </p>
          <Button tone="quiet" className="mt-2 text-sm" aria-disabled={blocked || refreshing} onClick={() => void refresh()}>
            {refreshing ? 'جارٍ التحديث…' : 'تحديث حالة المهمة'}
          </Button>
        </div>
      )}
      {readError && <p role="alert" className="mt-2 text-sm text-bad">{readError}</p>}
    </li>
  );
}
