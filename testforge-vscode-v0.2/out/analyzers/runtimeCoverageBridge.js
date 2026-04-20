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
exports.RuntimeCoverageBridge = void 0;
const vscode = __importStar(require("vscode"));
const path = __importStar(require("path"));
const fs = __importStar(require("fs"));
/**
 * Runtime Coverage Bridge — Integrates with Jest (coverage/coverage-final.json)
 * and pytest-cov (.coverage / coverage.json) to enrich TestForge analysis
 * with real execution data.
 */
class RuntimeCoverageBridge {
    /**
     * Attempt to find and parse runtime coverage data for a file,
     * then merge it with TestForge's static analysis.
     */
    async enrichWithRuntimeCoverage(result) {
        const workspaceFolder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
        if (!workspaceFolder)
            return result;
        let runtimeData = null;
        if (result.language === 'javascript') {
            runtimeData = await this.parseJestCoverage(workspaceFolder, result.filePath);
        }
        else if (result.language === 'python') {
            runtimeData = await this.parsePytestCoverage(workspaceFolder, result.filePath);
        }
        if (!runtimeData)
            return result;
        // Merge runtime data into static analysis
        return this.mergeResults(result, runtimeData);
    }
    /**
     * Run Jest with coverage for the workspace
     */
    async runJestCoverage() {
        const workspaceFolder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
        if (!workspaceFolder)
            return false;
        return new Promise((resolve) => {
            const terminal = vscode.window.createTerminal({
                name: 'TestForge — Jest Coverage',
                cwd: workspaceFolder
            });
            // Detect package manager
            const hasYarnLock = fs.existsSync(path.join(workspaceFolder, 'yarn.lock'));
            const hasPnpmLock = fs.existsSync(path.join(workspaceFolder, 'pnpm-lock.yaml'));
            let cmd;
            if (hasPnpmLock) {
                cmd = 'pnpm jest --coverage --coverageReporters=json --silent';
            }
            else if (hasYarnLock) {
                cmd = 'yarn jest --coverage --coverageReporters=json --silent';
            }
            else {
                cmd = 'npx jest --coverage --coverageReporters=json --silent';
            }
            terminal.sendText(`${cmd} && echo "TESTFORGE_COVERAGE_DONE"`);
            terminal.show(true);
            // Watch for coverage file creation
            const coveragePath = path.join(workspaceFolder, 'coverage', 'coverage-final.json');
            const watcher = fs.watch(path.dirname(coveragePath), (_, filename) => {
                if (filename === 'coverage-final.json') {
                    watcher.close();
                    setTimeout(() => resolve(true), 500); // Wait for write to complete
                }
            });
            // Timeout after 120 seconds
            setTimeout(() => {
                watcher.close();
                resolve(fs.existsSync(coveragePath));
            }, 120000);
        });
    }
    /**
     * Run pytest with coverage for the workspace
     */
    async runPytestCoverage() {
        const workspaceFolder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
        if (!workspaceFolder)
            return false;
        return new Promise((resolve) => {
            const terminal = vscode.window.createTerminal({
                name: 'TestForge — pytest Coverage',
                cwd: workspaceFolder
            });
            terminal.sendText('python -m pytest --cov --cov-report=json --quiet && echo "TESTFORGE_COVERAGE_DONE"');
            terminal.show(true);
            const coveragePath = path.join(workspaceFolder, 'coverage.json');
            const watcher = fs.watch(workspaceFolder, (_, filename) => {
                if (filename === 'coverage.json') {
                    watcher.close();
                    setTimeout(() => resolve(true), 500);
                }
            });
            setTimeout(() => {
                watcher.close();
                resolve(fs.existsSync(coveragePath));
            }, 120000);
        });
    }
    // ── Jest Coverage Parser ────────────────────────────────────
    async parseJestCoverage(workspaceRoot, filePath) {
        const coveragePaths = [
            path.join(workspaceRoot, 'coverage', 'coverage-final.json'),
            path.join(workspaceRoot, '.coverage', 'coverage-final.json'),
        ];
        for (const coveragePath of coveragePaths) {
            if (!fs.existsSync(coveragePath))
                continue;
            try {
                const raw = fs.readFileSync(coveragePath, 'utf-8');
                const data = JSON.parse(raw);
                // Jest coverage keys are absolute paths
                const absPath = path.resolve(filePath);
                const fileData = data[absPath] || data[filePath];
                if (!fileData)
                    continue;
                const coveredLines = new Set();
                const uncoveredLines = new Set();
                // Parse statement coverage
                if (fileData.s) {
                    const stmtMap = fileData.statementMap || {};
                    for (const [id, count] of Object.entries(fileData.s)) {
                        const stmt = stmtMap[id];
                        if (!stmt)
                            continue;
                        const line = stmt.start.line - 1; // 0-indexed
                        if (count > 0) {
                            coveredLines.add(line);
                        }
                        else {
                            uncoveredLines.add(line);
                        }
                    }
                }
                // Parse function coverage
                const coveredFunctions = new Set();
                const uncoveredFunctions = new Set();
                if (fileData.f && fileData.fnMap) {
                    for (const [id, count] of Object.entries(fileData.f)) {
                        const fnInfo = fileData.fnMap[id];
                        if (!fnInfo)
                            continue;
                        if (count > 0) {
                            coveredFunctions.add(fnInfo.name || `anonymous_${id}`);
                        }
                        else {
                            uncoveredFunctions.add(fnInfo.name || `anonymous_${id}`);
                        }
                    }
                }
                // Parse branch coverage
                const coveredBranches = new Map();
                if (fileData.b && fileData.branchMap) {
                    for (const [id, counts] of Object.entries(fileData.b)) {
                        const branch = fileData.branchMap[id];
                        if (!branch)
                            continue;
                        const line = branch.loc.start.line - 1;
                        coveredBranches.set(line, counts.map(c => c > 0));
                    }
                }
                // Calculate totals
                const totalStatements = Object.keys(fileData.s || {}).length;
                const coveredStatements = Object.values(fileData.s || {}).filter((c) => c > 0).length;
                return {
                    lineCoverage: coveredLines,
                    uncoveredLines,
                    coveredFunctions,
                    uncoveredFunctions,
                    branchCoverage: coveredBranches,
                    statementCoverage: totalStatements > 0 ? Math.round((coveredStatements / totalStatements) * 100) : 0,
                    source: 'jest'
                };
            }
            catch (e) {
                console.error('TestForge: Error parsing Jest coverage:', e);
            }
        }
        return null;
    }
    // ── Pytest Coverage Parser ──────────────────────────────────
    async parsePytestCoverage(workspaceRoot, filePath) {
        const coveragePath = path.join(workspaceRoot, 'coverage.json');
        if (!fs.existsSync(coveragePath))
            return null;
        try {
            const raw = fs.readFileSync(coveragePath, 'utf-8');
            const data = JSON.parse(raw);
            // pytest-cov JSON uses relative paths
            const relPath = path.relative(workspaceRoot, filePath);
            const fileData = data.files?.[relPath] || data.files?.[filePath];
            if (!fileData)
                return null;
            const coveredLines = new Set();
            const uncoveredLines = new Set();
            // executed_lines and missing_lines are arrays of line numbers
            if (fileData.executed_lines) {
                for (const line of fileData.executed_lines) {
                    coveredLines.add(line - 1); // 0-indexed
                }
            }
            if (fileData.missing_lines) {
                for (const line of fileData.missing_lines) {
                    uncoveredLines.add(line - 1);
                }
            }
            const summary = fileData.summary || {};
            const stmtCoverage = summary.percent_covered ? Math.round(summary.percent_covered) : 0;
            return {
                lineCoverage: coveredLines,
                uncoveredLines,
                coveredFunctions: new Set(),
                uncoveredFunctions: new Set(),
                branchCoverage: new Map(),
                statementCoverage: stmtCoverage,
                source: 'pytest'
            };
        }
        catch (e) {
            console.error('TestForge: Error parsing pytest coverage:', e);
        }
        return null;
    }
    // ── Merge Static + Runtime ───────────────────────────────────
    mergeResults(result, runtime) {
        const merged = { ...result };
        // Enrich function coverage with runtime data
        for (const fn of merged.functions) {
            // If runtime says it's covered, override static analysis
            if (runtime.coveredFunctions.has(fn.name)) {
                fn.hasCoverage = true;
            }
            // If runtime says it's NOT covered and static said it was, trust runtime
            if (runtime.uncoveredFunctions.has(fn.name)) {
                fn.hasCoverage = false;
            }
            // Check line-level coverage for the function body
            if (!fn.hasCoverage && fn.line !== undefined) {
                const end = fn.endLine ?? fn.line;
                let coveredLineCount = 0;
                let totalLines = 0;
                for (let l = fn.line; l <= end; l++) {
                    if (runtime.lineCoverage.has(l) || runtime.uncoveredLines.has(l)) {
                        totalLines++;
                        if (runtime.lineCoverage.has(l))
                            coveredLineCount++;
                    }
                }
                if (totalLines > 0 && (coveredLineCount / totalLines) > 0.5) {
                    fn.hasCoverage = true;
                }
            }
        }
        // Recalculate coverage score using runtime data if available
        if (runtime.statementCoverage > 0) {
            // Blend: 60% runtime statement coverage + 40% function-level coverage
            const functionCoverage = merged.functions.length > 0
                ? Math.round((merged.functions.filter(f => f.hasCoverage).length / merged.functions.length) * 100)
                : 100;
            merged.coverageScore = Math.round(runtime.statementCoverage * 0.6 + functionCoverage * 0.4);
        }
        else {
            const testedCount = merged.functions.filter(f => f.hasCoverage).length;
            merged.coverageScore = merged.functions.length > 0
                ? Math.round((testedCount / merged.functions.length) * 100)
                : 100;
        }
        // Update stats
        merged.stats.testedFunctions = merged.functions.filter(f => f.hasCoverage).length;
        merged.stats.exportedUntested = merged.functions.filter(f => f.isExported && !f.hasCoverage).length;
        merged.stats.criticalUntested = merged.functions.filter(f => f.priority === 'critical' && !f.hasCoverage).length;
        // Add runtime source indicator
        merged.runtimeSource = runtime.source;
        return merged;
    }
}
exports.RuntimeCoverageBridge = RuntimeCoverageBridge;
//# sourceMappingURL=runtimeCoverageBridge.js.map