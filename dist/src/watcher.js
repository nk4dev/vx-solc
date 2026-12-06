"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.watchCompile = watchCompile;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
function watchCompile(compiler, opts) {
    const basePath = path.resolve(opts.basePath ?? process.cwd());
    const debounceMs = opts.debounceMs ?? 200;
    const watchers = new Map();
    let timer = null;
    let closed = false;
    let running = false;
    let pendingFile;
    const ensureWatchDir = (dir) => {
        const absDir = path.resolve(dir);
        if (watchers.has(absDir) || !fs.existsSync(absDir))
            return;
        try {
            const w = fs.watch(absDir, (_eventType, filename) => {
                if (closed)
                    return;
                const name = filename ? String(filename) : '';
                if (name && !name.endsWith('.sol') && name !== 'remappings.txt') {
                    return;
                }
                pendingFile = name ? path.join(absDir, name) : absDir;
                if (timer)
                    clearTimeout(timer);
                timer = setTimeout(() => {
                    void runBuild(pendingFile);
                }, debounceMs);
            });
            watchers.set(absDir, w);
        }
        catch {
            // Ignore unwatchable directories
        }
    };
    const syncWatchedDirs = (sources) => {
        ensureWatchDir(basePath);
        for (const src of sources) {
            const abs = path.isAbsolute(src) ? src : path.resolve(basePath, src);
            ensureWatchDir(path.dirname(abs));
        }
        const entries = opts.entries ?? (opts.entry ? [opts.entry] : []);
        for (const e of entries) {
            if (!e.includes('*') && !e.includes('?')) {
                const abs = path.resolve(basePath, e);
                if (fs.existsSync(abs)) {
                    const stat = fs.statSync(abs);
                    ensureWatchDir(stat.isDirectory() ? abs : path.dirname(abs));
                }
            }
        }
    };
    const runBuild = async (changedFile) => {
        if (closed || running)
            return;
        running = true;
        try {
            const result = await compiler.compileAsync(opts);
            syncWatchedDirs(result.sources);
            opts.onCompile?.(result, changedFile);
        }
        catch (err) {
            opts.onError?.(err);
        }
        finally {
            running = false;
        }
    };
    syncWatchedDirs([]);
    void runBuild(undefined);
    return {
        close() {
            closed = true;
            if (timer) {
                clearTimeout(timer);
                timer = null;
            }
            for (const w of watchers.values()) {
                w.close();
            }
            watchers.clear();
        },
    };
}
