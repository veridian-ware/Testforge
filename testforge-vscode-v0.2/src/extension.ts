import * as vscode from 'vscode';
import { CoverageAnalyzer } from './analyzers/coverageAnalyzer';
import { LLMTestGenerator } from './analyzers/llmTestGenerator';
import { RuntimeCoverageBridge } from './analyzers/runtimeCoverageBridge';
import { TestSuggestionProvider } from './providers/testSuggestionProvider';
import { GitHubActionGenerator } from './providers/githubActionGenerator';
import { ReportExporter } from './providers/reportExporter';
import { CoverageOverviewProvider } from './views/coverageOverview';
import { SuggestionsViewProvider } from './views/suggestionsView';
import { RiskAreasViewProvider } from './views/riskAreasView';
import { DashboardPanel } from './views/dashboardPanel';
import { AnalysisResult } from './analyzers/types';

let analyzer: CoverageAnalyzer;
let llmGenerator: LLMTestGenerator;
let runtimeBridge: RuntimeCoverageBridge;
let reportExporter: ReportExporter;
let diagnosticCollection: vscode.DiagnosticCollection;
let statusBarItem: vscode.StatusBarItem;

// Shared state
let lastAnalysis: Map<string, AnalysisResult> = new Map();

export function activate(context: vscode.ExtensionContext) {
    console.log('TestForge is now active');

    analyzer = new CoverageAnalyzer();
    llmGenerator = new LLMTestGenerator();
    runtimeBridge = new RuntimeCoverageBridge();
    reportExporter = new ReportExporter();
    diagnosticCollection = vscode.languages.createDiagnosticCollection('testforge');

    // Status bar
    statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    statusBarItem.command = 'testforge.showDashboard';
    statusBarItem.text = '$(beaker) TestForge';
    statusBarItem.tooltip = 'Click to open TestForge Dashboard';
    statusBarItem.show();

    // Tree view providers
    const coverageProvider = new CoverageOverviewProvider(lastAnalysis);
    const suggestionsProvider = new SuggestionsViewProvider(lastAnalysis);
    const risksProvider = new RiskAreasViewProvider(lastAnalysis);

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
            const runtimeTag = (result as any).runtimeSource ? ` [${(result as any).runtimeSource}]` : ' [static]';
            vscode.window.showInformationMessage(
                `${icon} TestForge${runtimeTag}: ${coverage}% coverage | ${result.suggestions.length} suggestions | ${result.risks.length} risks`
            );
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
            const files = await vscode.workspace.findFiles(
                '**/*.{js,ts,jsx,tsx,py}',
                '**/node_modules/**'
            );

            const sourceFiles = files.filter(f => !analyzer.isTestFile(f.fsPath));
            let analyzed = 0;

            for (const file of sourceFiles) {
                if (token.isCancellationRequested) break;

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
            vscode.window.showInformationMessage(
                `TestForge: Workspace analysis complete. ${analyzed} files, ${totalCoverage}% avg coverage.`
            );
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

        const testCode = TestSuggestionProvider.generateTestFile(result);
        const testDoc = await vscode.workspace.openTextDocument({
            content: testCode,
            language: result.language
        });
        await vscode.window.showTextDocument(testDoc, { viewColumn: vscode.ViewColumn.Beside });

        vscode.window.showInformationMessage(
            `TestForge: Generated ${result.suggestions.length} test suggestions. Review and save to your test directory.`
        );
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
            const setup = await vscode.window.showInformationMessage(
                'TestForge AI requires an Anthropic API key. Set it up now?',
                'Yes', 'No'
            );
            if (setup !== 'Yes') return;
            const configured = await llmGenerator.promptForApiKey();
            if (!configured) return;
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
                const testCode = await llmGenerator.generateForFile(result!, sourceCode);

                const testDoc = await vscode.workspace.openTextDocument({
                    content: testCode,
                    language: result!.language
                });
                await vscode.window.showTextDocument(testDoc, { viewColumn: vscode.ViewColumn.Beside });

                vscode.window.showInformationMessage(
                    'TestForge AI: Tests generated! Review and save to your test directory.'
                );
            } catch {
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

        const fs = await import('fs');
        const path = await import('path');
        const hasPackageJson = fs.existsSync(path.join(workspaceFolder, 'package.json'));
        const hasPyFiles = (await vscode.workspace.findFiles('**/*.py', '**/node_modules/**', 1)).length > 0;

        let choice: string | undefined;

        if (hasPackageJson && hasPyFiles) {
            choice = await vscode.window.showQuickPick(['Jest (JavaScript/TypeScript)', 'pytest (Python)'], {
                placeHolder: 'Which test runner?'
            });
        } else if (hasPackageJson) {
            choice = 'Jest (JavaScript/TypeScript)';
        } else if (hasPyFiles) {
            choice = 'pytest (Python)';
        } else {
            vscode.window.showWarningMessage('TestForge: No JS/TS or Python project detected.');
            return;
        }

        if (!choice) return;

        vscode.window.showInformationMessage(`TestForge: Running ${choice.split(' ')[0]} with coverage...`);

        let success: boolean;
        if (choice.startsWith('Jest')) {
            success = await runtimeBridge.runJestCoverage();
        } else {
            success = await runtimeBridge.runPytestCoverage();
        }

        if (success) {
            vscode.window.showInformationMessage(
                'TestForge: Coverage generated! Run "Analyze File" to see enriched results.',
                'Analyze Now'
            ).then(action => {
                if (action === 'Analyze Now') {
                    vscode.commands.executeCommand('testforge.analyzeFile');
                }
            });
        }
    });

    // ─── COMMAND: Generate GitHub Action ────────────────────────

    const generateGHActionCmd = vscode.commands.registerCommand('testforge.generateGitHubAction', async () => {
        const generator = new GitHubActionGenerator();
        await generator.generate();
    });

    // ─── COMMAND: Export Report ─────────────────────────────────

    const exportReportCmd = vscode.commands.registerCommand('testforge.exportReport', async () => {
        await reportExporter.exportHTML(lastAnalysis);
    });

    // ─── COMMAND: Show Dashboard ────────────────────────────────

    const showDashboardCmd = vscode.commands.registerCommand('testforge.showDashboard', () => {
        DashboardPanel.createOrShow(context.extensionUri, lastAnalysis);
    });

    // ─── Auto-analyze on save ───────────────────────────────────

    const onSave = vscode.workspace.onDidSaveTextDocument(async (doc) => {
        const config = vscode.workspace.getConfiguration('testforge');
        if (!config.get('autoAnalyze')) return;

        const validLangs = ['javascript', 'typescript', 'python', 'javascriptreact', 'typescriptreact'];
        if (!validLangs.includes(doc.languageId)) return;

        if (analyzer.isTestFile(doc.uri.fsPath)) return;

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

    context.subscriptions.push(
        analyzeFileCmd,
        analyzeWorkspaceCmd,
        generateTestsCmd,
        generateAITestsCmd,
        runCoverageCmd,
        generateGHActionCmd,
        exportReportCmd,
        showDashboardCmd,
        diagnosticCollection,
        statusBarItem,
        onSave
    );
}

// ─── Helper Functions ───────────────────────────────────────────

function applyDiagnostics(doc: vscode.TextDocument, result: AnalysisResult) {
    const diagnostics: vscode.Diagnostic[] = [];

    for (const risk of result.risks) {
        const range = new vscode.Range(
            new vscode.Position(risk.line, 0),
            new vscode.Position(risk.line, Number.MAX_SAFE_INTEGER)
        );
        const diag = new vscode.Diagnostic(
            range,
            `TestForge: ${risk.message}`,
            risk.severity === 'high'
                ? vscode.DiagnosticSeverity.Warning
                : vscode.DiagnosticSeverity.Information
        );
        diag.source = 'TestForge';
        diag.code = risk.ruleId;
        diagnostics.push(diag);
    }

    diagnosticCollection.set(doc.uri, diagnostics);
}

function applyDecorations(
    editor: vscode.TextEditor,
    result: AnalysisResult,
    coveredDeco: vscode.TextEditorDecorationType,
    uncoveredDeco: vscode.TextEditorDecorationType
) {
    const coveredRanges: vscode.DecorationOptions[] = [];
    const uncoveredRanges: vscode.DecorationOptions[] = [];

    for (const fn of result.functions) {
        const range = new vscode.Range(
            new vscode.Position(fn.line, 0),
            new vscode.Position(fn.endLine ?? fn.line, Number.MAX_SAFE_INTEGER)
        );

        if (fn.hasCoverage) {
            coveredRanges.push({ range, hoverMessage: `✅ Tested: ${fn.name}` });
        } else {
            uncoveredRanges.push({
                range,
                hoverMessage: new vscode.MarkdownString(
                    `❌ **Not tested:** \`${fn.name}\`\n\n` +
                    `Complexity: ${fn.complexity} | Priority: ${fn.priority}\n\n` +
                    `[Generate test](command:testforge.generateTests) | [AI Generate](command:testforge.generateAITests)`
                )
            });
        }
    }

    editor.setDecorations(coveredDeco, coveredRanges);
    editor.setDecorations(uncoveredDeco, uncoveredRanges);
}

function updateStatusBar(result: AnalysisResult) {
    const score = result.coverageScore;
    const icon = score >= 80 ? '$(check)' : score >= 50 ? '$(warning)' : '$(error)';
    const source = (result as any).runtimeSource ? ` [${(result as any).runtimeSource}]` : '';
    statusBarItem.text = `${icon} TestForge: ${score}%${source}`;
    statusBarItem.tooltip = `Coverage: ${score}% | ${result.functions.length} functions | ${result.risks.length} risks`;
}

function calculateTotalCoverage(analyses: Map<string, AnalysisResult>): number {
    if (analyses.size === 0) return 0;
    let total = 0;
    analyses.forEach(a => total += a.coverageScore);
    return Math.round(total / analyses.size);
}

export function deactivate() {
    diagnosticCollection?.dispose();
    statusBarItem?.dispose();
}
