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
exports.SolcVersionManager = void 0;
exports.parseSemver = parseSemver;
exports.compareSemver = compareSemver;
exports.satisfiesPragma = satisfiesPragma;
exports.satisfiesAllPragmas = satisfiesAllPragmas;
const fs = __importStar(require("fs"));
const https = __importStar(require("node:https"));
const os = __importStar(require("os"));
const path = __importStar(require("path"));
function parseSemver(version) {
    const match = version.trim().match(/^v?(\d+)\.(\d+)\.(\d+)/);
    if (!match)
        return null;
    return {
        major: Number(match[1]),
        minor: Number(match[2]),
        patch: Number(match[3]),
    };
}
function compareSemver(a, b) {
    if (a.major !== b.major)
        return a.major - b.major;
    if (a.minor !== b.minor)
        return a.minor - b.minor;
    return a.patch - b.patch;
}
function satisfiesSingleComparator(v, comp) {
    const trimmed = comp.trim();
    if (!trimmed || trimmed === '*')
        return true;
    if (trimmed.startsWith('^')) {
        const target = parseSemver(trimmed.slice(1));
        if (!target)
            return false;
        if (compareSemver(v, target) < 0)
            return false;
        if (target.major > 0) {
            return v.major === target.major;
        }
        if (target.minor > 0) {
            return v.major === 0 && v.minor === target.minor;
        }
        return v.major === 0 && v.minor === 0 && v.patch === target.patch;
    }
    if (trimmed.startsWith('~')) {
        const target = parseSemver(trimmed.slice(1));
        if (!target)
            return false;
        return (compareSemver(v, target) >= 0 &&
            v.major === target.major &&
            v.minor === target.minor);
    }
    if (trimmed.startsWith('>=')) {
        const target = parseSemver(trimmed.slice(2));
        return target ? compareSemver(v, target) >= 0 : false;
    }
    if (trimmed.startsWith('<=')) {
        const target = parseSemver(trimmed.slice(2));
        return target ? compareSemver(v, target) <= 0 : false;
    }
    if (trimmed.startsWith('>')) {
        const target = parseSemver(trimmed.slice(1));
        return target ? compareSemver(v, target) > 0 : false;
    }
    if (trimmed.startsWith('<')) {
        const target = parseSemver(trimmed.slice(1));
        return target ? compareSemver(v, target) < 0 : false;
    }
    if (trimmed.startsWith('=')) {
        const target = parseSemver(trimmed.slice(1));
        return target ? compareSemver(v, target) === 0 : false;
    }
    const exact = parseSemver(trimmed);
    return exact ? compareSemver(v, exact) === 0 : false;
}
function satisfiesPragma(version, pragmaRange) {
    const v = parseSemver(version);
    if (!v)
        return false;
    const orClauses = pragmaRange.split('||').map((s) => s.trim()).filter(Boolean);
    if (orClauses.length === 0)
        return true;
    return orClauses.some((clause) => {
        // Normalize spaces after operators like ">= 0.8.0" -> ">=0.8.0"
        const normalized = clause.replace(/([<>^~=]=?)\s+/g, '$1');
        const parts = normalized.split(/\s+/).filter(Boolean);
        return parts.every((p) => satisfiesSingleComparator(v, p));
    });
}
function satisfiesAllPragmas(version, pragmas) {
    if (pragmas.length === 0)
        return true;
    return pragmas.every((p) => satisfiesPragma(version, p));
}
function defaultFetch(url) {
    return new Promise((resolve, reject) => {
        https
            .get(url, (res) => {
            if (res.statusCode &&
                res.statusCode >= 300 &&
                res.statusCode < 400 &&
                res.headers.location) {
                defaultFetch(res.headers.location).then(resolve, reject);
                return;
            }
            if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
                reject(new Error(`HTTP ${res.statusCode ?? 0} fetching ${url}`));
                return;
            }
            const chunks = [];
            res.on('data', (chunk) => chunks.push(chunk));
            res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
            res.on('error', reject);
        })
            .on('error', reject);
    });
}
function defaultWrapSoljson(soljsonModule) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const wrapper = require('solc/wrapper');
    return wrapper(soljsonModule);
}
class SolcVersionManager {
    constructor(opts = {}) {
        this.cacheDir =
            opts.cacheDir ??
                process.env.VXC_SOLC_CACHE_DIR ??
                path.join(os.homedir(), '.vxc', 'solc-cache');
        this.mirrorUrl = (opts.mirrorUrl ?? 'https://binaries.soliditylang.org/bin').replace(/\/+$/, '');
        this.fetchFn = opts.fetchFn ?? defaultFetch;
        this.wrapSoljson = opts.wrapSoljson ?? defaultWrapSoljson;
        this.localSolc = opts.localSolc;
        this.autoDownload = opts.autoDownload ?? true;
    }
    getLocalSolc() {
        if (this.localSolc)
            return this.localSolc;
        try {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            return require('solc');
        }
        catch {
            return null;
        }
    }
    listCachedVersions() {
        if (!fs.existsSync(this.cacheDir))
            return [];
        const files = fs.readdirSync(this.cacheDir);
        const results = [];
        for (const file of files) {
            const m = file.match(/^soljson-v(\d+\.\d+\.\d+)\+.*\.js$/);
            if (m?.[1]) {
                results.push({
                    version: m[1],
                    filePath: path.join(this.cacheDir, file),
                });
            }
        }
        return results.sort((a, b) => {
            const sa = parseSemver(a.version);
            const sb = parseSemver(b.version);
            if (!sa || !sb)
                return 0;
            return compareSemver(sb, sa);
        });
    }
    matchesRequest(version, req) {
        if (req.version && req.version !== 'auto') {
            return satisfiesPragma(version, req.version);
        }
        return satisfiesAllPragmas(version, req.pragmas ?? []);
    }
    resolveSync(req) {
        const local = this.getLocalSolc();
        if (local) {
            const localVerRaw = local.version ? local.version() : '';
            const parsed = parseSemver(localVerRaw);
            if (parsed) {
                const clean = `${parsed.major}.${parsed.minor}.${parsed.patch}`;
                if (this.matchesRequest(clean, req)) {
                    return { backend: local, version: clean };
                }
            }
        }
        for (const cached of this.listCachedVersions()) {
            if (this.matchesRequest(cached.version, req)) {
                // eslint-disable-next-line @typescript-eslint/no-require-imports
                const mod = require(cached.filePath);
                return { backend: this.wrapSoljson(mod), version: cached.version };
            }
        }
        return null;
    }
    async resolve(req) {
        const syncHit = this.resolveSync(req);
        if (syncHit)
            return syncHit;
        if (!this.autoDownload) {
            throw new Error(`VXC: no cached solc satisfies ${req.version ?? (req.pragmas?.join(' && ') || 'request')} and autoDownload is disabled`);
        }
        const listRaw = await this.fetchFn(`${this.mirrorUrl}/list.json`);
        const list = JSON.parse(listRaw);
        const releases = list.releases ?? {};
        const candidates = Object.keys(releases)
            .filter((ver) => this.matchesRequest(ver, req))
            .sort((a, b) => {
            const sa = parseSemver(a);
            const sb = parseSemver(b);
            if (!sa || !sb)
                return 0;
            return compareSemver(sb, sa);
        });
        if (candidates.length === 0) {
            throw new Error(`VXC: no solc release found matching ${req.version ?? (req.pragmas?.join(' && ') || 'request')}`);
        }
        const chosen = candidates[0];
        const buildFile = releases[chosen];
        const destPath = path.join(this.cacheDir, buildFile);
        if (!fs.existsSync(destPath)) {
            const code = await this.fetchFn(`${this.mirrorUrl}/${buildFile}`);
            fs.mkdirSync(this.cacheDir, { recursive: true });
            const tmp = `${destPath}.tmp`;
            fs.writeFileSync(tmp, code, 'utf8');
            fs.renameSync(tmp, destPath);
        }
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const mod = require(destPath);
        return { backend: this.wrapSoljson(mod), version: chosen };
    }
}
exports.SolcVersionManager = SolcVersionManager;
