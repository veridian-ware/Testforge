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
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = __importStar(require("vscode"));
const coverageAnalyzer_1 = require("./analyzers/coverageAnalyzer");
const llmTestGenerator_1 = require("./analyzers/llmTestGenerator");
const runtimeCoverageBridge_1 = require("./analyzers/runtimeCoverageBridge");
const testSuggestionProvider_1 = require("./providers/testSuggestionProvider");
const githubActionGenerator_1 = require("./providers/githubActionGenerator");
const reportExporter_1 = require("./providers/reportExporter");
const coverageOverview_1 = require("./views/coverageOverview");
const suggestionsView_1 = require("./views/suggestionsView");
const riskAreasView_1 = require("./views/riskAreasView");
const dashboardPanel_1 = require("./views/dashboardPanel");
let analyzer;
let llmGenerator;
let runtimeBridge;
let reportExporter;
let diagnosticCollection;
let statusBarItem;
// Shared state
let lastAnalysis = new Map();
function activate(context) {
    console.log('TestForge is now active');
    analyzer = new coverageAnalyzer_1.CoverageAnalyzer();
    llmGenerator = new llmTestGenerator_1.LLMTestGenerator();
    runtimeBridge = new runtimeCoverageBridge_1.RuntimeCoverageBridge();
    reportExporter = new reportExporter_1.ReportExporter();
    diagnosticCollection = vscode.languages.createDiagnosticCollection('testforge');
    // Status bar
    statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    statusBarItem.command = 'testforge.showDashboard';
    statusBarItem.text = '$(beaker) TestForge';
    statusBarItem.tooltip = 'Click to open TestForge Dashboard';
    statusBarItem.show();
    // Tree view providers
    const coverageProvider = new coverageOverview_1.CoverageOverviewProvider(lastAnalysis);
    const suggestionsProvider = new suggestionsView_1.SuggestionsViewProvider(lastAnalysis);
    const risksProvider = new riskAreasView_1.RiskAreasViewProvider(lastAnalysis);
    vscode.window.registerTreeDataProvider('testforge.coverageOverview', coverageProvider);
    vscode.window.registerTreeDataProvider('testforge.suggestions', suggestionsProvider);
    vscode.window.registerTreeDataProvider('testforge.risks', risksProvider);
    // Decorations for inline coverage hints
    const coveredDecoration = vscode.window.createTextEditorDecorationType({
        gutterIconPath: context.asAbsolutePath('media/covered.svg'),
        gutterIconSize: '80%',
        overviewRulerColor: '#4ade80',
        overviewRulerLane: vscode.OverviewRulerLane.Left
    });
    const uncoveredDecoration = vscode.window.createTextEditorDecorationType({
        gutterIconPath: context.asAbsolutePath('media/uncovered.svg'),
        gutterIconSize: '80%',
        backgroundColor: 'rgba(239, 68, 68, 0.08)',
        overviewRulerColor: '#ef4444',
        overviewRulerLane: vscode.OverviewRulerLane.Left
    });
    const refreshAllViews = () => {
        coverageProvider.refresh();
        suggestionsProvider.refresh();
        risksProvider.refresh();
    };
    // ─── COMMAND: Analyze Current File ──────────────────────────
    const analyzeFileCmd = vscode.commands.registerCommand('testforge.analyzeFile', async () => {
        const editor = vscode.window.activeTextEditor;
        if (!editor) {
            vscode.window.showWarningMessage('No active file to analyze.');
            return;
        }
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: 'TestForge: Analyzing coverage...',
            cancellable: false
        }, async (progress) => {
            progress.report({ increment: 0, message: 'Parsing source code...' });
            let result = await analyzer.analyzeFile(editor.document);
            progress.report({ increment: 40, message: 'Checking runtime coverage...' });
            // Enrich with runtime coverage if available
            result = await runtimeBridge.enrichWithRuntimeCoverage(result);
            lastAnalysis.set(editor.document.uri.toString(), result);
            progress.report({ increment: 70, message: 'Identifying gaps...' });
            applyDiagnostics(editor.document, result);
            applyDecorations(editor, result, coveredDecoration, uncoveredDecoration);
            updateStatusBar(result);
            refreshAllViews();
            progress.report({ increment: 100, message: 'Done!' });
            const coverage = result.coverageScore;
            const icon = coverage >= 80 ? '✅' : coverage >= 50 ? '⚠️' : '❌';
            const runtimeTag = result.runtimeSource ? ` [${result.runtimeSource}]` : ' [static]';
            vscode.window.showInformationMessage(`${icon} TestForge${runtimeTag}: ${coverage}% coverage | ${result.suggestions.length} suggestions | ${result.risks.length} risks`);
        });
    });
    // ─── COMMAND: Analyze Workspace ─────────────────────────────
    const analyzeWorkspaceCmd = vscode.commands.registerCommand('testforge.analyzeWorkspace', async () => {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders) {
            vscode.window.showWarningMessage('No workspace open.');
            return;
        }
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: 'TestForge: Analyzing workspace...',
            cancellable: true
        }, async (progress, token) => {
            const files = await vscode.workspace.findFiles('**/*.{js,ts,jsx,tsx,py}', '**/node_modules/**');
            const sourceFiles = files.filter(f => !analyzer.isTestFile(f.fsPath));
            let analyzed = 0;
            for (const file of sourceFiles) {
                if (token.isCancellationRequested)
                    break;
                const doc = await vscode.workspace.openTextDocument(file);
                let result = await analyzer.analyzeFile(doc);
                result = await runtimeBridge.enrichWithRuntimeCoverage(result);
                lastAnalysis.set(file.toString(), result);
                analyzed++;
                progress.report({
                    increment: (100 / sourceFiles.length),
                    message: `${analyzed}/${sourceFiles.length} files...`
                });
            }
            refreshAllViews();
            const totalCoverage = calculateTotalCoverage(lastAnalysis);
            vscode.window.showInformationMessage(`TestForge: Workspace analysis complete. ${analyzed} files, ${totalCoverage}% avg coverage.`);
        });
    });
    // ─── COMMAND: Generate Tests (static templates) ─────────────
    const generateTestsCmd = vscode.commands.registerCommand('testforge.generateTests', async () => {
        const editor = vscode.window.activeTextEditor;
        if (!editor) {
            vscode.window.showWarningMessage('No active file.');
            return;
        }
        const uri = editor.document.uri.toString();
        let result = lastAnalysis.get(uri);
        if (!result) {
            result = await analyzer.analyzeFile(editor.document);
            lastAnalysis.set(uri, result);
        }
        if (result.suggestions.length === 0) {
            vscode.window.showInformationMessage('TestForge: No test suggestions for this file. Coverage looks good! 🎉');
            return;
        }
        const testCode = testSuggestionProvider_1.TestSuggestionProvider.generateTestFile(result);
        const testDoc = await vscode.workspace.openTextDocument({
            content: testCode,
            language: result.language
        });
        await vscode.window.showTextDocument(testDoc, { viewColumn: vscode.ViewColumn.Beside });
        vscode.window.showInformationMessage(`TestForge: Generated ${result.suggestions.length} test suggestions. Review and save to your test directory.`);
    });
    // ─── COMMAND: Generate Tests with AI ────────────────────────
    const generateAITestsCmd = vscode.commands.registerCommand('testforge.generateAITests', async () => {
        const editor = vscode.window.activeTextEditor;
        if (!editor) {
            vscode.window.showWarningMessage('No active file.');
            return;
        }
        // Check API key
        if (!llmGenerator.isConfigured()) {
            const setup = await vscode.window.showInformationMessage('TestForge AI requires an Anthropic API key. Set it up now?', 'Yes', 'No');
            if (setup !== 'Yes')
                return;
            const configured = await llmGenerator.promptForApiKey();
            if (!configured)
                return;
        }
        const uri = editor.document.uri.toString();
        let result = lastAnalysis.get(uri);
        if (!result) {
            result = await analyzer.analyzeFile(editor.document);
            lastAnalysis.set(uri, result);
        }
        if (result.suggestions.length === 0) {
            vscode.window.showInformationMessage('TestForge: All functions are covered! 🎉');
            return;
        }
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: 'TestForge AI: Generating intelligent tests...',
            cancellable: false
        }, async (progress) => {
            progress.report({ message: 'Sending code to Claude...' });
            try {
                const sourceCode = editor.document.getText();
                const testCode = await llmGenerator.generateForFile(result, sourceCode);
                const testDoc = await vscode.workspace.openTextDocument({
                    content: testCode,
                    language: result.language
                });
                await vscode.window.showTextDocument(testDoc, { viewColumn: vscode.ViewColumn.Beside });
                vscode.window.showInformationMessage('TestForge AI: Tests generated! Review and save to your test directory.');
            }
            catch {
                // Error already shown by LLMTestGenerator
            }
        });
    });
    // ─── COMMAND: Run Coverage (Jest/pytest) ────────────────────
    const runCoverageCmd = vscode.commands.registerCommand('testforge.runCoverage', async () => {
        const workspaceFolder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
        if (!workspaceFolder) {
            vscode.window.showWarningMessage('No workspace open.');
            return;
        }
        const fs = await Promise.resolve().then(() => __importStar(require('fs')));
        const path = await Promise.resolve().then(() => __importStar(require('path')));
        const hasPackageJson = fs.existsSync(path.join(workspaceFolder, 'package.json'));
        const hasPyFiles = (await vscode.workspace.findFiles('**/*.py', '**/node_modules/**', 1)).length > 0;
        let choice;
        if (hasPackageJson && hasPyFiles) {
            choice = await vscode.window.showQuickPick(['Jest (JavaScript/TypeScript)', 'pytest (Python)'], {
                placeHolder: 'Which test runner?'
            });
        }
        else if (hasPackageJson) {
            choice = 'Jest (JavaScript/TypeScript)';
        }
        else if (hasPyFiles) {
            choice = 'pytest (Python)';
        }
        else {
            vscode.window.showWarningMessage('TestForge: No JS/TS or Python project detected.');
            return;
        }
        if (!choice)
            return;
        vscode.window.showInformationMessage(`TestForge: Running ${choice.split(' ')[0]} with coverage...`);
        let success;
        if (choice.startsWith('Jest')) {
            success = await runtimeBridge.runJestCoverage();
        }
        else {
            success = await runtimeBridge.runPytestCoverage();
        }
        if (success) {
            vscode.window.showInformationMessage('TestForge: Coverage generated! Run "Analyze File" to see enriched results.', 'Analyze Now').then(action => {
                if (action === 'Analyze Now') {
                    vscode.commands.executeCommand('testforge.analyzeFile');
                }
            });
        }
    });
    // ─── COMMAND: Generate GitHub Action ────────────────────────
    const generateGHActionCmd = vscode.commands.registerCommand('testforge.generateGitHubAction', async () => {
        const generator = new githubActionGenerator_1.GitHubActionGenerator();
        await generator.generate();
    });
    // ─── COMMAND: Export Report ─────────────────────────────────
    const exportReportCmd = vscode.commands.registerCommand('testforge.exportReport', async () => {
        await reportExporter.exportHTML(lastAnalysis);
    });
    // ─── COMMAND: Show Dashboard ────────────────────────────────
    const showDashboardCmd = vscode.commands.registerCommand('testforge.showDashboard', () => {
        dashboardPanel_1.DashboardPanel.createOrShow(context.extensionUri, lastAnalysis);
    });
    // ─── Auto-analyze on save ───────────────────────────────────
    const onSave = vscode.workspace.onDidSaveTextDocument(async (doc) => {
        const config = vscode.workspace.getConfiguration('testforge');
        if (!config.get('autoAnalyze'))
            return;
        const validLangs = ['javascript', 'typescript', 'python', 'javascriptreact', 'typescriptreact'];
        if (!validLangs.includes(doc.languageId))
            return;
        if (analyzer.isTestFile(doc.uri.fsPath))
            return;
        let result = await analyzer.analyzeFile(doc);
        result = await runtimeBridge.enrichWithRuntimeCoverage(result);
        lastAnalysis.set(doc.uri.toString(), result);
        const editor = vscode.window.activeTextEditor;
        if (editor && editor.document.uri.toString() === doc.uri.toString()) {
            applyDecorations(editor, result, coveredDecoration, uncoveredDecoration);
            applyDiagnostics(doc, result);
            updateStatusBar(result);
        }
        refreshAllViews();
    });
    // ─── Register all ───────────────────────────────────────────
    context.subscriptions.push(analyzeFileCmd, analyzeWorkspaceCmd, generateTestsCmd, generateAITestsCmd, runCoverageCmd, generateGHActionCmd, exportReportCmd, showDashboardCmd, diagnosticCollection, statusBarItem, onSave);
}
// ─── Helper Functions ───────────────────────────────────────────
function applyDiagnostics(doc, result) {
    const diagnostics = [];
    for (const risk of result.risks) {
        const range = new vscode.Range(new vscode.Position(risk.line, 0), new vscode.Position(risk.line, Number.MAX_SAFE_INTEGER));
        const diag = new vscode.Diagnostic(range, `TestForge: ${risk.message}`, risk.severity === 'high'
            ? vscode.DiagnosticSeverity.Warning
            : vscode.DiagnosticSeverity.Information);
        diag.source = 'TestForge';
        diag.code = risk.ruleId;
        diagnostics.push(diag);
    }
    diagnosticCollection.set(doc.uri, diagnostics);
}
function applyDecorations(editor, result, coveredDeco, uncoveredDeco) {
    const coveredRanges = [];
    const uncoveredRanges = [];
    for (const fn of result.functions) {
        const range = new vscode.Range(new vscode.Position(fn.line, 0), new vscode.Position(fn.endLine ?? fn.line, Number.MAX_SAFE_INTEGER));
        if (fn.hasCoverage) {
            coveredRanges.push({ range, hoverMessage: `✅ Tested: ${fn.name}` });
        }
        else {
            uncoveredRanges.push({
                range,
                hoverMessage: new vscode.MarkdownString(`❌ **Not tested:** \`${fn.name}\`\n\n` +
                    `Complexity: ${fn.complexity} | Priority: ${fn.priority}\n\n` +
                    `[Generate test](command:testforge.generateTests) | [AI Generate](command:testforge.generateAITests)`)
            });
        }
    }
    editor.setDecorations(coveredDeco, coveredRanges);
    editor.setDecorations(uncoveredDeco, uncoveredRanges);
}
function updateStatusBar(result) {
    const score = result.coverageScore;
    const icon = score >= 80 ? '$(check)' : score >= 50 ? '$(warning)' : '$(error)';
    const source = result.runtimeSource ? ` [${result.runtimeSource}]` : '';
    statusBarItem.text = `${icon} TestForge: ${score}%${source}`;
    statusBarItem.tooltip = `Coverage: ${score}% | ${result.functions.length} functions | ${result.risks.length} risks`;
}
function calculateTotalCoverage(analyses) {
    if (analyses.size === 0)
        return 0;
    let total = 0;
    analyses.forEach(a => total += a.coverageScore);
    return Math.round(total / analyses.size);
}
function deactivate() {
    diagnosticCollection?.dispose();
    statusBarItem?.dispose();
}
//# sourceMappingURL=extension.js.map