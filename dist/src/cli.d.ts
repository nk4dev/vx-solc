#!/usr/bin/env node
export interface CliArgs {
    entry?: string;
    entries: string[];
    exclude: string[];
    out: string;
    optimize: boolean;
    runs: number;
    evm?: string;
    base?: string;
    viaIR: boolean;
    metadata: boolean;
    remappings: Record<string, string>;
    includePaths: string[];
    solc?: string;
    cache: boolean;
    force: boolean;
    types: boolean;
    typesOut?: string;
    gasEstimates: boolean;
    storageLayout: boolean;
    standardJson: boolean;
    sizes: boolean;
    sizeWarning: boolean;
    watch: boolean;
    json: boolean;
    config?: string;
}
export declare function parseArgs(argv: string[]): CliArgs;
export declare function printHelp(): void;
export declare function runCli(argv?: string[]): number;
export declare function runCliAsync(argv?: string[]): Promise<number>;
