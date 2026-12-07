import { describe, it, expect } from 'bun:test';
import * as fs from 'fs';
import * as path from 'path';
import * as topLevel from '../index';

const rootDir = path.resolve(__dirname, '..');

describe('@vx3/solc-compiler exports & dist contract', () => {
  it('exports all expected runtime symbols from index.ts', () => {
    const expectedFunctions = [
      'lex',
      'extractPragmaVersion',
      'extractSpdxLicense',
      'ImportResolver',
      'discoverSources',
      'loadRemappingsFile',
      'VXCompiler',
      'formatSizeReport',
      'BuildCache',
      'SolcVersionManager',
      'parseSemver',
      'compareSemver',
      'satisfiesPragma',
      'satisfiesAllPragmas',
      'solTypeToTs',
      'generateContractTypes',
      'emitTypeDefinitions',
      'loadVxcConfig',
      'watchCompile',
      'parseArgs',
      'runCli',
      'runCliAsync',
      'printHelp',
    ];
    for (const name of expectedFunctions) {
      expect(typeof (topLevel as Record<string, unknown>)[name]).toBe('function');
    }
    expect(typeof topLevel.VXCompiler.prototype.compileAsync).toBe('function');
  });

  it('built CJS and ESM entrypoints expose matching runtime exports', async () => {
    const cjs = require(path.join(rootDir, 'dist/index.js')) as Record<string, unknown>;
    const esm = (await import(path.join(rootDir, 'dist/esm/index.mjs'))) as Record<string, unknown>;

    for (const name of ['VXCompiler', 'formatSizeReport', 'watchCompile', 'parseArgs', 'printHelp']) {
      expect(typeof cjs[name]).toBe('function');
      expect(typeof esm[name]).toBe('function');
    }
  });

  it('built .d.ts files declare required types and v0.2.0 APIs', () => {
    const indexDts = fs.readFileSync(path.join(rootDir, 'dist/index.d.ts'), 'utf-8');
    for (const sym of [
      'formatSizeReport',
      'watchCompile',
      'CompileOptions',
      'CompileResult',
      'CompileError',
      'CliArgs',
    ]) {
      expect(indexDts).toContain(sym);
    }

    const compilerDts = fs.readFileSync(path.join(rootDir, 'dist/src/compiler.d.ts'), 'utf-8');
    expect(compilerDts).toContain('entries?: string[]');
    expect(compilerDts).toContain('compileAsync(');
  });
});
