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
exports.solTypeToTs = solTypeToTs;
exports.generateContractTypes = generateContractTypes;
exports.emitTypeDefinitions = emitTypeDefinitions;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
function solTypeToTs(param) {
    const t = param.type.trim();
    const arrayMatch = t.match(/^(.*)\[(\d*)\]$/);
    if (arrayMatch) {
        const inner = solTypeToTs({ ...param, type: arrayMatch[1] });
        return `readonly (${inner})[]`;
    }
    if (t === 'tuple') {
        const comps = param.components ?? [];
        if (comps.length === 0)
            return 'readonly unknown[]';
        const fields = comps.map((c, idx) => {
            const key = c.name && /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(c.name) ? c.name : `arg${idx}`;
            return `readonly ${key}: ${solTypeToTs(c)}`;
        });
        return `{ ${fields.join('; ')} }`;
    }
    if (/^u?int(\d+)?$/.test(t))
        return 'bigint';
    if (t === 'address')
        return '`0x${string}`';
    if (t === 'bool')
        return 'boolean';
    if (t === 'string')
        return 'string';
    if (/^bytes(\d+)?$/.test(t))
        return '`0x${string}`';
    return 'unknown';
}
function formatParamsTuple(params = []) {
    if (params.length === 0)
        return 'readonly []';
    const items = params.map((p, idx) => {
        const ts = solTypeToTs(p);
        const label = p.name && /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(p.name) ? `${p.name}: ` : `arg${idx}: `;
        return `${label}${ts}`;
    });
    return `readonly [${items.join(', ')}]`;
}
function formatReturnType(outputs = []) {
    if (outputs.length === 0)
        return 'void';
    if (outputs.length === 1)
        return solTypeToTs(outputs[0]);
    return `readonly [${outputs.map((o) => solTypeToTs(o)).join(', ')}]`;
}
function sanitizeIdent(name) {
    const cleaned = name.replace(/[^a-zA-Z0-9_$]/g, '_');
    return /^[a-zA-Z_$]/.test(cleaned) ? cleaned : `_${cleaned}`;
}
function generateContractTypes(artifact) {
    const name = sanitizeIdent(artifact.contractName);
    const abi = (artifact.abi ?? []);
    const readFns = abi.filter((item) => item.type === 'function' &&
        item.name &&
        (item.stateMutability === 'view' || item.stateMutability === 'pure'));
    const writeFns = abi.filter((item) => item.type === 'function' &&
        item.name &&
        item.stateMutability !== 'view' &&
        item.stateMutability !== 'pure');
    const events = abi.filter((item) => item.type === 'event' && item.name);
    const errors = abi.filter((item) => item.type === 'error' && item.name);
    const renderMethodLines = (items, isWrite) => {
        const lines = [];
        const seen = new Map();
        for (const fn of items) {
            const fnName = fn.name;
            const count = (seen.get(fnName) ?? 0) + 1;
            seen.set(fnName, count);
            const key = count > 1 ? `'${fnName}(${(fn.inputs ?? []).map((i) => i.type).join(',')})'` : fnName;
            const args = formatParamsTuple(fn.inputs);
            const ret = isWrite ? 'Promise<`0x${string}`>' : `Promise<${formatReturnType(fn.outputs)}>`;
            lines.push(`  ${key}: (args: ${args}) => ${ret};`);
        }
        return lines;
    };
    const renderRecordLines = (items) => {
        const lines = [];
        const seen = new Set();
        for (const item of items) {
            const itemName = item.name;
            if (seen.has(itemName))
                continue;
            seen.add(itemName);
            lines.push(`  ${itemName}: ${formatParamsTuple(item.inputs)};`);
        }
        return lines;
    };
    const readLines = renderMethodLines(readFns, false);
    const writeLines = renderMethodLines(writeFns, true);
    const eventLines = renderRecordLines(events);
    const errorLines = renderRecordLines(errors);
    return [
        '// Auto-generated by @vx3/solc-compiler (vxc). Do not edit manually.',
        '',
        `export const ${name}Abi = ${JSON.stringify(abi, null, 2)} as const;`,
        '',
        `export const ${name}Bytecode = ${JSON.stringify(artifact.bytecode)} as const;`,
        `export const ${name}DeployedBytecode = ${JSON.stringify(artifact.deployedBytecode)} as const;`,
        '',
        `export interface ${name}ReadMethods {`,
        ...readLines,
        '}',
        '',
        `export interface ${name}WriteMethods {`,
        ...writeLines,
        '}',
        '',
        `export interface ${name}Events {`,
        ...eventLines,
        '}',
        '',
        `export interface ${name}Errors {`,
        ...errorLines,
        '}',
        '',
        `export const ${name}Artifact = {`,
        `  contractName: ${JSON.stringify(artifact.contractName)},`,
        `  sourcePath: ${JSON.stringify(artifact.sourcePath)},`,
        `  abi: ${name}Abi,`,
        `  bytecode: ${name}Bytecode,`,
        `  deployedBytecode: ${name}DeployedBytecode,`,
        '} as const;',
        '',
    ].join('\n');
}
function emitTypeDefinitions(artifacts, outDir) {
    fs.mkdirSync(outDir, { recursive: true });
    const nameCounts = new Map();
    for (const a of artifacts) {
        nameCounts.set(a.contractName, (nameCounts.get(a.contractName) ?? 0) + 1);
    }
    const written = [];
    const exportsList = [];
    for (const a of artifacts) {
        const hasDup = (nameCounts.get(a.contractName) ?? 0) > 1;
        const safeSource = a.sourcePath.replace(/[^a-zA-Z0-9._-]/g, '_');
        const baseName = hasDup ? `${safeSource}_${a.contractName}` : a.contractName;
        const filePath = path.join(outDir, `${baseName}.ts`);
        fs.writeFileSync(filePath, generateContractTypes(a), 'utf8');
        written.push(filePath);
        exportsList.push(`export * from './${baseName}';`);
    }
    const indexPath = path.join(outDir, 'index.ts');
    fs.writeFileSync(indexPath, ['// Auto-generated by @vx3/solc-compiler (vxc).', ...exportsList, ''].join('\n'), 'utf8');
    written.push(indexPath);
    return written;
}
