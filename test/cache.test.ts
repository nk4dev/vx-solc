import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { BuildCache } from '../src/cache';

describe('BuildCache', () => {
  let tmp: string;
  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vxc-cache-'));
  });
  afterEach(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('computes deterministic keys regardless of source or settings key order', () => {
    const cache = new BuildCache(tmp);
    const k1 = cache.computeKey({
      backendVersion: '0.8.30',
      settings: { viaIR: false, optimizer: { enabled: true, runs: 200 } },
      sources: [
        { virtualPath: 'B.sol', content: 'contract B {}' },
        { virtualPath: 'A.sol', content: 'contract A {}' },
      ],
    });
    const k2 = cache.computeKey({
      backendVersion: '0.8.30',
      settings: { optimizer: { runs: 200, enabled: true }, viaIR: false },
      sources: [
        { virtualPath: 'A.sol', content: 'contract A {}' },
        { virtualPath: 'B.sol', content: 'contract B {}' },
      ],
    });
    expect(k1).toBe(k2);
  });

  it('persists and reloads cached entries across instances', () => {
    const c1 = new BuildCache<{ ok: boolean }>(tmp);
    const key = c1.computeKey({
      backendVersion: '0.8.30',
      settings: {},
      sources: [{ virtualPath: 'A.sol', content: 'contract A {}' }],
    });
    c1.set(key, { ok: true });
    c1.save();

    const c2 = new BuildCache<{ ok: boolean }>(tmp);
    expect(c2.get(key)).toEqual({ ok: true });
  });

  it('handles corrupted cache file gracefully', () => {
    fs.writeFileSync(path.join(tmp, 'vxc-cache.json'), '{ invalid json');
    const c = new BuildCache(tmp);
    expect(c.get('anything')).toBeNull();
  });

  it('clear() removes cached entries and file', () => {
    const c = new BuildCache<{ ok: boolean }>(tmp);
    c.set('k1', { ok: true });
    c.save();
    expect(fs.existsSync(path.join(tmp, 'vxc-cache.json'))).toBe(true);
    c.clear();
    expect(c.get('k1')).toBeNull();
    expect(fs.existsSync(path.join(tmp, 'vxc-cache.json'))).toBe(false);
  });
});
