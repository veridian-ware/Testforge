import * as vscode from 'vscode';
import { AnalysisResult, TestSuggestion } from '../analyzers/types';

export class SuggestionsViewProvider implements vscode.TreeDataProvider<SuggestionItem> {
    private _onDidChangeTreeData = new vscode.EventEmitter<SuggestionItem | undefined>();
    readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

    constructor(private analyses: Map<string, AnalysisResult>) {}

    refresh(): void {
        this._onDidChangeTreeData.fire(undefined);
    }

    getTreeItem(element: SuggestionItem): vscode.TreeItem {
        return element;
    }

    getChildren(): SuggestionItem[] {
        const items: SuggestionItem[] = [];
        const priorityEmoji = { critical: '🔴', high: '🟠', medium: '🟡', low: '🟢' };
        const typeEmoji = { missing: '❓', incomplete: '⚠️', 'edge-case': '🔲', 'error-handling': '💥', integration: '🔗' };

        const allSuggestions: Array<{ suggestion: TestSuggestion; file: string }> = [];

        for (const [, result] of this.analyses) {
            for (const s of result.suggestions) {
                allSuggestions.push({ suggestion: s, file: result.fileName });
            }
        }

        // Sort by priority
        const order = { critical: 0, high: 1, medium: 2, low: 3 };
        allSuggestions.sort((a, b) => order[a.suggestion.priority] - order[b.suggestion.priority]);

        for (const { suggestion: s, file } of allSuggestions) {
            const emoji = priorityEmoji[s.priority];
            const typeIcon = typeEmoji[s.type];
            const item = new SuggestionItem(
                `${emoji} ${typeIcon} ${s.functionName}`,
                vscode.TreeItemCollapsibleState.None
            );
            item.description = `${file} L${s.line + 1} • ${s.effort}`;
            item.tooltip = new vscode.MarkdownString(
                `**${s.description}**\n\n` +
                `Priority: ${s.priority} | Effort: ${s.effort}\n\n` +
                '```\n' + s.suggestedTest + '\n```'
            );
            items.push(item);
        }

        if (items.length === 0) {
            const empty = new SuggestionItem('No suggestions yet', vscode.TreeItemCollapsibleState.None);
            empty.iconPath = new vscode.ThemeIcon('check-all');
            items.push(empty);
        }

        return items;
    }
}

class SuggestionItem extends vscode.TreeItem {}
