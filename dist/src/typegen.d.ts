import type { ContractArtifact } from './compiler';
export interface AbiParam {
    name?: string;
    type: string;
    internalType?: string;
    components?: AbiParam[];
    indexed?: boolean;
}
export interface AbiItem {
    type: 'function' | 'constructor' | 'event' | 'error' | 'fallback' | 'receive';
    name?: string;
    inputs?: AbiParam[];
    outputs?: AbiParam[];
    stateMutability?: string;
}
export declare function solTypeToTs(param: AbiParam): string;
export declare function generateContractTypes(artifact: ContractArtifact): string;
export declare function emitTypeDefinitions(artifacts: ContractArtifact[], outDir: string): string[];
