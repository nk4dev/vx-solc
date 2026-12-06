# @vx3/solc-compiler (v0.2.0 Beta)

VXC — VX3 Custom Solidity Compiler (`vxc` / `solc-compiler`).

> **Beta Notice**: `@vx3/solc-compiler` is currently in **beta** and has **not been published to npm yet**. To try it, clone this repository and build locally:
>
> ```bash
> git clone https://github.com/nk4dev/vx-solc.git
> cd vx-solc
> bun install
> bun run build
> ```

A custom **frontend** (lexer, import resolver, dependency-graph builder, incremental build cache, pragma-aware solc manager, TypeScript typegen, watch mode, and artifact pipeline) with a pluggable **solc backend**.

## Features

- **Multi-Entry, Directory & Glob Compilation**: Compile `.sol` files, directories, or globs (`"contracts/**/*.sol"`) with `--exclude` filtering.
- **Hardened Lexer & Import Resolver**: Top-level brace-depth tracking, `remappings.txt` auto-loading, `--remap k=v`, `-I/--include`, and logical virtual-path preservation for `node_modules` relative imports.
- **Incremental Build Cache (`BuildCache`)**: SHA-256 content- and settings-addressed cache in `.vxc-cache/vxc-cache.json` (`--cache`, `--force`).
- **Pragma-Aware Solc Version Manager (`SolcVersionManager`)**: Matches local or cached `solc` against `pragma solidity` constraints (`--solc auto`), or downloads from the official Solidity binary mirror.
- **TypeScript ABI & Type Generation (`typegen`)**: Emits `as const` ABIs, `ReadMethods`, `WriteMethods`, `Events`, `Errors`, and barrel `index.ts` (`--types`, `--types-out`).
- **DX & Verification**: `--watch` mode, EIP-170 (24,576 B) size warnings + `--sizes` report, `--gas-estimates`, `--storage-layout`, `--standard-json` (`standard-input.json`), and `--json`.

## CLI Usage

```bash
vxc <entry.sol|dir|glob...> [options]
```

### Options

| Option | Default | Description |
| --- | --- | --- |
| `-o, --out <dir>` | `artifacts/vxc` | Output directory for artifacts |
| `--optimize` | off | Enable the optimizer |
| `--runs <n>` | `200` | Optimizer runs |
| `--evm <version>` | compiler default | Target EVM version (e.g. `cancun`) |
| `--base <dir>` | current directory | Base path for import resolution |
| `--via-ir` | off | Compile via Yul IR pipeline |
| `--metadata` | off | Emit Solidity metadata in artifacts |
| `-I, --include <dir>` | — | Add an import search path (repeatable) |
| `--remap k=v` | — | Add an import remapping (repeatable) |
| `--exclude <glob>` | — | Exclude files matching glob (repeatable) |
| `--solc <ver\|auto>` | local `solc` | Solc version or `auto` to match pragma |
| `--cache` | off | Enable incremental build cache |
| `--force` | off | Ignore build cache and force recompile |
| `--types` | off | Generate TypeScript ABI & type definitions |
| `--types-out <dir>` | `<outDir>/types` | Output directory for generated TypeScript types |
| `--gas-estimates` | off | Include EVM gas estimates in artifacts |
| `--storage-layout` | off | Include contract storage layout in artifacts |
| `--standard-json` | off | Emit `standard-input.json` for verification |
| `--sizes` | off | Print contract bytecode size report (EIP-170) |
| `--no-size-warning` | off | Suppress EIP-170 24 KB size warnings |
| `-w, --watch` | off | Watch `.sol` files and recompile on change |
| `--json` | off | Print full compilation result as JSON |
| `--config <path>` | auto-detected | Path to `vx.config.js` / `vx.config.json` / `vxc.config.json` |

### Example

```bash
vxc contracts \
  --out build \
  --optimize --runs 1000 \
  --evm cancun \
  --solc auto \
  --cache \
  --types \
  --sizes
```

## Programmatic API

```ts
import { VXCompiler } from '@vx3/solc-compiler';

const compiler = new VXCompiler();
const { artifacts, errors, sources } = await compiler.compileAsync({
  entries: ['contracts'],
  basePath: process.cwd(),
  outDir: 'build',
  optimizer: { enabled: true, runs: 200 },
  solcVersion: 'auto',
  cache: true,
  emitTypes: true,
  metadata: true,
});

for (const a of artifacts) {
  console.log(a.contractName, a.sizes?.deployedBytecodeBytes, 'bytes');
}
```

## Author

[nk4dev](https://nknighta.me/g)
