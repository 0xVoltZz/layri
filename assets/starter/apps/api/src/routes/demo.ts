// Demo controls: the visitor's sandbox, a reset to a preset, and the public link to share.
import { Hono } from 'hono';
import { z } from 'zod';
import { PRESETS } from '../db/seed';
import { publicLink } from '../lib/links';
import type { AppEnv } from '../lib/types';
import { validate } from '../lib/validate';
import { reset } from '../services/sandbox';
import { boundedJson } from '../middleware/body';
import { sandbox } from '../middleware/sandbox';

export const demo = new Hono<AppEnv>()
  .get('/me', sandbox(), (c) => c.json({ preset: c.var.box.preset }))
  .post('/reset', boundedJson, validate('json', z.object({ preset: z.enum(PRESETS) })), sandbox({ write: true, reset: true }), async (c) => {
    const box = await reset(c.var.db, c.var.box.id, c.req.valid('json').preset);
    return c.json({ preset: box.preset });
  })
  .get('/links', async (c) => c.json({ public: await publicLink() }));
