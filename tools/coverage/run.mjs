import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { createInstrumenter } from 'istanbul-lib-instrument';
import libCoverage from 'istanbul-lib-coverage';
import ts from 'typescript';

const root = new URL('../../', import.meta.url);
const files = Object.keys(JSON.parse(fs.readFileSync(new URL('./scope.json', import.meta.url))).scope);
const runtime = new Map();
const zero = {};
const out = process.env.PRISM_NODE_RAW_COVERAGE_DIR;
for (const file of files) {
  const url = new URL(file, root);
  const instrumenter = createInstrumenter({
    esModules: true, parserPlugins: ['typescript'], compact: false,
    coverageGlobalScope: 'globalThis', coverageGlobalScopeFunc: false,
  });
  const code = instrumenter.instrumentSync(fs.readFileSync(url, 'utf8'), file);
  zero[file] = instrumenter.lastFileCoverage();
  if (out) {
    let source;
    try { source = stripTypeScriptTypes(code); }
    catch (error) {
      if (error.code !== 'ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX') throw error;
      const result = ts.transpileModule(code, {
        fileName: file, reportDiagnostics: true,
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
      });
      if (result.diagnostics?.some(d => d.category === ts.DiagnosticCategory.Error)) throw new Error('Unable to emit ' + file);
      source = result.outputText;
    }
    runtime.set(url.href, source);
  }
}
if (out) {
  registerHooks({
    resolve(specifier, context, next) {
      if (specifier === './style.css' && context.parentURL === new URL('src/main.ts', root).href) {
        return { url: 'data:text/javascript,', shortCircuit: true };
      }
      if (context.parentURL?.startsWith('file:') && specifier.startsWith('.') && (!path.extname(specifier) || specifier.endsWith('.js'))) {
        const candidate = specifier.replace(/\.js$/, '') + '.ts';
        const exact = new URL(candidate, context.parentURL);
        if (runtime.has(exact.href)) return next(candidate, context);
      }
      return next(specifier, context);
    },
    load(url, context, next) {
      if (runtime.has(url)) return { format: 'module', source: runtime.get(url), shortCircuit: true };
      return next(url, context);
    },
  });
  process.on('exit', () => fs.writeFileSync(
    path.join(out, process.pid + '.json'), JSON.stringify(globalThis.__coverage__ ?? {}),
  ));
} else {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-relay-coverage-'));
  try {
    const tests = ['tests/coverage/entry.node.mjs', 'tests/coverage/wild.node.mjs', 'tests/coverage/challenge.node.mjs', 'tests/coverage/human-round.node.mjs', 'tests/coverage/recovery.node.mjs'];
    for (const test of tests) fs.accessSync(new URL(test, root), fs.constants.R_OK);
    const vitest = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', '--config', 'tools/coverage/vitest.mjs'],
      { cwd: root, stdio: 'inherit', env: { ...process.env, PRISM_VITEST_RAW: dir } });
    if (vitest.error) throw vitest.error;
    if (vitest.status !== 0 || fs.readdirSync(dir).filter(f => f.startsWith('vitest-')).length !== 4) {
      throw new Error('Expected all four original Vitest suites to report.');
    }
    const run = spawnSync(process.execPath, ['--import', fileURLToPath(import.meta.url), '--test', ...tests],
      { cwd: root, stdio: 'inherit', env: { ...process.env, PRISM_NODE_RAW_COVERAGE_DIR: dir } });
    if (run.error) throw run.error;
    if (run.status !== 0) throw new Error('Prism Relay tests failed.');
    if (process.env.PRISM_COVERAGE_BROWSER === '1') {
      const browser = spawnSync(process.execPath, ['tools/coverage/browser.mjs', dir],
        { cwd: root, stdio: 'inherit', timeout: 120000 });
      if (browser.error) throw browser.error;
      if (browser.status !== 0) throw new Error('Prism Relay Chromium probe failed.');
    }
    const map = libCoverage.createCoverageMap(zero);
    const observed = new Set();
    const origins = new Set();
    for (const file of fs.readdirSync(dir)) {
      const raw = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
      for (const name of Object.keys(raw)) {
        if (!Object.hasOwn(zero, name)) throw new Error('Unexpected source: ' + name);
        for (const field of ['statementMap', 'fnMap', 'branchMap']) {
          if (JSON.stringify(raw[name][field]) !== JSON.stringify(zero[name][field])) {
            throw new Error(`Mismatched ${field}: ${name}`);
          }
        }
        observed.add(name);
        origins.add(file.startsWith('vitest-') ? 'vitest' : file.startsWith('chromium-') ? 'chromium' : 'node');
      }
      map.merge(raw);
    }
    if (origins.size !== (process.env.PRISM_COVERAGE_BROWSER === '1' ? 3 : 2)) {
      throw new Error('Missing one coverage runner.');
    }
    if (observed.size !== files.length) throw new Error('Missing authored runtime observations.');
    if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(map.toJSON()), { flag: "wx" });
    for (const kind of ['lines', 'branches']) {
      const { covered, total } = map.getCoverageSummary()[kind];
      console.log(`First-party app ${kind}: ${covered}/${total} (${(100 * covered / total).toFixed(2)}%)`);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
