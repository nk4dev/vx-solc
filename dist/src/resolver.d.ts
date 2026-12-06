import { Token } from './lexer';
export interface ResolvedSource {
    absolutePath: string;
    virtualPath: string;
    content: string;
    tokens: Token[];
    imports?: string[];
}
export interface ResolverOptions {
    basePath: string;
    remappings?: Record<string, string>;
    includePaths?: string[];
    autoRemappings?: boolean;
    exclude?: string[];
}
export declare function loadRemappingsFile(basePath: string): Record<string, string>;
export declare function discoverSources(entries: string | string[], basePath: string, exclude?: string[]): string[];
export declare class ImportResolver {
    private opts;
    private cache;
    private effectiveRemappings;
    constructor(opts: ResolverOptions);
    getEffectiveRemappings(): Record<string, string>;
    resolveEntry(entry: string): ResolvedSource;
    resolveGraph(entry: string): Map<string, ResolvedSource>;
    resolveGraphMany(entries: string[], exclude?: string[]): Map<string, ResolvedSource>;
    private walk;
    private resolveImport;
    private tryNodeModules;
    private applyRemappings;
    private virtual;
    private load;
}
