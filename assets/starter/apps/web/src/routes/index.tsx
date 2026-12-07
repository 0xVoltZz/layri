import { Button } from '@app/ui';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, errorMessage, uncertainWrite } from '@/lib/rpc';
import { useWriteBlocked } from '@/lib/writes';
import { tasksQuery, useAddTask } from '@/features/tasks/queries';
import { TaskItem } from '@/features/tasks/task-item';

export const Route = createFileRoute('/')({
  loader: ({ context }) => context.queryClient.ensureQueryData(tasksQuery),
  component: TasksPage,
});

function TasksPage() {
  const tasks = useQuery(tasksQuery);
  const add = useAddTask();
  const blocked = useWriteBlocked('add-task');
  const input = useRef<HTMLInputElement>(null);
  const draftRevision = useRef(0);
  const submission = useRef<{ revision: number; focus: Element | null } | null>(null);
  const [title, setTitle] = useState('');
  const [reviewed, setReviewed] = useState(false);
  const [validation, setValidation] = useState<string | null>(null);
  const responseFieldError = add.error instanceof ApiError ? add.error.fields.title : undefined;
  const staleFieldError = Boolean(responseFieldError && submission.current?.revision !== draftRevision.current);
  const fieldError = validation ?? (staleFieldError ? undefined : responseFieldError);
  const uncertain = uncertainWrite(add.error);
  useEffect(() => {
    if (responseFieldError && !staleFieldError && document.activeElement === submission.current?.focus) input.current?.focus();
  }, [add.error, responseFieldError, staleFieldError]);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (blocked || (uncertain && !reviewed)) return;
    const submitted = title;
    if (submitted.trim().length < 2 || submitted.trim().length > 120) {
      setValidation('اكتب عنوانًا من حرفين إلى 120 حرفًا.');
      input.current?.focus();
      return;
    }
    setValidation(null);
    setReviewed(false);
    const submittedRevision = draftRevision.current;
    submission.current = { revision: submittedRevision, focus: document.activeElement };
    if (await add.run(submitted)) {
      setTitle((current) => draftRevision.current === submittedRevision && current === submitted ? '' : current);
    }
  };
  const refresh = async () => {
    if (tasks.isFetching) return;
    const result = await tasks.refetch();
    if (result.isSuccess) setReviewed(true);
  };
  return (
    <main className="mx-auto max-w-xl px-4 py-10">
      <h1 className="font-display text-3xl font-bold">المهام</h1>
      <p className="mt-1 text-muted">أضف مهمة، ثم علّمها عند إنجازها.</p>
      <form onSubmit={(event) => void submit(event)} className="mt-6" noValidate>
        <label htmlFor="task-title" className="block font-medium">عنوان المهمة</label>
        <p id="task-title-help" className="mt-1 text-sm text-muted">من حرفين إلى 120 حرفًا.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <input
            ref={input}
            id="task-title"
            name="title"
            value={title}
            onChange={(event) => {
              draftRevision.current++;
              setTitle(event.target.value);
              setValidation(null);
              if (!add.isPending && !uncertain) add.reset();
            }}
            placeholder="عنوان المهمة"
            aria-invalid={Boolean(fieldError)}
            aria-describedby={`task-title-help${fieldError ? ' task-title-error' : ''}`}
            className="min-h-10 min-w-0 flex-[1_1_12rem] rounded-control border border-control-line bg-sheet px-3 placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          />
          <Button type="submit" aria-disabled={blocked || (uncertain && !reviewed)}>
            {add.isPending ? 'جارٍ الإضافة…' : uncertain && reviewed ? 'إرسال مجددًا بعد المراجعة' : 'أضف المهمة'}
          </Button>
        </div>
        {fieldError && <p id="task-title-error" role="alert" className="mt-2 text-sm text-bad">{fieldError}</p>}
        {add.error && !fieldError && (
          <p role="alert" className="mt-2 text-sm text-bad">
            {uncertain ? 'لم نتمكن من تأكيد الإضافة. قد تكون المهمة حُفظت. حدّث القائمة وراجعها قبل إرسالها مجددًا.' : staleFieldError ? 'تعذّر حفظ العنوان السابق. المسودة الحالية لم تُرسل بعد.' : errorMessage(add.error)}
          </p>
        )}
        <p role="status" className="mt-2 text-sm text-muted">{add.isPending ? 'جارٍ إضافة المهمة…' : add.isSuccess ? 'أُضيفت المهمة.' : ''}</p>
        {uncertain && (
          <div className="mt-2">
            <Button tone="quiet" aria-disabled={tasks.isFetching || blocked} onClick={() => void refresh()}>
              {tasks.isFetching ? 'جارٍ تحديث القائمة…' : 'تحديث القائمة قبل إعادة الإرسال'}
            </Button>
            {reviewed && <p role="status" className="mt-2 text-sm text-muted">راجع القائمة. إذا كانت المهمة موجودة، فلا ترسلها مجددًا.</p>}
          </div>
        )}
      </form>
      {tasks.isPending && <p role="status" className="mt-6 text-muted">جارٍ تحميل المهام…</p>}
      {tasks.isError && (
        <div className="mt-6">
          <p role="alert" className="text-bad">تعذّر تحديث القائمة. {errorMessage(tasks.error)}</p>
          <Button tone="quiet" className="mt-2" aria-disabled={tasks.isFetching} onClick={() => void refresh()}>تحديث القائمة</Button>
        </div>
      )}
      {tasks.data && (
        <>
          <ul aria-label="قائمة المهام" className="mt-6 divide-y divide-line rounded-card border border-line bg-sheet">
            {tasks.data.map((task) => <TaskItem key={task.id} task={task} />)}
            {tasks.data.length === 0 && <li className="px-4 py-6 text-center text-muted">لا توجد مهام بعد. أضف أول مهمة من النموذج.</li>}
          </ul>
          <p className="mt-3 text-sm text-muted">
            المنجز: <span className="num">{tasks.data.filter((task) => task.done).length}</span> من <span className="num">{tasks.data.length}</span>
          </p>
        </>
      )}
    </main>
  );
}
