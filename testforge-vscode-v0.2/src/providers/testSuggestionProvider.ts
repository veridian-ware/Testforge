import { AnalysisResult, TestSuggestion } from '../analyzers/types';

export class TestSuggestionProvider {

    static generateTestFile(result: AnalysisResult): string {
        if (result.language === 'python') {
            return this.generatePythonTestFile(result);
        }
        return this.generateJsTestFile(result);
    }

    private static generateJsTestFile(result: AnalysisResult): string {
        const moduleName = result.fileName.replace(/\.[jt]sx?$/, '');
        const exportedFunctions = result.functions.filter(f => f.isExported && !f.hasCoverage);
        const importNames = exportedFunctions.map(f => f.name).join(', ');

        const lines: string[] = [
            `// TestForge — Auto-generated test suggestions for ${result.fileName}`,
            `// Review each test and adjust assertions to match your expected behavior.`,
            ``,
            `import { ${importNames} } from './${moduleName}';`,
            ``,
        ];

        // Group suggestions by function
        const grouped = new Map<string, TestSuggestion[]>();
        for (const s of result.suggestions) {
            const existing = grouped.get(s.functionName) ?? [];
            existing.push(s);
            grouped.set(s.functionName, existing);
        }

        for (const [fnName, suggestions] of grouped) {
            lines.push(`describe('${fnName}', () => {`);

            for (const s of suggestions) {
                lines.push('');
                lines.push(`  // [${s.priority.toUpperCase()}] ${s.description}`);
                // Indent the suggested test
                const testLines = s.suggestedTest.split('\n');
                for (const tl of testLines) {
                    // If the suggestion already has describe, flatten it
                    if (tl.startsWith('describe(') || tl.startsWith('});')) continue;
                    lines.push(`  ${tl}`);
                }
            }

            lines.push(`});`);
            lines.push('');
        }

        // Add coverage summary as comment
        lines.push(`/*`);
        lines.push(` * TestForge Summary:`);
        lines.push(` *   Coverage: ${result.coverageScore}%`);
        lines.push(` *   Functions: ${result.stats.totalFunctions} total, ${result.stats.testedFunctions} tested`);
        lines.push(` *   Suggestions: ${result.suggestions.length}`);
        lines.push(` *   Risks: ${result.risks.length}`);
        lines.push(` */`);

        return lines.join('\n');
    }

    private static generatePythonTestFile(result: AnalysisResult): string {
        const moduleName = result.fileName.replace(/\.py$/, '');
        const exportedFunctions = result.functions.filter(f => f.isExported && !f.hasCoverage && f.type !== 'class');
        const importNames = exportedFunctions.map(f => f.name).join(', ');

        const hasAsync = result.functions.some(f => f.isAsync && !f.hasCoverage);

        const lines: string[] = [
            `# TestForge — Auto-generated test suggestions for ${result.fileName}`,
            `# Review each test and adjust assertions to match your expected behavior.`,
            ``,
            `import pytest`,
        ];

        if (hasAsync) {
            lines.push(`import pytest_asyncio`);
        }

        lines.push(`from ${moduleName} import ${importNames}`);
        lines.push('');
        lines.push('');

        // Group suggestions by function
        const grouped = new Map<string, TestSuggestion[]>();
        for (const s of result.suggestions) {
            const existing = grouped.get(s.functionName) ?? [];
            existing.push(s);
            grouped.set(s.functionName, existing);
        }

        for (const [fnName, suggestions] of grouped) {
            lines.push(`# --- Tests for ${fnName} ---`);
            lines.push('');

            for (const s of suggestions) {
                lines.push(`# [${s.priority.toUpperCase()}] ${s.description}`);
                lines.push(s.suggestedTest);
                lines.push('');
            }

            lines.push('');
        }

        // Summary
        lines.push(`# TestForge Summary:`);
        lines.push(`#   Coverage: ${result.coverageScore}%`);
        lines.push(`#   Functions: ${result.stats.totalFunctions} total, ${result.stats.testedFunctions} tested`);
        lines.push(`#   Suggestions: ${result.suggestions.length}`);
        lines.push(`#   Risks: ${result.risks.length}`);

        return lines.join('\n');
    }
}
