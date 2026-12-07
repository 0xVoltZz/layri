#!/usr/bin/env bun
// Checks source length and Arabic comments in JS/TS; comment style suggestions remain advisory.
// Usage: bun scripts/check-code.ts [dir or file ...]   (default: apps packages)
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const MAX_LINES = 400;
const MAX_COMMENT_LINES = 3;
const ROOTS = process.argv.slice(2).length ? process.argv.slice(2) : ['apps', 'packages'];
const EXTENSIONS = new Set(['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs', '.css']);
const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', 'coverage', 'drizzle', '.turbo', '.vite', '.data']);
const SKIP_FILES = [/\.gen\.ts$/];

const RULES = [
  { id: 'phase-label', re: /\bP[0-3]\b/, why: 'phase labels belong in docs/, not in code' },
  { id: 'requirement-id', re: /\bN?FR-\d{2,4}\b/, why: 'requirement IDs belong in commit messages and docs/' },
  { id: 'doc-reference', re: /docs\/|\b[\w-]+\.md\b|§/, why: 'do not point to docs; say what the code does' },
  { id: 'project-artifact', re: /\b(CHECKLIST|PRD|prototype|spec says|per (the )?spec|as per (the )?(spec|docs))\b/i, why: 'say what the code does, not where the idea came from' },
  { id: 'narrative', re: /\b(Sunday|demo day|for the demo|the CEO (wants|asked|said)|as requested)\b|الأحد|العرض التجريبي/i, why: 'meeting and demo narrative does not explain code' },
  { id: 'change-history', re: /^\s*(added|changed|fixed|updated|removed|renamed|new|now|previously|moved)\b[\s:]/i, why: 'history belongs in git, not in comments' },
  { id: 'process', re: /\b(previously|formerly|as discussed|as agreed|we (changed|decided|switched|moved|renamed|removed|added|replaced)|in this (PR|commit|change))\b/i, why: 'history and process belong in git and docs/' },
  { id: 'roadmap', re: /\b(arrives? (with|in|later)|comes? later|will be (added|replaced|implemented)|(is|are) added (later|with)|replaced (later|by the)|for now|not yet implemented|temporary shell)\b/i, why: 'future work belongs in docs/; describe the code as it is' },
  { id: 'todo', re: /\b(TODO|FIXME|XXX|HACK)\b/, why: 'open work belongs in docs/, not in code' },
  { id: 'self-talk', re: /\b(I'll|I will|I am|I'm|let's|we'll|we will)\b/i, why: 'no agent self-talk in comments' },
];

const DIRECTIVE = /^\s*(eslint-|@ts-expect-error|@ts-ignore|@ts-nocheck|prettier-ignore|biome-ignore|@vitest-environment|#region|#endregion|<reference\b|@jsx|@refresh|@vite-ignore)/;
const NOTICE = /@license\b|@preserve\b|SPDX-License-Identifier:|\bcopyright\b|permission is hereby granted|licensed under|redistribution and use/i;

type Comment = { line: number; end: number; text: string; own: boolean; block: boolean };

type TypeScript = typeof import('typescript');
let compiler: TypeScript | null | undefined;

/** Resolves only installed packages; bare Bun resolution can download missing dependencies. */
function loadCompiler() {
  if (compiler !== undefined) return compiler;
  const require = createRequire(import.meta.url);
  const visited = new Set<string>();
  for (const base of [process.cwd(), dirname(fileURLToPath(import.meta.url))]) {
    for (let directory = resolve(base); !visited.has(directory); directory = dirname(directory)) {
      visited.add(directory);
      const candidate = join(directory, 'node_modules', 'typescript');
      if (existsSync(join(candidate, 'package.json'))) {
        try {
          const api = require(candidate) as TypeScript;
          if (typeof api.createSourceFile === 'function' && api.ScriptTarget) {
            compiler = api;
            return compiler;
          }
        } catch { /* Try another installed dependency tree before reporting a missing parser. */ }
      }
    }
  }
  compiler = null;
  return compiler;
}

/** The parser identifies syntax boundaries; literal text can resemble comment delimiters. */
function parsedComments(src: string, file: string, ts: TypeScript) {
  const ast = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true);
  const ranges = new Map<number, import('typescript').CommentRange>();
  const literals: { pos: number; end: number }[] = [];
  const opaque = new Set([
    ts.SyntaxKind.StringLiteral, ts.SyntaxKind.RegularExpressionLiteral, ts.SyntaxKind.JsxText,
    ts.SyntaxKind.NoSubstitutionTemplateLiteral, ts.SyntaxKind.TemplateHead,
    ts.SyntaxKind.TemplateMiddle, ts.SyntaxKind.TemplateTail,
  ]);
  const add = (items: import('typescript').CommentRange[] | undefined) => {
    items?.forEach((range) => ranges.set(range.pos, range));
  };
  const visit = (node: import('typescript').Node) => {
    if (opaque.has(node.kind)) literals.push({ pos: node.getStart(ast), end: node.end });
    add(ts.getLeadingCommentRanges(src, node.getFullStart()));
    add(ts.getTrailingCommentRanges(src, node.end));
    node.getChildren(ast).forEach(visit);
  };
  visit(ast);
  return [...ranges.values()]
    .filter((range) => !literals.some((literal) => range.pos >= literal.pos && range.pos < literal.end))
    .sort((a, b) => a.pos - b.pos)
    .map((range): Comment => {
      const block = range.kind === ts.SyntaxKind.MultiLineCommentTrivia;
      return {
        line: ast.getLineAndCharacterOfPosition(range.pos).line + 1,
        end: ast.getLineAndCharacterOfPosition(range.end - 1).line + 1,
        text: src.slice(range.pos + 2, range.end - (block ? 2 : 0)),
        own: src.slice(src.lastIndexOf('\n', range.pos - 1) + 1, range.pos).trim().length === 0,
        block,
      };
    });
}

function walk(dir: string, out: string[]) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (!SKIP_DIRS.has(name) && !name.startsWith('.')) walk(full, out);
    } else if (EXTENSIONS.has(extname(name)) && !SKIP_FILES.some((re) => re.test(name))) {
      out.push(full);
    }
  }
  return out;
}

/** CSS comment extraction supports advisory style checks, not language enforcement. */
function cssComments(src: string) {
  const found: Comment[] = [];
  let i = 0;
  let line = 1;
  let lineHasCode = false;
  while (i < src.length) {
    const c = src[i]!;
    if (c === '\n') { line++; i++; lineHasCode = false; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === '/' && src[i + 1] === '*') {
      const close = src.indexOf('*/', i + 2);
      const end = close === -1 ? src.length : close;
      const text = src.slice(i + 2, end);
      const lastLine = line + (text.match(/\n/g) ?? []).length;
      found.push({ line, end: lastLine, text, own: !lineHasCode, block: true });
      line = lastLine;
      i = close === -1 ? src.length : close + 2;
      continue;
    }
    lineHasCode = true;
    if (c === '"' || c === "'") {
      i++;
      while (i < src.length && src[i] !== c) {
        if (src[i] === '\\') {
          if (src[i + 1] === '\n') line++;
          i += 2;
        } else {
          if (src[i] === '\n') line++;
          i++;
        }
      }
    }
    i++;
  }
  return found;
}

/** Required line notices end at a blank line, code, or a tooling directive. */
function languageNotices(list: Comment[]) {
  const preserved = new Set<Comment>();
  const marker = /^[\t ]*[*!]?[\t ]*(?:@license\b|@preserve\b|SPDX-License-Identifier:|copyright\b|permission is hereby granted\b|licensed under\b|redistribution and use\b)/im;
  let previous: Comment | undefined;
  let continuation = false;
  for (const comment of list) {
    const directive = comment.text.split('\n').some((text) => DIRECTIVE.test(text.replace(/^\s*\*?/, '')));
    const notice = !directive && (marker.test(comment.text)
      || continuation && comment.own && !comment.block && previous?.end === comment.line - 1);
    if (notice) preserved.add(comment);
    continuation = notice && comment.own && !comment.block;
    previous = comment;
  }
  return preserved;
}

/** Joins runs of own-line `//` comments into one block, so a long run counts as one long comment. */
function blocks(list: Comment[]) {
  const out: Comment[] = [];
  list.forEach((c, k) => {
    const before = list[k - 1];
    const joins = c.own && !c.block && before && before.own && !before.block && before.end === c.line - 1;
    if (joins) {
      out[out.length - 1]!.end = c.end;
      out[out.length - 1]!.text += `\n${c.text}`;
    } else out.push({ ...c });
  });
  return out;
}

let problems = 0;
let checked = 0;
let suggestions = 0;
const seen = new Set<string>();
const report = (file: string, line: number, rule: string, detail: string, why: string, advisory = false) => {
  if (advisory) suggestions++;
  else problems++;
  console.log(`${relative(process.cwd(), file)}:${line}  [${advisory ? 'advisory:' : ''}${rule}] ${detail}\n    -> ${why}`);
};

for (const root of ROOTS) {
  let files: string[];
  try {
    files = statSync(root).isFile()
      ? EXTENSIONS.has(extname(root)) && !SKIP_FILES.some((re) => re.test(root)) ? [root] : []
      : walk(root, []);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code ?? 'read-error';
    report(root, 1, 'input', code, 'provide an existing, readable source file or directory');
    continue;
  }
  if (!files.length) report(root, 1, 'empty-target', 'no eligible source files', 'choose a source target; generated files and build output are excluded');
  for (const file of files) {
    const full = resolve(file);
    if (seen.has(full)) continue;
    seen.add(full);
    let src: string;
    try {
      src = readFileSync(file, 'utf8');
    } catch (error) {
      report(file, 1, 'input', (error as NodeJS.ErrnoException).code ?? 'read-error', 'make the source file readable');
      continue;
    }
    checked++;
    const css = extname(file) === '.css';
    const ts = css ? null : loadCompiler();
    if (!css && !ts) {
      report(file, 1, 'comment-parser', 'Compatible TypeScript compiler API is unavailable', 'install the project dependencies; JS/TS comment checks require the existing typescript package');
      continue;
    }
    const rawComments = css ? cssComments(src) : parsedComments(src, file, ts!);
    if (!css) {
      const notices = languageNotices(rawComments);
      for (const comment of rawComments) {
        if (notices.has(comment)) continue;
        comment.text.split('\n').forEach((line, index) => {
          if (/\p{Script=Arabic}/u.test(line)) {
            report(file, comment.line + index, 'comment-language', 'Arabic text in an authored code comment', 'write explanatory comments in English; keep localized UI strings and test data unchanged');
          }
        });
      }
    }
    const list = blocks(rawComments);
    const isNotice = (c: Comment) => c.text.trimStart().startsWith('!') || NOTICE.test(c.text);
    const sourceLines = src.split('\n');
    const noticeLines = list.filter((c) => c.own && isNotice(c)).reduce((total, c) => {
      const hasTrailingCode = c.block && sourceLines[c.end - 1]!.split('*/').at(-1)!.trim().length > 0;
      return total + c.end - c.line + 1 - (hasTrailingCode ? 1 : 0);
    }, 0);
    const count = src.replace(/\n$/, '').split('\n').length - noticeLines;
    if (count > MAX_LINES) report(file, 1, 'file-length', `${count} source lines (license notices excluded)`, `split responsibilities; keep required notices intact`);
    for (const c of list) {
      if (isNotice(c) || c.text.split('\n').some((text) => DIRECTIVE.test(text.replace(/^\s*\*?/, '')))) continue;
      const length = c.end - c.line + 1;
      if (length > MAX_COMMENT_LINES) report(file, c.line, 'comment-length', `${length}-line comment`, 'review for clarity; preserve contracts, invariants and necessary explanations', true);
      c.text.split('\n').forEach((text, k) => {
        const clean = text.replace(/^\s*\*?/, '');
        if (DIRECTIVE.test(clean)) return;
        const rule = RULES.find((r) => r.re.test(clean));
        if (rule) report(file, c.line + k, rule.id, clean.trim().slice(0, 110), rule.why, true);
      });
    }
  }
}

if (!checked && !problems) report('.', 1, 'empty-scan', 'no readable source files checked', 'provide at least one readable source target');
if (problems) {
  console.log(`\ncheck-code: failed (${problems} problem(s), ${checked} file(s))`);
  process.exit(1);
}
console.log(`check-code: ok (${checked} files, ${suggestions} advisory suggestion(s))`);
