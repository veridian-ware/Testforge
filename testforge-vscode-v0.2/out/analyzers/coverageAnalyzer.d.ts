import * as vscode from 'vscode';
import { AnalysisResult } from './types';
export declare class CoverageAnalyzer {
    private testFilePatterns;
    isTestFile(filePath: string): boolean;
    analyzeFile(doc: vscode.TextDocument): Promise<AnalysisResult>;
    private detectLanguage;
    private extractJsFunctions;
    private extractPythonFunctions;
    private findTestFiles;
    private findTestedFunctions;
    private calculateComplexity;
    private calculatePriority;
    private generateSuggestions;
    private identifyRisks;
    private generateJsTest;
    private generateJsEdgeCaseTest;
    private generateJsAsyncErrorTest;
    private generatePythonTest;
    private generatePythonEdgeCaseTest;
    private generatePythonAsyncErrorTest;
    private findBlockEnd;
    private findPythonBlockEnd;
    private camelToSnake;
}
