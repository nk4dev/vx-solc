"use strict";
// Minimal Solidity frontend lexer used by VXC for import/pragma/contract discovery.
// Full Solidity parsing and AST generation is delegated to the configured solc backend.
// The lexer's job is dependency graph construction and pragma extraction so VXC
// can resolve sources before invoking the backend.
Object.defineProperty(exports, "__esModule", { value: true });
exports.lex = lex;
exports.extractPragmaVersion = extractPragmaVersion;
exports.extractSpdxLicense = extractSpdxLicense;
function lex(source) {
    const tokens = [];
    const len = source.length;
    let i = 0;
    let line = 1;
    let braceDepth = 0;
    while (i < len) {
        const c = source[i];
        const next = i + 1 < len ? source[i + 1] : '';
        // Handle newlines
        if (c === '\n') {
            line++;
            i++;
            continue;
        }
        if (c === '\r') {
            if (next === '\n') {
                i++;
            }
            line++;
            i++;
            continue;
        }
        // Skip whitespace
        if (c === ' ' || c === '\t' || c === '\v' || c === '\f') {
            i++;
            continue;
        }
        // Line comment: // ...
        if (c === '/' && next === '/') {
            i += 2;
            while (i < len && source[i] !== '\n' && source[i] !== '\r') {
                i++;
            }
            continue;
        }
        // Block comment: /* ... */
        if (c === '/' && next === '*') {
            i += 2;
            while (i < len) {
                if (source[i] === '\n') {
                    line++;
                    i++;
                }
                else if (source[i] === '\r') {
                    if (i + 1 < len && source[i + 1] === '\n') {
                        i++;
                    }
                    line++;
                    i++;
                }
                else if (source[i] === '*' && i + 1 < len && source[i + 1] === '/') {
                    i += 2;
                    break;
                }
                else {
                    i++;
                }
            }
            continue;
        }
        // String literals outside of import (e.g. variable assignments)
        if (c === '"' || c === "'") {
            const quote = c;
            i++;
            while (i < len) {
                if (source[i] === '\\') {
                    i += 2; // skip escaped character
                    continue;
                }
                if (source[i] === quote) {
                    i++;
                    break;
                }
                if (source[i] === '\n') {
                    line++;
                }
                else if (source[i] === '\r') {
                    if (i + 1 < len && source[i + 1] === '\n') {
                        i++;
                    }
                    line++;
                }
                i++;
            }
            continue;
        }
        // Track top-level brace depth
        if (c === '{') {
            braceDepth++;
            i++;
            continue;
        }
        if (c === '}') {
            if (braceDepth > 0)
                braceDepth--;
            i++;
            continue;
        }
        // Identifier or keyword candidate
        if (isIdentStart(c)) {
            const startLine = line;
            let ident = '';
            while (i < len && isIdentPart(source[i])) {
                ident += source[i];
                i++;
            }
            if (ident === 'pragma' && braceDepth === 0) {
                // Collect up to semicolon
                let pragmaContent = '';
                while (i < len && source[i] !== ';') {
                    if (source[i] === '\n') {
                        line++;
                    }
                    else if (source[i] === '\r') {
                        if (i + 1 < len && source[i + 1] === '\n') {
                            i++;
                        }
                        line++;
                    }
                    pragmaContent += source[i];
                    i++;
                }
                if (i < len && source[i] === ';') {
                    i++; // consume ';'
                }
                tokens.push({
                    kind: 'pragma',
                    value: pragmaContent.trim(),
                    line: startLine,
                });
                continue;
            }
            if (ident === 'import' && braceDepth === 0) {
                // Collect statement up to semicolon
                let foundPath = null;
                while (i < len && source[i] !== ';') {
                    const ch = source[i];
                    const nxt = i + 1 < len ? source[i + 1] : '';
                    // Track newlines
                    if (ch === '\n') {
                        line++;
                        i++;
                        continue;
                    }
                    if (ch === '\r') {
                        if (nxt === '\n')
                            i++;
                        line++;
                        i++;
                        continue;
                    }
                    // Skip line comments inside import statement
                    if (ch === '/' && nxt === '/') {
                        i += 2;
                        while (i < len && source[i] !== '\n' && source[i] !== '\r')
                            i++;
                        continue;
                    }
                    // Skip block comments inside import statement
                    if (ch === '/' && nxt === '*') {
                        i += 2;
                        while (i < len) {
                            if (source[i] === '\n') {
                                line++;
                                i++;
                            }
                            else if (source[i] === '\r') {
                                if (i + 1 < len && source[i + 1] === '\n')
                                    i++;
                                line++;
                                i++;
                            }
                            else if (source[i] === '*' && i + 1 < len && source[i + 1] === '/') {
                                i += 2;
                                break;
                            }
                            else {
                                i++;
                            }
                        }
                        continue;
                    }
                    // String literal inside import statement (the import path!)
                    if (ch === '"' || ch === "'") {
                        const quote = ch;
                        i++;
                        let importPath = '';
                        while (i < len) {
                            if (source[i] === '\\') {
                                importPath += source[i + 1] ?? '';
                                i += 2;
                                continue;
                            }
                            if (source[i] === quote) {
                                i++;
                                break;
                            }
                            importPath += source[i];
                            i++;
                        }
                        foundPath = importPath;
                        continue;
                    }
                    i++;
                }
                if (i < len && source[i] === ';') {
                    i++; // consume ';'
                }
                if (foundPath !== null) {
                    tokens.push({
                        kind: 'import',
                        path: foundPath,
                        line: startLine,
                    });
                }
                continue;
            }
            if ((ident === 'contract' || ident === 'interface' || ident === 'library') &&
                braceDepth === 0) {
                // Skip whitespace and comments to find the contract/interface/library name
                while (i < len) {
                    const ch = source[i];
                    const nxt = i + 1 < len ? source[i + 1] : '';
                    if (ch === ' ' || ch === '\t' || ch === '\v' || ch === '\f') {
                        i++;
                        continue;
                    }
                    if (ch === '\n') {
                        line++;
                        i++;
                        continue;
                    }
                    if (ch === '\r') {
                        if (nxt === '\n')
                            i++;
                        line++;
                        i++;
                        continue;
                    }
                    if (ch === '/' && nxt === '/') {
                        i += 2;
                        while (i < len && source[i] !== '\n' && source[i] !== '\r')
                            i++;
                        continue;
                    }
                    if (ch === '/' && nxt === '*') {
                        i += 2;
                        while (i < len) {
                            if (source[i] === '\n') {
                                line++;
                                i++;
                            }
                            else if (source[i] === '\r') {
                                if (i + 1 < len && source[i + 1] === '\n')
                                    i++;
                                line++;
                                i++;
                            }
                            else if (source[i] === '*' && i + 1 < len && source[i + 1] === '/') {
                                i += 2;
                                break;
                            }
                            else {
                                i++;
                            }
                        }
                        continue;
                    }
                    break;
                }
                if (i < len && isIdentStart(source[i])) {
                    let name = '';
                    while (i < len && isIdentPart(source[i])) {
                        name += source[i];
                        i++;
                    }
                    tokens.push({
                        kind: 'contract',
                        name,
                        line: startLine,
                    });
                }
                continue;
            }
            // Any other identifier (e.g. 'abstract', 'function', etc.)
            continue;
        }
        // Any other character
        i++;
    }
    return tokens;
}
function isIdentStart(c) {
    return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c === '_' || c === '$';
}
function isIdentPart(c) {
    return isIdentStart(c) || (c >= '0' && c <= '9');
}
function extractPragmaVersion(tokens) {
    const p = tokens.find((t) => t.kind === 'pragma' && /solidity/i.test(t.value));
    if (!p || p.kind !== 'pragma')
        return null;
    return p.value.replace(/solidity/i, '').trim();
}
function extractSpdxLicense(source) {
    const match = source.match(/SPDX-License-Identifier:\s*([^\s*]+)/i);
    return match?.[1]?.trim() ?? null;
}
