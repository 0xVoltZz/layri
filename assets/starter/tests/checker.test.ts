import { afterEach, describe, expect, test } from 'bun:test';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('../scripts/check-code.ts', import.meta.url));
const fixtures: string[] = [];
const fixture = () => {
  const dir = mkdtempSync(join(tmpdir(), 'layri-checker-'));
  fixtures.push(dir);
  return dir;
};
const run = (cwd: string, ...targets: string[]) => {
  const result = Bun.spawnSync([process.execPath, checker, ...targets], { cwd });
  return { code: result.exitCode, text: result.stdout.toString() + result.stderr.toString() };
};
afterEach(() => fixtures.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('checker input and source-length failures', () => {
  test('fails for missing targets even when another target is valid', () => {
    const dir = fixture();
    writeFileSync(join(dir, 'valid.ts'), 'export const valid = true;\n');
    expect(run(dir, 'missing').code).toBe(1);
    expect(run(dir, 'valid.ts', 'missing').code).toBe(1);
  });

  test('fails for empty, unsupported and generated-only targets', () => {
    const dir = fixture();
    mkdirSync(join(dir, 'empty'));
    writeFileSync(join(dir, 'README.md'), '# A document\n');
    writeFileSync(join(dir, 'routeTree.gen.ts'), 'export {};\n');
    expect(run(dir, 'empty').code).toBe(1);
    expect(run(dir, 'README.md').code).toBe(1);
    expect(run(dir, 'routeTree.gen.ts').code).toBe(1);
  });

  test('reports unreadable inputs rather than claiming success', () => {
    const dir = fixture();
    symlinkSync(join(dir, 'absent.ts'), join(dir, 'broken.ts'));
    expect(run(dir, 'broken.ts').code).toBe(1);
    const path = join(dir, 'private.ts');
    writeFileSync(path, 'export {};\n');
    chmodSync(path, 0);
    try {
      if (process.getuid?.() !== 0) expect(run(dir, 'private.ts').code).toBe(1);
    } finally {
      chmodSync(path, 0o600);
    }
  });

  test('checks real source and fails above 400 lines', () => {
    const dir = fixture();
    writeFileSync(join(dir, 'valid.ts'), 'export {};\n');
    expect(run(dir, 'valid.ts').code).toBe(0);
    writeFileSync(join(dir, 'long.ts'), Array.from({ length: 401 }, (_, i) => `export const v${i} = ${i};`).join('\n'));
    const result = run(dir, 'long.ts');
    expect(result.code).toBe(1);
    expect(result.text).toContain('[file-length]');
  });
});

describe('preserved comments', () => {
  test('license notices remain intact and are exempt from style and length limits', () => {
    const dir = fixture();
    const content = `/*!\n * Copyright Example contributors\n * SPDX-License-Identifier: MIT\n${' * Required license text.\n'.repeat(401)} */\nexport {};\n`;
    const path = join(dir, 'licensed.ts');
    writeFileSync(path, content);
    const result = run(dir, 'licensed.ts');
    expect(result.code).toBe(0);
    expect(result.text).not.toContain('[advisory:');
    expect(readFileSync(path, 'utf8')).toBe(content);
  });

  test('an inline license notice cannot conceal source lines', () => {
    const dir = fixture();
    writeFileSync(join(dir, 'inline.ts'), Array.from({ length: 401 }, (_, i) => `/*! Copyright Example */ export const v${i} = ${i};`).join('\n'));
    expect(run(dir, 'inline.ts').code).toBe(1);
  });

  test('preserves line-comment licenses and tooling directives', () => {
    const dir = fixture();
    writeFileSync(join(dir, 'directives.ts'), '// Copyright Example\n// Licensed under MIT.\n// See LICENSE.md.\n// Previously required notice.\n\n// @ts-expect-error fixture of a required compiler directive\n// The following call illustrates the preserved directive.\n// It is intentionally several lines long.\n// Keep the directive associated with this statement.\nvalue();\n');
    const result = run(dir, 'directives.ts');
    expect(result.code).toBe(0);
    expect(result.text).not.toContain('[advisory:');
  });

  test('necessary explanations and JSX URLs cannot fail the build', () => {
    const dir = fixture();
    const content = '/**\n * Keeps both writes in one transaction.\n * Previously accepted records remain valid.\n * See docs/contracts.md for the external contract.\n * A failure must roll back both writes.\n */\nexport const view = <p>https://example.test/previously</p>;\n';
    const path = join(dir, 'view.tsx');
    writeFileSync(path, content);
    const result = run(dir, 'view.tsx');
    expect(result.code).toBe(0);
    expect(result.text).toContain('[advisory:');
    expect(readFileSync(path, 'utf8')).toBe(content);
  });
});

describe('comment language checks', () => {
  test.each([
    ['line', 'export const value = 1; // شرح القيمة\n'],
    ['block', '/* شرح القيمة */\nexport const value = 1;\n'],
    ['JSDoc', '/**\n * وصف الدالة\n */\nexport function value() {}\n'],
    ['JSX', 'export const view = <p>{/* شرح الواجهة */}مرحبا</p>;\n'],
    ['template expression', 'export const value = `مرحبا ${/* شرح العملية */ 1}`;\n'],
    ['directive', '// @ts-expect-error شرح سبب التجاهل\nvalue();\n'],
    ['next to directive', '// @ts-ignore\n// شرح العملية\nvalue();\n'],
    ['preserve bang', '/*! شرح عادي */\nexport const value = 1;\n'],
  ])('rejects Arabic in %s comments without changing the file', (_label, source) => {
    const dir = fixture();
    const path = join(dir, 'sample.tsx');
    writeFileSync(path, source);
    const result = run(dir, 'sample.tsx');
    expect(result.code).toBe(1);
    expect(result.text).toContain('[comment-language]');
    expect(readFileSync(path, 'utf8')).toBe(source);
  });

  test('preserves Arabic UI, fixtures, regex literals, templates, and comment-shaped JSX text', () => {
    const dir = fixture();
    const source = [
      'export const label = "/* مرحبا */ // نص";',
      'export const fixture = { title: "المهمة" };',
      'export const pattern = /[/*]مرحبا[//]/u;',
      'if (true) /[//]مرحبا/.test(label);',
      'export const text = `مرحبا ${1}/* نص */`;',
      'export const view = <section><p>/* نص واجهة */</p><p>// مرحبا</p>',
      '<p>{label}/* نص */</p><p>https://example.test/مرحبا</p></section>;',
      '// Keep the original label for retry feedback.',
    ].join('\n');
    writeFileSync(join(dir, 'sample.tsx'), source);
    const result = run(dir, 'sample.tsx');
    expect(result.code).toBe(0);
    expect(result.text).not.toContain('[comment-language]');
  });

  test('preserves required block and contiguous line license notices verbatim', () => {
    const dir = fixture();
    const source = '/*!\n * Copyright Example contributors\n * نص الترخيص الأصلي\n */\n\n// SPDX-License-Identifier: MIT\n// نص الترخيص الأصلي\n\nexport const value = 1;\n';
    const path = join(dir, 'licensed.ts');
    writeFileSync(path, source);
    expect(run(dir, 'licensed.ts').code).toBe(0);
    expect(readFileSync(path, 'utf8')).toBe(source);
  });

  test.each([
    '// Copyright Example\n\n// شرح مؤلف\nexport {};\n',
    '// Copyright Example\nexport {}; // شرح مؤلف\n',
    '// Copyright Example\n// @ts-ignore\n// شرح مؤلف\nvalue();\n',
  ])('ends a line notice before ordinary comments separated by a boundary', (source) => {
    const dir = fixture();
    writeFileSync(join(dir, 'notice.ts'), source);
    const result = run(dir, 'notice.ts');
    expect(result.code).toBe(1);
    expect(result.text).toContain('[comment-language]');
  });

  test('requires an installed compiler API for JS/TS, but not for CSS-only checks', () => {
    const dir = fixture();
    const isolated = join(dir, 'check-code.ts');
    writeFileSync(isolated, readFileSync(checker));
    writeFileSync(join(dir, 'sample.ts'), 'export const value = 1;\n');
    writeFileSync(join(dir, 'style.css'), '/* وصف يحتاج مراجعة يدوية */\nbody { color: red; }\n');
    const missing = Bun.spawnSync([process.execPath, isolated, 'sample.ts'], { cwd: dir });
    expect(missing.exitCode).toBe(1);
    expect(missing.stdout.toString()).toContain('[comment-parser]');
    const css = Bun.spawnSync([process.execPath, isolated, 'style.css'], { cwd: dir });
    expect(css.exitCode).toBe(0);
    expect(css.stdout.toString()).not.toContain('[comment-language]');
  });
});
