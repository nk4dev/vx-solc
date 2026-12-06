import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  parseSemver,
  compareSemver,
  satisfiesPragma,
  satisfiesAllPragmas,
  SolcVersionManager,
} from '../src/solc-manager';

describe('semver & pragma matching', () => {
  it('parses standard and commit-suffixed versions', () => {
    expect(parseSemver('0.8.24')).toEqual({ major: 0, minor: 8, patch: 24 });
    expect(parseSemver('v0.8.30+commit.abc')).toEqual({ major: 0, minor: 8, patch: 30 });
    expect(parseSemver('invalid')).toBeNull();
  });

  it('compares semvers correctly', () => {
    expect(compareSemver({ major: 0, minor: 8, patch: 24 }, { major: 0, minor: 8, patch: 20 })).toBeGreaterThan(0);
    expect(compareSemver({ major: 0, minor: 8, patch: 20 }, { major: 0, minor: 8, patch: 20 })).toBe(0);
  });

  it('evaluates ^, ~, range, and || pragmas', () => {
    expect(satisfiesPragma('0.8.30', '^0.8.20')).toBe(true);
    expect(satisfiesPragma('0.8.19', '^0.8.20')).toBe(false);
    expect(satisfiesPragma('0.9.0', '^0.8.20')).toBe(false);
    expect(satisfiesPragma('0.8.25', '~0.8.20')).toBe(true);
    expect(satisfiesPragma('0.8.20', '>=0.7.0 <0.9.0')).toBe(true);
    expect(satisfiesPragma('0.8.20', '^0.7.0 || ^0.8.0')).toBe(true);
    expect(satisfiesAllPragmas('0.8.24', ['^0.8.20', '>=0.8.24 <0.8.30'])).toBe(true);
    expect(satisfiesAllPragmas('0.8.30', ['^0.8.20', '<0.8.30'])).toBe(false);
  });
});

describe('SolcVersionManager', () => {
  let tmp: string;
  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vxc-solc-mgr-'));
  });
  afterEach(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('uses local solc when it satisfies pragmas', async () => {
    const mockLocal = {
      compile: () => '{}',
      version: () => '0.8.30+commit.123',
    };
    const mgr = new SolcVersionManager({
      cacheDir: tmp,
      localSolc: mockLocal,
    });
    const res = await mgr.resolve({ pragmas: ['^0.8.20'] });
    expect(res.version).toBe('0.8.30');
    expect(res.backend).toBe(mockLocal);
  });

  it('downloads and caches matching solc when local does not satisfy', async () => {
    const mockLocal = {
      compile: () => '{}',
      version: () => '0.8.30+commit.123',
    };
    const fetchedUrls: string[] = [];
    const mgr = new SolcVersionManager({
      cacheDir: tmp,
      localSolc: mockLocal,
      mirrorUrl: 'https://example.test/bin',
      fetchFn: async (url: string) => {
        fetchedUrls.push(url);
        if (url.endsWith('/list.json')) {
          return JSON.stringify({
            releases: {
              '0.8.19': 'soljson-v0.8.19+commit.7dd6d404.js',
              '0.8.20': 'soljson-v0.8.20+commit.a1b79de6.js',
            },
          });
        }
        return 'module.exports = { mock: "0.8.19" };';
      },
      wrapSoljson: (mod: unknown) => ({
        compile: () => JSON.stringify({ contracts: {}, errors: [], mod }),
        version: () => '0.8.19',
      }),
    });

    const res = await mgr.resolve({ version: '0.8.19' });
    expect(res.version).toBe('0.8.19');
    expect(fetchedUrls).toHaveLength(2);
    expect(mgr.listCachedVersions().map((v) => v.version)).toContain('0.8.19');

    // Second resolveSync hits disk cache without fetching
    const syncHit = mgr.resolveSync({ version: '0.8.19' });
    expect(syncHit?.version).toBe('0.8.19');
  });
});
