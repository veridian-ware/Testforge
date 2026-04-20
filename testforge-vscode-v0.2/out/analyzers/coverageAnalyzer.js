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
exports.CoverageAnalyzer = void 0;
const vscode = __importStar(require("vscode"));
const path = __importStar(require("path"));
class CoverageAnalyzer {
    testFilePatterns = {
        javascript: [
            /\.test\.[jt]sx?$/,
            /\.spec\.[jt]sx?$/,
            /__tests__\//,
        ],
        python: [
            /test_.*\.py$/,
            /.*_test\.py$/,
            /tests\//,
        ]
    };
    isTestFile(filePath) {
        const allPatterns = [
            ...this.testFilePatterns.javascript,
            ...this.testFilePatterns.python
        ];
        return allPatterns.some(p => p.test(filePath));
    }
    async analyzeFile(doc) {
        const text = doc.getText();
        const filePath = doc.uri.fsPath;
        const lang = this.detectLanguage(doc);
        // 1. Extract functions/methods
        const functions = lang === 'python'
            ? this.extractPythonFunctions(text)
            : this.extractJsFunctions(text);
        // 2. Find corresponding test files
        const testFiles = await this.findTestFiles(filePath, lang);
        // 3. Parse test files to find which functions are tested
        const testedFunctions = await this.findTestedFunctions(testFiles, functions);
        // 4. Mark coverage
        for (const fn of functions) {
            fn.hasCoverage = testedFunctions.has(fn.name) || testedFunctions.has(this.camelToSnake(fn.name));
        }
        // 5. Calculate complexity & priority
        for (const fn of functions) {
            fn.complexity = this.calculateComplexity(text, fn);
            fn.priority = this.calculatePriority(fn);
        }
        // 6. Generate suggestions
        const suggestions = this.generateSuggestions(functions, lang);
        // 7. Identify risk areas
        const risks = this.identifyRisks(functions, text);
        // 8. Calculate score
        const testedCount = functions.filter(f => f.hasCoverage).length;
        const coverageScore = functions.length > 0
            ? Math.round((testedCount / functions.length) * 100)
            : 100;
        return {
            filePath,
            fileName: path.basename(filePath),
            language: lang,
            coverageScore,
            functions,
            suggestions,
            risks,
            testFiles: testFiles.map(t => path.basename(t)),
            stats: {
                totalFunctions: functions.length,
                testedFunctions: testedCount,
                avgComplexity: functions.length > 0
                    ? Math.round(functions.reduce((s, f) => s + f.complexity, 0) / functions.length)
                    : 0,
                exportedUntested: functions.filter(f => f.isExported && !f.hasCoverage).length,
                criticalUntested: functions.filter(f => f.priority === 'critical' && !f.hasCoverage).length
            }
        };
    }
    detectLanguage(doc) {
        const langId = doc.languageId;
        if (['javascript', 'javascriptreact', 'typescript', 'typescriptreact'].includes(langId)) {
            return 'javascript';
        }
        return 'python';
    }
    // ── JS/TS Function Extraction ───────────────────────────────
    extractJsFunctions(text) {
        const functions = [];
        const lines = text.split('\n');
        const patterns = [
            // export function name(...)
            { regex: /^(?:export\s+)?(?:async\s+)?function\s+(\w+)\s*\(([^)]*)\)/m, type: 'function' },
            // export const name = (...) =>
            { regex: /^(?:export\s+)?(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s+)?\(([^)]*)\)\s*=>/m, type: 'arrow' },
            // export const name = function(...)
            { regex: /^(?:export\s+)?(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s+)?function\s*\(([^)]*)\)/m, type: 'function' },
            // class methods: name(...) { or async name(...) {
            { regex: /^\s+(?:async\s+)?(\w+)\s*\(([^)]*)\)\s*\{/m, type: 'method' },
            // class Name
            { regex: /^(?:export\s+)?class\s+(\w+)/m, type: 'class' },
        ];
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            // Skip comments and empty lines
            if (/^\s*(\/\/|\/\*|\*|$)/.test(line))
                continue;
            for (const { regex, type } of patterns) {
                const match = line.match(regex);
                if (match) {
                    const name = match[1];
                    // Skip constructor, common lifecycle methods
                    if (['constructor', 'render', 'componentDidMount', 'componentWillUnmount'].includes(name))
                        continue;
                    const params = match[2] ? match[2].split(',').map(p => p.trim()).filter(Boolean) : [];
                    const isExported = /^export\s/.test(line);
                    const isAsync = /async\s/.test(line);
                    const endLine = this.findBlockEnd(lines, i);
                    functions.push({
                        name,
                        line: i,
                        endLine,
                        params,
                        complexity: 0,
                        hasCoverage: false,
                        priority: 'medium',
                        type,
                        isAsync,
                        isExported
                    });
                    break;
                }
            }
        }
        return functions;
    }
    // ── Python Function Extraction ──────────────────────────────
    extractPythonFunctions(text) {
        const functions = [];
        const lines = text.split('\n');
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            // Match def function_name(params):
            const funcMatch = line.match(/^(\s*)(?:async\s+)?def\s+(\w+)\s*\(([^)]*)\)/);
            if (funcMatch) {
                const indent = funcMatch[1].length;
                const name = funcMatch[2];
                // Skip dunder methods and private helpers
                if (name.startsWith('__') && name.endsWith('__') && name !== '__init__')
                    continue;
                const params = funcMatch[3]
                    .split(',')
                    .map(p => p.trim().split(':')[0].split('=')[0].trim())
                    .filter(p => p && p !== 'self' && p !== 'cls');
                const isAsync = /async\s+def/.test(line);
                const isExported = !name.startsWith('_');
                const endLine = this.findPythonBlockEnd(lines, i, indent);
                const type = indent > 0 ? 'method' : 'function';
                functions.push({
                    name,
                    line: i,
                    endLine,
                    params,
                    complexity: 0,
                    hasCoverage: false,
                    priority: 'medium',
                    type,
                    isAsync,
                    isExported
                });
            }
            // Match class ClassName:
            const classMatch = line.match(/^class\s+(\w+)/);
            if (classMatch) {
                functions.push({
                    name: classMatch[1],
                    line: i,
                    params: [],
                    complexity: 0,
                    hasCoverage: false,
                    priority: 'medium',
                    type: 'class',
                    isAsync: false,
                    isExported: !classMatch[1].startsWith('_')
                });
            }
        }
        return functions;
    }
    // ── Test File Discovery ─────────────────────────────────────
    async findTestFiles(sourcePath, lang) {
        const dir = path.dirname(sourcePath);
        const baseName = path.basename(sourcePath, path.extname(sourcePath));
        let patterns;
        if (lang === 'python') {
            patterns = [
                `**/test_${baseName}.py`,
                `**/${baseName}_test.py`,
                `**/tests/**/test_${baseName}.py`,
            ];
        }
        else {
            const ext = path.extname(sourcePath);
            patterns = [
                `**/${baseName}.test${ext}`,
                `**/${baseName}.spec${ext}`,
                `**/__tests__/${baseName}${ext}`,
                `**/${baseName}.test.ts`,
                `**/${baseName}.spec.ts`,
            ];
        }
        const results = [];
        for (const pattern of patterns) {
            const files = await vscode.workspace.findFiles(pattern, '**/node_modules/**', 5);
            results.push(...files.map(f => f.fsPath));
        }
        return [...new Set(results)];
    }
    async findTestedFunctions(testFiles, functions) {
        const tested = new Set();
        const functionNames = new Set(functions.map(f => f.name));
        for (const testFile of testFiles) {
            try {
                const doc = await vscode.workspace.openTextDocument(testFile);
                const testContent = doc.getText();
                for (const name of functionNames) {
                    // Check various patterns of usage in test
                    const patterns = [
                        new RegExp(`\\b${name}\\s*\\(`), // direct call
                        new RegExp(`describe\\s*\\(.*${name}`), // in describe
                        new RegExp(`it\\s*\\(.*${name}`), // in it block
                        new RegExp(`test\\s*\\(.*${name}`), // in test block
                        new RegExp(`expect\\s*\\(.*${name}`), // in expect
                        new RegExp(`def\\s+test_${this.camelToSnake(name)}`), // python test
                        new RegExp(`assert.*${name}`), // python assert
                        new RegExp(`@pytest\\..*${name}`), // pytest marker
                    ];
                    if (patterns.some(p => p.test(testContent))) {
                        tested.add(name);
                    }
                }
            }
            catch {
                // Test file couldn't be read
            }
        }
        return tested;
    }
    // ── Complexity Calculation ───────────────────────────────────
    calculateComplexity(fullText, fn) {
        const lines = fullText.split('\n');
        const start = fn.line;
        const end = fn.endLine ?? Math.min(start + 50, lines.length);
        const block = lines.slice(start, end + 1).join('\n');
        let complexity = 1; // base
        // Control flow
        const controlPatterns = [
            /\bif\b/g, /\belse\s+if\b/g, /\belif\b/g, /\belse\b/g,
            /\bfor\b/g, /\bwhile\b/g,
            /\bswitch\b/g, /\bcase\b/g,
            /\bcatch\b/g, /\bexcept\b/g,
            /\?\?/g, /\?\./g,
            /&&/g, /\|\|/g,
            /\btry\b/g,
            /\?[^?]/g, // ternary
        ];
        for (const pattern of controlPatterns) {
            const matches = block.match(pattern);
            if (matches)
                complexity += matches.length;
        }
        return Math.min(complexity, 25);
    }
    calculatePriority(fn) {
        if (!fn.hasCoverage) {
            if (fn.isExported && fn.complexity >= 5)
                return 'critical';
            if (fn.isExported || fn.complexity >= 4)
                return 'high';
            if (fn.complexity >= 2)
                return 'medium';
            return 'low';
        }
        return 'low';
    }
    // ── Suggestion Generation ───────────────────────────────────
    generateSuggestions(functions, lang) {
        const suggestions = [];
        const untested = functions
            .filter(f => !f.hasCoverage && f.type !== 'class')
            .sort((a, b) => {
            const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
            return priorityOrder[a.priority] - priorityOrder[b.priority];
        });
        for (const fn of untested) {
            // Missing test suggestion
            suggestions.push({
                functionName: fn.name,
                line: fn.line,
                type: 'missing',
                description: `No tests found for ${fn.isExported ? 'exported ' : ''}${fn.isAsync ? 'async ' : ''}function "${fn.name}"`,
                priority: fn.priority,
                suggestedTest: lang === 'python'
                    ? this.generatePythonTest(fn)
                    : this.generateJsTest(fn),
                effort: fn.complexity <= 2 ? 'trivial' : fn.complexity <= 5 ? 'small' : 'medium'
            });
            // Edge case suggestions for complex functions
            if (fn.complexity >= 4) {
                suggestions.push({
                    functionName: fn.name,
                    line: fn.line,
                    type: 'edge-case',
                    description: `"${fn.name}" has complexity ${fn.complexity} — consider edge case tests`,
                    priority: 'medium',
                    suggestedTest: lang === 'python'
                        ? this.generatePythonEdgeCaseTest(fn)
                        : this.generateJsEdgeCaseTest(fn),
                    effort: 'small'
                });
            }
            // Error handling suggestion for async functions
            if (fn.isAsync) {
                suggestions.push({
                    functionName: fn.name,
                    line: fn.line,
                    type: 'error-handling',
                    description: `Async function "${fn.name}" should have error/rejection tests`,
                    priority: 'high',
                    suggestedTest: lang === 'python'
                        ? this.generatePythonAsyncErrorTest(fn)
                        : this.generateJsAsyncErrorTest(fn),
                    effort: 'small'
                });
            }
        }
        return suggestions;
    }
    // ── Risk Identification ─────────────────────────────────────
    identifyRisks(functions, text) {
        const risks = [];
        for (const fn of functions) {
            if (!fn.hasCoverage && fn.isExported) {
                risks.push({
                    line: fn.line,
                    endLine: fn.endLine,
                    message: `Exported function "${fn.name}" has no tests — this is a public API surface`,
                    severity: fn.complexity >= 4 ? 'high' : 'medium',
                    ruleId: 'TF001',
                    category: 'untested'
                });
            }
            if (fn.complexity >= 8) {
                risks.push({
                    line: fn.line,
                    endLine: fn.endLine,
                    message: `"${fn.name}" has cyclomatic complexity ${fn.complexity} — high risk of bugs`,
                    severity: 'high',
                    ruleId: 'TF002',
                    category: 'complex'
                });
            }
        }
        // Detect side effects (file I/O, network, DB)
        const lines = text.split('\n');
        const sideEffectPatterns = [
            { pattern: /\bfs\.\w+|readFile|writeFile|appendFile/i, msg: 'File I/O detected — test with mocks' },
            { pattern: /\bfetch\s*\(|axios\.|http\.|request\(|urllib|requests\./i, msg: 'Network call detected — test with mocks' },
            { pattern: /\b(?:query|execute|connect)\s*\(|\.save\(|\.create\(|\.delete\(/i, msg: 'Database operation detected — test with mocks' },
            { pattern: /process\.exit|sys\.exit|os\.exit/i, msg: 'Process exit call — ensure test isolation' },
        ];
        for (let i = 0; i < lines.length; i++) {
            for (const { pattern, msg } of sideEffectPatterns) {
                if (pattern.test(lines[i])) {
                    risks.push({
                        line: i,
                        message: msg,
                        severity: 'medium',
                        ruleId: 'TF003',
                        category: 'side-effect'
                    });
                }
            }
        }
        return risks;
    }
    // ── Test Code Generators ────────────────────────────────────
    generateJsTest(fn) {
        const args = fn.params.map(p => `/* ${p} */`).join(', ');
        return [
            `describe('${fn.name}', () => {`,
            `  it('should handle basic input correctly', () => {`,
            `    const result = ${fn.name}(${args});`,
            `    expect(result).toBeDefined();`,
            `  });`,
            ``,
            `  it('should handle empty/null input', () => {`,
            `    expect(() => ${fn.name}()).not.toThrow();`,
            `  });`,
            `});`,
        ].join('\n');
    }
    generateJsEdgeCaseTest(fn) {
        return [
            `describe('${fn.name} - edge cases', () => {`,
            `  it('should handle boundary values', () => {`,
            `    // TODO: Test with min/max values`,
            `  });`,
            ``,
            `  it('should handle unexpected types', () => {`,
            `    // TODO: Test with wrong types`,
            `  });`,
            `});`,
        ].join('\n');
    }
    generateJsAsyncErrorTest(fn) {
        return [
            `describe('${fn.name} - error handling', () => {`,
            `  it('should reject on failure', async () => {`,
            `    await expect(${fn.name}(/* invalid args */))`,
            `      .rejects.toThrow();`,
            `  });`,
            ``,
            `  it('should handle timeout', async () => {`,
            `    // TODO: Test timeout behavior`,
            `  });`,
            `});`,
        ].join('\n');
    }
    generatePythonTest(fn) {
        const args = fn.params.map(p => `# ${p}`).join(', ');
        const snakeName = this.camelToSnake(fn.name);
        return [
            `def test_${snakeName}_basic():`,
            `    """Test ${fn.name} with valid input."""`,
            `    result = ${fn.name}(${args})`,
            `    assert result is not None`,
            ``,
            `def test_${snakeName}_empty_input():`,
            `    """Test ${fn.name} with empty/None input."""`,
            `    # TODO: adjust expected behavior`,
            `    result = ${fn.name}()`,
            `    assert result is not None`,
        ].join('\n');
    }
    generatePythonEdgeCaseTest(fn) {
        const snakeName = this.camelToSnake(fn.name);
        return [
            `def test_${snakeName}_boundary_values():`,
            `    """Test ${fn.name} with boundary values."""`,
            `    # TODO: Test with min/max values`,
            `    pass`,
            ``,
            `def test_${snakeName}_invalid_types():`,
            `    """Test ${fn.name} with wrong types."""`,
            `    with pytest.raises(TypeError):`,
            `        ${fn.name}(None)`,
        ].join('\n');
    }
    generatePythonAsyncErrorTest(fn) {
        const snakeName = this.camelToSnake(fn.name);
        return [
            `@pytest.mark.asyncio`,
            `async def test_${snakeName}_error_handling():`,
            `    """Test ${fn.name} error handling."""`,
            `    with pytest.raises(Exception):`,
            `        await ${fn.name}(# invalid args)`,
        ].join('\n');
    }
    // ── Helpers ─────────────────────────────────────────────────
    findBlockEnd(lines, start) {
        let braceCount = 0;
        let found = false;
        for (let i = start; i < lines.length; i++) {
            for (const ch of lines[i]) {
                if (ch === '{') {
                    braceCount++;
                    found = true;
                }
                if (ch === '}')
                    braceCount--;
                if (found && braceCount === 0)
                    return i;
            }
        }
        return Math.min(start + 30, lines.length - 1);
    }
    findPythonBlockEnd(lines, start, baseIndent) {
        for (let i = start + 1; i < lines.length; i++) {
            const line = lines[i];
            if (line.trim() === '')
                continue;
            const indent = line.match(/^\s*/)?.[0].length ?? 0;
            if (indent <= baseIndent && line.trim() !== '')
                return i - 1;
        }
        return lines.length - 1;
    }
    camelToSnake(name) {
        return name.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`).replace(/^_/, '');
    }
}
exports.CoverageAnalyzer = CoverageAnalyzer;
//# sourceMappingURL=coverageAnalyzer.js.map