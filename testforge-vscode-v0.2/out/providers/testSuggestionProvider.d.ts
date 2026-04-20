import { AnalysisResult } from '../analyzers/types';
export declare class TestSuggestionProvider {
    static generateTestFile(result: AnalysisResult): string;
    private static generateJsTestFile;
    private static generatePythonTestFile;
}
