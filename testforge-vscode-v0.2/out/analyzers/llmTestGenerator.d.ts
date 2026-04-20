import { FunctionInfo, AnalysisResult } from './types';
/**
 * LLM Test Generator — Uses Anthropic Claude API to generate
 * context-aware, intelligent tests instead of skeleton templates.
 */
export declare class LLMTestGenerator {
    private apiKey;
    constructor();
    isConfigured(): boolean;
    promptForApiKey(): Promise<boolean>;
    /**
     * Generate intelligent tests for a single function using LLM
     */
    generateForFunction(fn: FunctionInfo, sourceCode: string, language: string, existingTests?: string): Promise<string>;
    /**
     * Generate tests for all untested functions in a file
     */
    generateForFile(result: AnalysisResult, sourceCode: string): Promise<string>;
    private buildPrompt;
    private buildFilePrompt;
    private extractFunctionBody;
    private callAnthropic;
}
