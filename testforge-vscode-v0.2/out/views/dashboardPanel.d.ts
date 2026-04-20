import * as vscode from 'vscode';
import { AnalysisResult } from '../analyzers/types';
export declare class DashboardPanel {
    static currentPanel: DashboardPanel | undefined;
    private readonly panel;
    private disposables;
    static createOrShow(extensionUri: vscode.Uri, analyses: Map<string, AnalysisResult>): void;
    private constructor();
    update(analyses: Map<string, AnalysisResult>): void;
    private dispose;
    private getHtml;
}
