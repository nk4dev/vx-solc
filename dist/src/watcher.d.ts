import type { CompileOptions, CompileResult, VXCompiler } from './compiler';
export interface WatchOptions {
    debounceMs?: number;
    onCompile?: (result: CompileResult, changedFile?: string) => void;
    onError?: (err: unknown) => void;
}
export interface CompileWatcher {
    close(): void;
}
export declare function watchCompile(compiler: VXCompiler, opts: CompileOptions & WatchOptions): CompileWatcher;
