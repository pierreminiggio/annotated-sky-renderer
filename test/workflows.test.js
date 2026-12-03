import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

// There is no YAML parser in this project (no dependencies), so this checks the mistake that has broken a workflow before: a plain
// (unquoted) `name:` or `run:` value that contains ": " or " #", which YAML reads as a nested mapping or a comment.
const dir = '.github/workflows';
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.yml'));

test('there are workflows to check', () => {
  assert.ok(files.length >= 4);
});

test('no plain scalar of a workflow contains ": " or " #" (quote it, or use a block scalar)', () => {
  for (const file of files) {
    fs.readFileSync(`${dir}/${file}`, 'utf8').split('\n').forEach((line, i) => {
      const match = line.match(/^\s*(?:-\s+)?(name|run|if|description|default):\s+(.+?)\s*$/);

      if (!match) {
        return;
      }

      const value = match[2];

      if (/^["'|>]/.test(value)) {
        return; // quoted, or a block scalar
      }

      assert.ok(!/: /.test(value) && !/ #/.test(value), `${file}:${i + 1}: the plain value of "${match[1]}" contains ": " or " #" and breaks the YAML: ${value}`);
    });
  }
});

test('the workflows use spaces for indentation (a tab is a YAML error)', () => {
  for (const file of files) {
    fs.readFileSync(`${dir}/${file}`, 'utf8').split('\n').forEach((line, i) => {
      assert.ok(!/^\t/.test(line) && !/^ *\t/.test(line), `${file}:${i + 1} is indented with a tab`);
    });
  }
});
