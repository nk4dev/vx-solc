export { lex, extractPragmaVersion, extractSpdxLicense } from './src/lexer';
export type { Token } from './src/lexer';

export { ImportResolver, discoverSources, loadRemappingsFile } from './src/resolver';
export type { ResolvedSource, ResolverOptions } from './src/resolver';

export {
  VXCompiler,
  formatSizeReport,
  EIP170_MAX_CODE_SIZE,
  EIP3860_MAX_INITCODE_SIZE,
} from './src/compiler';
export type {
  CompileOptions,
  CompileResult,
  ContractArtifact,
  ContractSizeInfo,
  CompileError,
  SolcBackend,
} from './src/compiler';

export { BuildCache } from './src/cache';
export type { CacheKeyParams, CachedCompileEntry } from './src/cache';

export {
  SolcVersionManager,
  parseSemver,
  compareSemver,
  satisfiesPragma,
  satisfiesAllPragmas,
} from './src/solc-manager';
export type {
  Semver,
  SolcManagerOptions,
  SolcResolveRequest,
  SolcResolveResult,
} from './src/solc-manager';

export {
  solTypeToTs,
  generateContractTypes,
  emitTypeDefinitions,
} from './src/typegen';
export type { AbiParam, AbiItem } from './src/typegen';

export { loadVxcConfig } from './src/config';
export type { VxcConfig } from './src/config';

export { watchCompile } from './src/watcher';
export type { WatchOptions, CompileWatcher } from './src/watcher';

export { parseArgs, runCli, runCliAsync, printHelp } from './src/cli';
export type { CliArgs } from './src/cli';
