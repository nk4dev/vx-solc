export interface VxcConfig {
    entry?: string;
    entries?: string[];
    exclude?: string[];
    outDir?: string;
    basePath?: string;
    optimizer?: {
        enabled: boolean;
        runs?: number;
    };
    evmVersion?: string;
    viaIR?: boolean;
    remappings?: Record<string, string>;
    autoRemappings?: boolean;
    includePaths?: string[];
    metadata?: boolean;
    solcVersion?: string;
    solcCacheDir?: string;
    autoDownloadSolc?: boolean;
    cache?: boolean;
    cacheDir?: string;
    gasEstimates?: boolean;
    storageLayout?: boolean;
    emitStandardJson?: boolean;
    emitTypes?: boolean | string;
    sizeWarning?: boolean;
}
export declare function loadVxcConfig(basePath?: string, explicitPath?: string): VxcConfig | null;
