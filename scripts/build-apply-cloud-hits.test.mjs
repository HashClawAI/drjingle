import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { buildApplyCloudHitsJs, stripModuleExports } from './build-apply-cloud-hits.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outPath = path.join(root, 'public/patoshi/apply-cloud-hits.js');

describe('build-apply-cloud-hits', () => {
  before(() => {
    buildApplyCloudHitsJs();
  });

  it('strips export keywords without leaving export prefixes on functions', () => {
    const stripped = stripModuleExports('export function foo() {}\nexport async function bar() {}');
    assert.match(stripped, /^function foo/m);
    assert.doesNotMatch(stripped, /^export /m);
  });

  it('emits installCloudSpendSync with globalRef parameter, not a bare globalRef reference', () => {
    const code = fs.readFileSync(outPath, 'utf8');
    assert.match(
      code,
      /function installCloudSpendSync\(\{ react, setData, getSearch \}, globalRef\)/,
    );
    assert.match(code, /const g = globalRef \?\? globalThis;/);
    assert.doesNotMatch(code, /const g = globalRef \?\? global;/);
  });

  it('installCloudSpendSync runs without ReferenceError before useEffect callbacks fire', () => {
    const code = fs.readFileSync(outPath, 'utf8');
    const effects = [];
    const sandbox = {
      globalThis: {
        location: { search: '?monitor=https://monitor.example.test' },
        patoshiApplyCloudHits: null,
      },
      URLSearchParams,
      setInterval: () => 0,
      clearInterval: () => {},
      EventSource: class {
        addEventListener() {}
        close() {}
      },
      fetch: async () => ({ ok: false }),
    };
    vm.runInNewContext(code, sandbox);
    const api = sandbox.globalThis.patoshiApplyCloudHits;
    assert.ok(api?.installCloudSpendSync);
    api.installCloudSpendSync({
      react: {
        useEffect(fn) {
          effects.push(fn);
        },
      },
      setData() {},
      getSearch: () => '?monitor=https://monitor.example.test',
    });
    assert.equal(effects.length, 1);
    assert.doesNotThrow(() => effects[0]());
  });
});