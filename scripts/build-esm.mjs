import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const esmWrapper = `import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const cjs = require('../index.js');

export const lex = cjs.lex;
export const extractPragmaVersion = cjs.extractPragmaVersion;
export const extractSpdxLicense = cjs.extractSpdxLicense;
export const ImportResolver = cjs.ImportResolver;
export const discoverSources = cjs.discoverSources;
export const loadRemappingsFile = cjs.loadRemappingsFile;
export const VXCompiler = cjs.VXCompiler;
export const formatSizeReport = cjs.formatSizeReport;
export const EIP170_MAX_CODE_SIZE = cjs.EIP170_MAX_CODE_SIZE;
export const EIP3860_MAX_INITCODE_SIZE = cjs.EIP3860_MAX_INITCODE_SIZE;
export const BuildCache = cjs.BuildCache;
export const SolcVersionManager = cjs.SolcVersionManager;
export const parseSemver = cjs.parseSemver;
export const compareSemver = cjs.compareSemver;
export const satisfiesPragma = cjs.satisfiesPragma;
export const satisfiesAllPragmas = cjs.satisfiesAllPragmas;
export const solTypeToTs = cjs.solTypeToTs;
export const generateContractTypes = cjs.generateContractTypes;
export const emitTypeDefinitions = cjs.emitTypeDefinitions;
export const loadVxcConfig = cjs.loadVxcConfig;
export const watchCompile = cjs.watchCompile;
export const parseArgs = cjs.parseArgs;
export const runCli = cjs.runCli;
export const runCliAsync = cjs.runCliAsync;
export const printHelp = cjs.printHelp;
export default cjs;
`;

const esmPath = path.join(rootDir, 'dist/esm/index.mjs');
fs.mkdirSync(path.dirname(esmPath), { recursive: true });
fs.writeFileSync(esmPath, esmWrapper, 'utf-8');

const cliPath = path.join(rootDir, 'dist/src/cli.js');
if (fs.existsSync(cliPath)) {
  fs.chmodSync(cliPath, 0o755);
}
