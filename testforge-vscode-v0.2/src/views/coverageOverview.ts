import * as vscode from 'vscode';
import * as path from 'path';
import { AnalysisResult } from '../analyzers/types';

export class CoverageOverviewProvider implements vscode.TreeDataProvider<CoverageItem> {
    private _onDidChangeTreeData = new vscode.EventEmitter<CoverageItem | undefined>();
    readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

    constructor(private analyses: Map<string, AnalysisResult>) {}

    refresh(): void {
        this._onDidChangeTreeData.fire(undefined);
    }

    getTreeItem(element: CoverageItem): vscode.TreeItem {
        return element;
    }

    getChildren(element?: CoverageItem): CoverageItem[] {
        if (!element) {
            return this.getFileItems();
        }
        return this.getFunctionItems(element.uri!);
    }

    private getFileItems(): CoverageItem[] {
        const items: CoverageItem[] = [];

        for (const [uri, result] of this.analyses) {
            const score = result.coverageScore;
            const icon = score >= 80 ? '🟢' : score >= 50 ? '🟡' : '🔴';
            const item = new CoverageItem(
                `${icon} ${result.fileName} — ${score}%`,
                vscode.TreeItemCollapsibleState.Collapsed
            );
            item.uri = uri;
            item.description = `${result.stats.testedFunctions}/${result.stats.totalFunctions} functions`;
            item.tooltip = `Coverage: ${score}% | Risks: ${result.risks.length}`;
            items.push(item);
        }

        if (items.length === 0) {
            const empty = new CoverageItem(
                'Run "TestForge: Analyze" to see coverage',
                vscode.TreeItemCollapsibleState.None
            );
            empty.iconPath = new vscode.ThemeIcon('info');
            items.push(empty);
        }

        return items;
    }

    private getFunctionItems(uri: string): CoverageItem[] {
        const result = this.analyses.get(uri);
        if (!result) return [];

        return result.functions.map(fn => {
            const icon = fn.hasCoverage ? '$(check)' : '$(x)';
            const complexity = fn.complexity > 5 ? ` ⚡${fn.complexity}` : '';
            const item = new CoverageItem(
                `${fn.hasCoverage ? '✅' : '❌'} ${fn.name}${complexity}`,
                vscode.TreeItemCollapsibleState.None
            );
            item.description = `${fn.type}${fn.isExported ? ' • exported' : ''}${fn.isAsync ? ' • async' : ''}`;
            item.tooltip = `Complexity: ${fn.complexity} | Priority: ${fn.priority}`;

            if (!fn.hasCoverage) {
                item.command = {
                    command: 'testforge.generateTests',
                    title: 'Generate Test',
                    arguments: [fn]
                };
            }

            return item;
        });
    }
}

class CoverageItem extends vscode.TreeItem {
    uri?: string;
}
