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
exports.ImportResolver = void 0;
exports.loadRemappingsFile = loadRemappingsFile;
exports.discoverSources = discoverSources;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const lexer_1 = require("./lexer");
const DEFAULT_IGNORED_DIRS = new Set([
    'node_modules',
    '.git',
    'artifacts',
    'out',
    'cache',
    '.vxc-cache',
]);
function loadRemappingsFile(basePath) {
    const file = path.join(path.resolve(basePath), 'remappings.txt');
    if (!fs.existsSync(file))
        return {};
    try {
        const raw = fs.readFileSync(file, 'utf8');
        const result = {};
        for (const rawLine of raw.split(/\r?\n/)) {
            const line = rawLine.trim();
            if (!line || line.startsWith('#'))
                continue;
            const eq = line.indexOf('=');
            if (eq <= 0)
                continue;
            const k = line.slice(0, eq).trim();
            const v = line.slice(eq + 1).trim();
            if (k)
                result[k] = v;
        }
        return result;
    }
    catch {
        return {};
    }
}
function globToRegExp(pattern) {
    const norm = pattern.replace(/\\/g, '/').replace(/^\.\//, '');
    let regex = '^';
    let i = 0;
    while (i < norm.length) {
        const c = norm[i];
        if (c === '*') {
            if (norm[i + 1] === '*') {
                if (norm[i + 2] === '/') {
                    regex += '(?:.*/)?';
                    i += 3;
                }
                else {
                    regex += '.*';
                    i += 2;
                }
            }
            else {
                regex += '[^/]*';
                i++;
            }
        }
        else if (c === '?') {
            regex += '[^/]';
            i++;
        }
        else if ('\\^$.|+()[]{}'.includes(c)) {
            regex += '\\' + c;
            i++;
        }
        else {
            regex += c;
            i++;
        }
    }
    regex += '$';
    return new RegExp(regex);
}
function matchesAnyPattern(relPath, patterns) {
    const norm = relPath.replace(/\\/g, '/').replace(/^\.\//, '');
    return patterns.some((re) => re.test(norm));
}
function walkSolFiles(dir, basePath, results, skipDefaultDirs) {
    if (!fs.existsSync(dir))
        return;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            if (skipDefaultDirs && DEFAULT_IGNORED_DIRS.has(entry.name))
                continue;
            walkSolFiles(full, basePath, results, skipDefaultDirs);
        }
        else if (entry.isFile() && entry.name.endsWith('.sol')) {
            const rel = path.relative(basePath, full).replace(/\\/g, '/');
            results.push(rel.startsWith('..') ? full.replace(/\\/g, '/') : rel);
        }
    }
}
function discoverSources(entries, basePath, exclude) {
    const base = path.resolve(basePath);
    const list = Array.isArray(entries) ? entries : [entries];
    const excludeRegexes = (exclude ?? []).map(globToRegExp);
    const found = new Set();
    for (const rawEntry of list) {
        const entry = rawEntry.trim();
        if (!entry)
            continue;
        if (entry.includes('*') || entry.includes('?')) {
            const allSol = [];
            walkSolFiles(base, base, allSol, true);
            const matcher = globToRegExp(entry);
            for (const rel of allSol) {
                if (matcher.test(rel)) {
                    found.add(rel);
                }
            }
            continue;
        }
        const abs = path.resolve(base, entry);
        if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) {
            const dirFiles = [];
            walkSolFiles(abs, base, dirFiles, true);
            for (const f of dirFiles)
                found.add(f);
        }
        else {
            const rel = path.relative(base, abs).replace(/\\/g, '/');
            found.add(rel.startsWith('..') ? entry.replace(/\\/g, '/') : rel);
        }
    }
    return [...found]
        .filter((p) => !matchesAnyPattern(p, excludeRegexes))
        .sort();
}
class ImportResolver {
    constructor(opts) {
        this.opts = opts;
        this.cache = new Map();
        const fileRemappings = opts.autoRemappings !== false ? loadRemappingsFile(opts.basePath) : {};
        this.effectiveRemappings = {
            ...fileRemappings,
            ...(opts.remappings ?? {}),
        };
    }
    getEffectiveRemappings() {
        return { ...this.effectiveRemappings };
    }
    resolveEntry(entry) {
        const abs = path.resolve(this.opts.basePath, entry);
        return this.load(abs, this.virtual(abs));
    }
    resolveGraph(entry) {
        const graph = new Map();
        const root = this.resolveEntry(entry);
        this.walk(root, graph);
        return graph;
    }
    resolveGraphMany(entries, exclude) {
        const discovered = discoverSources(entries, this.opts.basePath, exclude ?? this.opts.exclude);
        const graph = new Map();
        for (const entry of discovered) {
            const root = this.resolveEntry(entry);
            this.walk(root, graph);
        }
        return graph;
    }
    walk(src, graph) {
        if (graph.has(src.virtualPath))
            return;
        graph.set(src.virtualPath, src);
        const resolvedImports = [];
        for (const t of src.tokens) {
            if (t.kind !== 'import')
                continue;
            const child = this.resolveImport(t.path, src.absolutePath, src.virtualPath);
            resolvedImports.push(child.virtualPath);
            this.walk(child, graph);
        }
        src.imports = resolvedImports;
    }
    resolveImport(spec, fromFile, fromVirtualPath) {
        const remapped = this.applyRemappings(spec);
        if (remapped.startsWith('./') || remapped.startsWith('../')) {
            const abs = path.resolve(path.dirname(fromFile), remapped);
            const isLogicalPackagePath = fromVirtualPath !== this.virtual(fromFile);
            const childVirtual = isLogicalPackagePath
                ? path.posix.normalize(path.posix.join(path.posix.dirname(fromVirtualPath), remapped))
                : this.virtual(abs);
            return this.load(abs, childVirtual);
        }
        // Try candidates: relative to fromFile, in includePaths, or relative to basePath
        const searchDirs = [
            path.dirname(fromFile),
            ...(this.opts.includePaths ?? []),
            this.opts.basePath,
        ];
        for (const dir of searchDirs) {
            const candidate = path.resolve(dir, remapped);
            if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
                return this.load(candidate, this.virtual(candidate));
            }
        }
        // Try looking up node_modules (first from importing file's dir, then basePath)
        const nm = this.tryNodeModules(remapped, fromFile);
        if (nm) {
            return this.load(nm, remapped.replace(/\\/g, '/'));
        }
        throw new Error(`VXC: cannot resolve import "${spec}" from ${fromFile}`);
    }
    tryNodeModules(spec, fromFile) {
        const starts = [path.dirname(fromFile), path.resolve(this.opts.basePath)];
        for (const start of starts) {
            let dir = start;
            while (true) {
                const candidate = path.join(dir, 'node_modules', spec);
                if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
                    return candidate;
                }
                const parent = path.dirname(dir);
                if (parent === dir)
                    break;
                dir = parent;
            }
        }
        return null;
    }
    applyRemappings(spec) {
        const entries = Object.entries(this.effectiveRemappings).sort((a, b) => b[0].length - a[0].length);
        for (const [k, v] of entries) {
            if (spec.startsWith(k)) {
                return v + spec.slice(k.length);
            }
        }
        return spec;
    }
    virtual(abs) {
        const rel = path.relative(this.opts.basePath, abs).replace(/\\/g, '/');
        return rel.startsWith('..') ? abs.replace(/\\/g, '/') : rel;
    }
    load(abs, virtualPath) {
        const cacheKey = `${abs}::${virtualPath}`;
        const cached = this.cache.get(cacheKey);
        if (cached)
            return cached;
        if (!fs.existsSync(abs)) {
            throw new Error(`VXC: source not found: ${abs}`);
        }
        const content = fs.readFileSync(abs, 'utf8');
        const src = {
            absolutePath: abs,
            virtualPath,
            content,
            tokens: (0, lexer_1.lex)(content),
        };
        this.cache.set(cacheKey, src);
        return src;
    }
}
exports.ImportResolver = ImportResolver;
