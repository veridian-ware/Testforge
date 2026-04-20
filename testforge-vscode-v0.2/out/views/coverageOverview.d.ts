import * as vscode from 'vscode';
import { AnalysisResult } from '../analyzers/types';
export declare class CoverageOverviewProvider implements vscode.TreeDataProvider<CoverageItem> {
    private analyses;
    private _onDidChangeTreeData;
    readonly onDidChangeTreeData: vscode.Event<CoverageItem | undefined>;
    constructor(analyses: Map<string, AnalysisResult>);
    refresh(): void;
    getTreeItem(element: CoverageItem): vscode.TreeItem;
    getChildren(element?: CoverageItem): CoverageItem[];
    private getFileItems;
    private getFunctionItems;
}
declare class CoverageItem extends vscode.TreeItem {
    uri?: string;
}
export {};
