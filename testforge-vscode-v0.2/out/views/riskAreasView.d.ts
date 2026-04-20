import * as vscode from 'vscode';
import { AnalysisResult } from '../analyzers/types';
export declare class RiskAreasViewProvider implements vscode.TreeDataProvider<RiskItem> {
    private analyses;
    private _onDidChangeTreeData;
    readonly onDidChangeTreeData: vscode.Event<RiskItem | undefined>;
    constructor(analyses: Map<string, AnalysisResult>);
    refresh(): void;
    getTreeItem(element: RiskItem): vscode.TreeItem;
    getChildren(): RiskItem[];
}
declare class RiskItem extends vscode.TreeItem {
}
export {};
