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
exports.loadVxcConfig = loadVxcConfig;
const fs = __importStar(require("fs"));
const node_module_1 = require("node:module");
const path = __importStar(require("path"));
const nodeRequire = typeof require === 'function'
    ? require
    : (0, node_module_1.createRequire)(path.join(process.cwd(), 'package.json'));
function loadJsModule(filePath) {
    const resolved = path.resolve(filePath);
    if (nodeRequire.cache && resolved in nodeRequire.cache) {
        delete nodeRequire.cache[resolved];
    }
    let exported = nodeRequire(resolved);
    if (exported && typeof exported === 'object' && 'default' in exported) {
        exported = exported.default;
    }
    if (typeof exported === 'function') {
        exported = exported();
    }
    return exported;
}
function loadVxcConfig(basePath = process.cwd(), explicitPath) {
    const base = path.resolve(basePath);
    const candidates = explicitPath
        ? [path.resolve(base, explicitPath)]
        : [
            path.join(base, 'vx.config.js'),
            path.join(base, 'vx.config.json'),
            path.join(base, 'vxc.config.json'),
        ];
    let found;
    for (const c of candidates) {
        if (fs.existsSync(c)) {
            found = c;
            break;
        }
    }
    if (!found)
        return null;
    let parsed;
    if (found.endsWith('.js') || found.endsWith('.cjs')) {
        parsed = loadJsModule(found);
    }
    else {
        parsed = JSON.parse(fs.readFileSync(found, 'utf8'));
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return null;
    }
    const obj = parsed;
    if (found.endsWith('vxc.config.json') && !('compiler' in obj) && !('compile' in obj)) {
        return obj;
    }
    const section = obj.compiler ?? obj.compile;
    if (!section || typeof section !== 'object' || Array.isArray(section)) {
        return null;
    }
    return section;
}
