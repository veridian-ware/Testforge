import * as vscode from 'vscode';
import { AnalysisResult } from '../analyzers/types';
export declare class SuggestionsViewProvider implements vscode.TreeDataProvider<SuggestionItem> {
    private analyses;
    private _onDidChangeTreeData;
    readonly onDidChangeTreeData: vscode.Event<SuggestionItem | undefined>;
    constructor(analyses: Map<string, AnalysisResult>);
    refresh(): void;
    getTreeItem(element: SuggestionItem): vscode.TreeItem;
    getChildren(): SuggestionItem[];
}
declare class SuggestionItem extends vscode.TreeItem {
}
export {};
