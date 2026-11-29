#!/usr/bin/env node
/**
 * Audit: event React Native dibaca TERLAMBAT (2026-11).
 *
 * Pelajaran dari crash "Cannot read property 'text' of null" di Bisnis Saya
 * (onEndEditing → setState((prev) => … e.nativeEvent.text)): data event native
 * sudah dilepas saat callback lain berjalan. Event HARUS dibaca langsung di
 * handler, disimpan ke variabel, baru dipakai.
 *
 * Skrip ini menandai pemakaian `<param>.nativeEvent / .target / .currentTarget`
 *   - di dalam fungsi bersarang (updater setState, setTimeout, then, callback), atau
 *   - setelah `await` di handler async.
 *
 * Jalankan: node scripts/audit-event-access.cjs   (dari folder app/)
 * Keluar dengan kode 1 bila ada temuan.
 */
const ts = require('typescript');
const fs = require('fs');
const path = require('path');

const SKIP = new Set(['node_modules', '.expo', 'dist', 'web-build', 'ios', 'android']);
function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir)) {
    if (SKIP.has(f)) continue;
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (/\.(tsx?|jsx?)$/.test(f)) out.push(p);
  }
  return out;
}

const EVENT_PROPS = new Set(['nativeEvent', 'target', 'currentTarget']);
const findings = [];

for (const file of [...walk('app'), ...walk('src')]) {
  const text = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

  const isFn = (n) => ts.isArrowFunction(n) || ts.isFunctionExpression(n) || ts.isFunctionDeclaration(n) || ts.isMethodDeclaration(n);

  const visit = (node) => {
    if (isFn(node) && node.body) {
      for (const param of node.parameters) {
        if (!ts.isIdentifier(param.name)) continue;
        const name = param.name.text;
        let awaitSeen = false;
        const inner = (m, depth) => {
          if (ts.isAwaitExpression(m)) awaitSeen = true;
          if (
            ts.isPropertyAccessExpression(m) &&
            ts.isIdentifier(m.expression) &&
            m.expression.text === name &&
            EVENT_PROPS.has(m.name.text) &&
            (depth > 0 || awaitSeen)
          ) {
            const { line } = sf.getLineAndCharacterOfPosition(m.getStart());
            findings.push(`${file}:${line + 1}  ${depth > 0 ? 'di dalam fungsi bersarang' : 'setelah await'}  →  ${m.getText()}`);
          }
          if (isFn(m)) {
            // Parameter bernama sama di fungsi dalam = variabel lain.
            if (m.parameters.some((p) => ts.isIdentifier(p.name) && p.name.text === name)) return;
            ts.forEachChild(m, (c) => inner(c, depth + 1));
            return;
          }
          ts.forEachChild(m, (c) => inner(c, depth));
        };
        ts.forEachChild(node.body, (c) => inner(c, 0));
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

if (findings.length) {
  console.log('Event dibaca terlambat (baca dulu ke variabel di awal handler):');
  for (const f of findings) console.log(`  ${f}`);
  process.exit(1);
}
console.log('OK — tidak ada event yang dibaca terlambat.');
