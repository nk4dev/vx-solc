import type { SolcBackend } from './compiler';
export interface Semver {
    major: number;
    minor: number;
    patch: number;
}
export declare function parseSemver(version: string): Semver | null;
export declare function compareSemver(a: Semver, b: Semver): number;
export declare function satisfiesPragma(version: string, pragmaRange: string): boolean;
export declare function satisfiesAllPragmas(version: string, pragmas: string[]): boolean;
export interface SolcManagerOptions {
    cacheDir?: string;
    mirrorUrl?: string;
    fetchFn?: (url: string) => Promise<string>;
    wrapSoljson?: (mod: unknown) => SolcBackend;
    localSolc?: SolcBackend;
    autoDownload?: boolean;
}
export interface SolcResolveRequest {
    version?: string;
    pragmas?: string[];
}
export interface SolcResolveResult {
    backend: SolcBackend;
    version: string;
}
export declare class SolcVersionManager {
    readonly cacheDir: string;
    readonly mirrorUrl: string;
    private readonly fetchFn;
    private readonly wrapSoljson;
    private readonly localSolc?;
    private readonly autoDownload;
    constructor(opts?: SolcManagerOptions);
    private getLocalSolc;
    listCachedVersions(): Array<{
        version: string;
        filePath: string;
    }>;
    private matchesRequest;
    resolveSync(req: SolcResolveRequest): SolcResolveResult | null;
    resolve(req: SolcResolveRequest): Promise<SolcResolveResult>;
}
