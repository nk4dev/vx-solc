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
exports.BuildCache = void 0;
const node_crypto_1 = require("node:crypto");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
function sha256(data) {
    return (0, node_crypto_1.createHash)('sha256').update(data, 'utf8').digest('hex');
}
function canonicalize(value) {
    if (Array.isArray(value)) {
        return value.map(canonicalize);
    }
    if (value && typeof value === 'object') {
        const sorted = {};
        for (const k of Object.keys(value).sort()) {
            const v = value[k];
            if (v !== undefined) {
                sorted[k] = canonicalize(v);
            }
        }
        return sorted;
    }
    return value;
}
class BuildCache {
    constructor(cacheDir) {
        this.cacheFile = path.join(path.resolve(cacheDir), 'vxc-cache.json');
        this.store = this.load();
    }
    load() {
        if (!fs.existsSync(this.cacheFile)) {
            return { version: 1, entries: {} };
        }
        try {
            const raw = fs.readFileSync(this.cacheFile, 'utf8');
            const parsed = JSON.parse(raw);
            if (parsed && parsed.version === 1 && parsed.entries && typeof parsed.entries === 'object') {
                return parsed;
            }
        }
        catch {
            // Corrupted cache — treat as empty
        }
        return { version: 1, entries: {} };
    }
    computeKey(params) {
        const sortedSources = [...params.sources]
            .sort((a, b) => a.virtualPath.localeCompare(b.virtualPath))
            .map((s) => [s.virtualPath, sha256(s.content)]);
        const payload = JSON.stringify({
            backendVersion: params.backendVersion,
            settings: canonicalize(params.settings),
            sources: sortedSources,
        });
        return sha256(payload);
    }
    get(key) {
        const entry = this.store.entries[key];
        return entry ? entry.result : null;
    }
    set(key, result) {
        this.store.entries[key] = {
            key,
            createdAt: new Date().toISOString(),
            result,
        };
    }
    save() {
        const dir = path.dirname(this.cacheFile);
        fs.mkdirSync(dir, { recursive: true });
        const tmp = `${this.cacheFile}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(this.store, null, 2), 'utf8');
        fs.renameSync(tmp, this.cacheFile);
    }
    clear() {
        this.store = { version: 1, entries: {} };
        if (fs.existsSync(this.cacheFile)) {
            fs.rmSync(this.cacheFile, { force: true });
        }
    }
}
exports.BuildCache = BuildCache;
