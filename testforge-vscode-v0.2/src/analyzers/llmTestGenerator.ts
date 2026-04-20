import * as vscode from 'vscode';
import { FunctionInfo, AnalysisResult } from './types';

/**
 * LLM Test Generator — Uses Anthropic Claude API to generate
 * context-aware, intelligent tests instead of skeleton templates.
 */
export class LLMTestGenerator {

    private apiKey: string | undefined;

    constructor() {
        this.apiKey = vscode.workspace.getConfiguration('testforge').get('anthropicApiKey');
    }

    isConfigured(): boolean {
        this.apiKey = vscode.workspace.getConfiguration('testforge').get('anthropicApiKey');
        return !!this.apiKey;
    }

    async promptForApiKey(): Promise<boolean> {
        const key = await vscode.window.showInputBox({
            prompt: 'Enter your Anthropic API key for AI-powered test generation',
            placeHolder: 'sk-ant-...',
            password: true,
            ignoreFocusOut: true
        });

        if (key) {
            await vscode.workspace.getConfiguration('testforge').update(
                'anthropicApiKey', key, vscode.ConfigurationTarget.Global
            );
            this.apiKey = key;
            return true;
        }
        return false;
    }

    /**
     * Generate intelligent tests for a single function using LLM
     */
    async generateForFunction(
        fn: FunctionInfo,
        sourceCode: string,
        language: string,
        existingTests?: string
    ): Promise<string> {
        if (!this.apiKey) {
            throw new Error('Anthropic API key not configured');
        }

        const functionBody = this.extractFunctionBody(sourceCode, fn);
        const prompt = this.buildPrompt(fn, functionBody, language, existingTests);

        try {
            const response = await this.callAnthropic(prompt);
            return response;
        } catch (error: any) {
            if (error.message?.includes('401')) {
                vscode.window.showErrorMessage('TestForge: Invalid API key. Check your Anthropic API key in settings.');
            } else if (error.message?.includes('429')) {
                vscode.window.showWarningMessage('TestForge: Rate limited. Please wait a moment and try again.');
            } else {
                vscode.window.showErrorMessage(`TestForge AI Error: ${error.message}`);
            }
            throw error;
        }
    }

    /**
     * Generate tests for all untested functions in a file
     */
    async generateForFile(result: AnalysisResult, sourceCode: string): Promise<string> {
        if (!this.apiKey) {
            throw new Error('Anthropic API key not configured');
        }

        const untestedFunctions = result.functions.filter(f => !f.hasCoverage && f.type !== 'class');

        if (untestedFunctions.length === 0) {
            return '// All functions are covered! 🎉';
        }

        const prompt = this.buildFilePrompt(untestedFunctions, sourceCode, result.language, result.fileName);

        try {
            return await this.callAnthropic(prompt);
        } catch (error: any) {
            vscode.window.showErrorMessage(`TestForge AI Error: ${error.message}`);
            throw error;
        }
    }

    // ── Private Methods ─────────────────────────────────────────

    private buildPrompt(fn: FunctionInfo, body: string, lang: string, existingTests?: string): string {
        const framework = lang === 'python' ? 'pytest' : 'Jest';
        const assertLib = lang === 'python' ? 'assert / pytest.raises' : 'expect(...).toBe / toThrow / toEqual';

        let prompt = `You are an expert test engineer. Generate comprehensive, production-quality tests for the following ${lang} function.

## Function to test:
\`\`\`${lang}
${body}
\`\`\`

## Function metadata:
- Name: ${fn.name}
- Parameters: ${fn.params.join(', ') || 'none'}
- Is async: ${fn.isAsync}
- Is exported: ${fn.isExported}
- Cyclomatic complexity: ${fn.complexity}
- Type: ${fn.type}

## Requirements:
- Use **${framework}** testing framework
- Use **${assertLib}** for assertions
- Include tests for:
  1. Happy path with valid inputs
  2. Edge cases (empty inputs, boundary values, null/undefined)
  3. Error handling (invalid types, missing params, thrown errors)
  ${fn.isAsync ? '4. Async behavior (resolved values, rejections, timeouts)' : ''}
  ${fn.complexity >= 5 ? '5. Each branch/condition path (high complexity detected)' : ''}
- Add descriptive test names that explain WHAT is being tested and WHY
- Add brief comments explaining non-obvious test logic
- Do NOT include any markdown — output ONLY raw code
- Do NOT include import statements (those will be added separately)
`;

        if (existingTests) {
            prompt += `\n## Existing tests (avoid duplicating these):\n\`\`\`${lang}\n${existingTests}\n\`\`\`\n`;
        }

        return prompt;
    }

    private buildFilePrompt(functions: FunctionInfo[], sourceCode: string, lang: string, fileName: string): string {
        const framework = lang === 'python' ? 'pytest' : 'Jest';
        const moduleName = fileName.replace(/\.[^.]+$/, '');

        const functionList = functions.map(f =>
            `- ${f.name}(${f.params.join(', ')}) — complexity: ${f.complexity}, async: ${f.isAsync}, exported: ${f.isExported}`
        ).join('\n');

        return `You are an expert test engineer. Generate a complete test file for the following ${lang} module.

## Source file: ${fileName}
\`\`\`${lang}
${sourceCode}
\`\`\`

## Untested functions that need tests:
${functionList}

## Requirements:
- Use **${framework}** testing framework
- Include proper imports at the top:
  ${lang === 'python'
    ? `  - \`import pytest\`\n  - \`from ${moduleName} import ${functions.map(f => f.name).join(', ')}\``
    : `  - \`import { ${functions.map(f => f.name).join(', ')} } from './${moduleName}';\``
  }
- For EACH function, include:
  1. Basic happy-path test
  2. Edge case test (empty/null/boundary)
  3. Error handling test
  ${functions.some(f => f.isAsync) ? '4. Async tests where applicable' : ''}
- Group tests by function using ${lang === 'python' ? 'class TestFunctionName' : "describe('functionName', ...)"} 
- Output ONLY raw code, no markdown formatting
- Add a header comment: "// TestForge — AI-generated tests for ${fileName}"
`;
    }

    private extractFunctionBody(sourceCode: string, fn: FunctionInfo): string {
        const lines = sourceCode.split('\n');
        const start = fn.line;
        const end = fn.endLine ?? Math.min(start + 50, lines.length - 1);
        return lines.slice(start, end + 1).join('\n');
    }

    private async callAnthropic(prompt: string): Promise<string> {
        // Use VS Code's built-in fetch (available in VS Code 1.85+)
        const https = await import('https');

        return new Promise((resolve, reject) => {
            const body = JSON.stringify({
                model: 'claude-sonnet-4-20250514',
                max_tokens: 4096,
                messages: [{ role: 'user', content: prompt }]
            });

            const options = {
                hostname: 'api.anthropic.com',
                path: '/v1/messages',
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-api-key': this.apiKey!,
                    'anthropic-version': '2023-06-01',
                    'Content-Length': Buffer.byteLength(body)
                }
            };

            const req = https.request(options, (res) => {
                let data = '';
                res.on('data', (chunk: Buffer) => data += chunk.toString());
                res.on('end', () => {
                    if (res.statusCode !== 200) {
                        reject(new Error(`API error ${res.statusCode}: ${data}`));
                        return;
                    }
                    try {
                        const parsed = JSON.parse(data);
                        const text = parsed.content
                            ?.filter((b: any) => b.type === 'text')
                            .map((b: any) => b.text)
                            .join('\n') ?? '';

                        // Strip any markdown code fences the model might include
                        const cleaned = text
                            .replace(/^```[\w]*\n?/gm, '')
                            .replace(/```$/gm, '')
                            .trim();

                        resolve(cleaned);
                    } catch (e: any) {
                        reject(new Error(`Parse error: ${e.message}`));
                    }
                });
            });

            req.on('error', (e: Error) => reject(e));
            req.write(body);
            req.end();
        });
    }
}
