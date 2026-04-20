import * as vscode from 'vscode';
import { AnalysisResult, RiskArea } from '../analyzers/types';

export class RiskAreasViewProvider implements vscode.TreeDataProvider<RiskItem> {
    private _onDidChangeTreeData = new vscode.EventEmitter<RiskItem | undefined>();
    readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

    constructor(private analyses: Map<string, AnalysisResult>) {}

    refresh(): void {
        this._onDidChangeTreeData.fire(undefined);
    }

    getTreeItem(element: RiskItem): vscode.TreeItem {
        return element;
    }

    getChildren(): RiskItem[] {
        const items: RiskItem[] = [];
        const severityEmoji = { high: '🔴', medium: '🟡', low: '🟢' };
        const categoryEmoji = { untested: '❌', complex: '⚡', mutation: '🔄', 'side-effect': '📡', 'error-prone': '💣' };

        const allRisks: Array<{ risk: RiskArea; file: string; uri: string }> = [];

        for (const [uri, result] of this.analyses) {
            for (const r of result.risks) {
                allRisks.push({ risk: r, file: result.fileName, uri });
            }
        }

        // Sort by severity
        const order = { high: 0, medium: 1, low: 2 };
        allRisks.sort((a, b) => order[a.risk.severity] - order[b.risk.severity]);

        for (const { risk, file, uri } of allRisks) {
            const sIcon = severityEmoji[risk.severity];
            const cIcon = categoryEmoji[risk.category] ?? '⚠️';
            const item = new RiskItem(
                `${sIcon} ${cIcon} ${risk.ruleId}`,
                vscode.TreeItemCollapsibleState.None
            );
            item.description = `${file} L${risk.line + 1}`;
            item.tooltip = risk.message;

            // Click to navigate
            item.command = {
                command: 'vscode.open',
                title: 'Go to risk',
                arguments: [
                    vscode.Uri.parse(uri),
                    { selection: new vscode.Range(risk.line, 0, risk.line, 0) }
                ]
            };

            items.push(item);
        }

        if (items.length === 0) {
            const empty = new RiskItem('No risks detected', vscode.TreeItemCollapsibleState.None);
            empty.iconPath = new vscode.ThemeIcon('shield');
            items.push(empty);
        }

        return items;
    }
}

class RiskItem extends vscode.TreeItem {}
