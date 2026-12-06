import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { VXCompiler } from '../src/compiler';
import { watchCompile } from '../src/watcher';

describe('watchCompile', () => {
  let tmp: string;
  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vxc-watch-'));
  });
  afterEach(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('runs initial compile and closes cleanly', async () => {
    fs.writeFileSync(path.join(tmp, 'A.sol'), 'pragma solidity ^0.8.20;\ncontract A {}');
    const compiler = new VXCompiler({
      compile: () =>
        JSON.stringify({
          contracts: {
            'A.sol': {
              A: {
                abi: [],
                evm: { bytecode: { object: '00' }, deployedBytecode: { object: '00' } },
              },
            },
          },
          errors: [],
        }),
      version: () => '0.8.30',
    });

    let count = 0;
    const watcher = watchCompile(compiler, {
      entry: 'A.sol',
      basePath: tmp,
      emitArtifacts: false,
      debounceMs: 50,
      onCompile: () => {
        count++;
      },
    });

    await new Promise((r) => setTimeout(r, 100));
    watcher.close();
    expect(count).toBeGreaterThanOrEqual(1);
  });
});
