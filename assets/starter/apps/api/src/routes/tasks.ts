// Example router: parses input and calls the task service; mounted at /api/tasks.
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../lib/types';
import { validate } from '../lib/validate';
import { addTask, listTasks, setDone } from '../services/tasks';
import { boundedJson } from '../middleware/body';
import { sandbox } from '../middleware/sandbox';

const newTask = z.object({ title: z.string().trim().min(2, 'اكتب عنواناً من حرفين على الأقل.').max(120, 'العنوان أطول من 120 حرفاً.') });

export const tasks = new Hono<AppEnv>()
  .get('/', sandbox(), async (c) => c.json(await listTasks(c.var.db)))
  .post('/', boundedJson, validate('json', newTask), sandbox({ write: true }), async (c) => c.json(await addTask(c.var.db, c.req.valid('json').title), 201))
  .patch('/:id', boundedJson, validate('param', z.object({ id: z.string().min(1).max(80) })), validate('json', z.object({ done: z.boolean() })), sandbox({ write: true }), async (c) =>
    c.json(await setDone(c.var.db, c.req.param('id'), c.req.valid('json').done)),
  );
