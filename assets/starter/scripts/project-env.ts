// Reads the shared literal .env format without expanding secrets or evaluating shell syntax.
import { readFileSync } from 'node:fs';

export function parseProjectEnv(source: string) {
  const lines = source.replace(/^\uFEFF/, '').replaceAll('\r\n', '\n').split('\n');
  const values: Record<string, string> = Object.create(null);
  for (let line = 0; line < lines.length; line++) {
    const text = lines[line]!.trimStart();
    if (!text || text.startsWith('#')) continue;
    const assignment = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(text);
    if (!assignment) throw new Error(`.env line ${line + 1}: use NAME=value assignments.`);
    const key = assignment[1]!;
    const tail = assignment[2]!;
    const startLine = line + 1;
    const fail = (message: string): never => { throw new Error(`.env line ${startLine} (${key}): ${message}`); };
    const quote = tail[0];
    let value = '';
    if (quote === "'" || quote === '"') {
      let remainder = tail.slice(1);
      let closed = false;
      while (!closed) {
        let position = 0;
        while (position < remainder.length) {
          const char = remainder[position++]!;
          if (char === quote) {
            const after = remainder.slice(position).trimStart();
            if (after && !after.startsWith('#')) fail('unexpected text after the closing quote.');
            closed = true;
            break;
          }
          if (quote === "'" && char === '\\' && remainder[position] === '\\') {
            value += '\\\\';
            position++;
          } else if (char === '\\' && remainder[position] === quote) {
            value += remainder[position++];
          } else if (quote === '"' && char === '\\' && remainder[position] === '\\') {
            value += remainder[position++];
          } else if (quote === '"' && char === '\\' && /[nrt]/.test(remainder[position] ?? '')) {
            const escape = remainder[position++]!;
            value += ({ n: '\n', r: '\r', t: '\t' } as Record<string, string>)[escape];
          } else if (quote === '"' && char === '\\') {
            fail('unsupported double-quoted escape; use single quotes for a literal backslash.');
          } else {
            value += char;
          }
        }
        if (!closed) {
          if (++line >= lines.length) fail('missing closing quote.');
          value += '\n';
          remainder = lines[line]!;
        }
      }
    } else {
      value = tail.replace(/\s+#.*$/, '').trimEnd();
    }
    if (quote !== "'" && value.includes('$')) {
      fail('interpolation is unsupported; single-quote a literal dollar value, or export the computed value in the shell.');
    }
    values[key] = value;
  }
  return values;
}

export function loadProjectEnv(path: string, shell: Record<string, string | undefined>) {
  let source: string;
  try {
    source = readFileSync(path, 'utf8');
  } catch {
    throw new Error('Cannot read the root .env; copy .env.example to .env and configure this project.');
  }
  const values = parseProjectEnv(source);
  for (const [key, value] of Object.entries(shell)) {
    if (value !== undefined) values[key] = value;
  }
  return values;
}
