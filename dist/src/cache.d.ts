export interface CacheKeyParams {
    backendVersion: string;
    settings: Record<string, unknown>;
    sources: Array<{
        virtualPath: string;
        content: string;
    }>;
}
export interface CachedCompileEntry<TResult = unknown> {
    key: string;
    createdAt: string;
    result: TResult;
}
export declare class BuildCache<TResult = unknown> {
    private readonly cacheFile;
    private store;
    constructor(cacheDir: string);
    private load;
    computeKey(params: CacheKeyParams): string;
    get(key: string): TResult | null;
    set(key: string, result: TResult): void;
    save(): void;
    clear(): void;
}
