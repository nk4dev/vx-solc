import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { solTypeToTs, generateContractTypes, emitTypeDefinitions } from '../src/typegen';
import type { ContractArtifact } from '../src/compiler';

describe('typegen', () => {
  let tmp: string;
  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vxc-typegen-'));
  });
  afterEach(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('maps Solidity ABI types to TypeScript types', () => {
    expect(solTypeToTs({ type: 'uint256' })).toBe('bigint');
    expect(solTypeToTs({ type: 'address' })).toBe('`0x${string}`');
    expect(solTypeToTs({ type: 'bool' })).toBe('boolean');
    expect(solTypeToTs({ type: 'string' })).toBe('string');
    expect(solTypeToTs({ type: 'uint256[]' })).toBe('readonly (bigint)[]');
    expect(
      solTypeToTs({
        type: 'tuple',
        components: [
          { name: 'owner', type: 'address' },
          { name: 'amount', type: 'uint256' },
        ],
      })
    ).toBe('{ readonly owner: `0x${string}`; readonly amount: bigint }');
  });

  it('generates contract TS definitions and barrel index.ts', () => {
    const artifact: ContractArtifact = {
      contractName: 'Token',
      sourcePath: 'Token.sol',
      abi: [
        {
          type: 'function',
          name: 'balanceOf',
          stateMutability: 'view',
          inputs: [{ name: 'account', type: 'address' }],
          outputs: [{ name: '', type: 'uint256' }],
        },
        {
          type: 'function',
          name: 'transfer',
          stateMutability: 'nonpayable',
          inputs: [
            { name: 'to', type: 'address' },
            { name: 'amount', type: 'uint256' },
          ],
          outputs: [{ name: '', type: 'bool' }],
        },
        {
          type: 'event',
          name: 'Transfer',
          inputs: [
            { name: 'from', type: 'address', indexed: true },
            { name: 'to', type: 'address', indexed: true },
            { name: 'value', type: 'uint256', indexed: false },
          ],
        },
      ],
      bytecode: '0x6080',
      deployedBytecode: '0x6080',
      compiler: { name: 'vxc', backend: '0.8.30', pragma: '^0.8.20' },
    };

    const code = generateContractTypes(artifact);
    expect(code).toContain('export const TokenAbi =');
    expect(code).toContain('export interface TokenReadMethods');
    expect(code).toContain('balanceOf: (args: readonly [account: `0x${string}`]) => Promise<bigint>;');
    expect(code).toContain('export interface TokenWriteMethods');
    expect(code).toContain('export interface TokenEvents');

    const written = emitTypeDefinitions([artifact], tmp);
    expect(written).toHaveLength(2);
    expect(fs.existsSync(path.join(tmp, 'Token.ts'))).toBe(true);
    expect(fs.existsSync(path.join(tmp, 'index.ts'))).toBe(true);
  });
});
