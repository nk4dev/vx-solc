export declare const EIP170_MAX_CODE_SIZE = 24576;
export declare const EIP3860_MAX_INITCODE_SIZE = 49152;
export type SolcBackend = {
    compile(input: string): string;
    version?(): string;
};
export interface CompileOptions {
    entry?: string;
    entries?: string[];
    exclude?: string[];
    basePath?: string;
    outDir?: string;
    optimizer?: {
        enabled: boolean;
        runs?: number;
    };
    evmVersion?: string;
    viaIR?: boolean;
    remappings?: Record<string, string>;
    autoRemappings?: boolean;
    includePaths?: string[];
    emitArtifacts?: boolean;
    metadata?: boolean;
    solcVersion?: string;
    solcCacheDir?: string;
    autoDownloadSolc?: boolean;
    cache?: boolean;
    cacheDir?: string;
    force?: boolean;
    gasEstimates?: boolean;
    storageLayout?: boolean;
    emitStandardJson?: boolean;
    emitTypes?: boolean | string;
    sizeWarning?: boolean;
}
export interface ContractSizeInfo {
    bytecodeBytes: number;
    deployedBytecodeBytes: number;
    limitBytes: number;
    exceedsLimit: boolean;
    initcodeLimitBytes: number;
    exceedsInitcodeLimit: boolean;
}
export interface ContractArtifact {
    contractName: string;
    sourcePath: string;
    abi: unknown[];
    bytecode: string;
    deployedBytecode: string;
    compiler: {
        name: 'vxc';
        backend: string;
        pragma: string | null;
    };
    metadata?: string;
    gasEstimates?: unknown;
    storageLayout?: unknown;
    sizes?: ContractSizeInfo;
}
export interface CompileError {
    severity: string;
    message: string;
    formattedMessage?: string;
    sourceLocation?: unknown;
    code?: string;
}
export interface CompileResult {
    artifacts: ContractArtifact[];
    errors: CompileError[];
    sources: string[];
    cached?: boolean;
    solcVersion?: string;
    durationMs?: number;
    standardJsonInput?: Record<string, unknown>;
    generatedTypes?: string[];
}
export declare function formatSizeReport(artifacts: ContractArtifact[]): string;
export declare class VXCompiler {
    private backend?;
    constructor(backend?: SolcBackend | undefined);
    private getDefaultBackend;
    private resolveTargetEntries;
    private collectPragmas;
    private prepareCompilation;
    private executeWithBackend;
    private emitOutputs;
    compile(opts: CompileOptions): CompileResult;
    compileAsync(opts: CompileOptions): Promise<CompileResult>;
    private writeArtifacts;
}
