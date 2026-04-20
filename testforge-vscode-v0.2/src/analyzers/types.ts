export interface FunctionInfo {
    name: string;
    line: number;
    endLine?: number;
    params: string[];
    complexity: number;
    hasCoverage: boolean;
    priority: 'critical' | 'high' | 'medium' | 'low';
    type: 'function' | 'method' | 'class' | 'arrow' | 'export';
    isAsync: boolean;
    isExported: boolean;
}

export interface TestSuggestion {
    functionName: string;
    line: number;
    type: 'missing' | 'incomplete' | 'edge-case' | 'error-handling' | 'integration';
    description: string;
    priority: 'critical' | 'high' | 'medium' | 'low';
    suggestedTest: string;
    effort: 'trivial' | 'small' | 'medium' | 'large';
}

export interface RiskArea {
    line: number;
    endLine?: number;
    message: string;
    severity: 'high' | 'medium' | 'low';
    ruleId: string;
    category: 'untested' | 'complex' | 'mutation' | 'side-effect' | 'error-prone';
}

export interface AnalysisResult {
    filePath: string;
    fileName: string;
    language: string;
    coverageScore: number;
    functions: FunctionInfo[];
    suggestions: TestSuggestion[];
    risks: RiskArea[];
    testFiles: string[];
    stats: {
        totalFunctions: number;
        testedFunctions: number;
        avgComplexity: number;
        exportedUntested: number;
        criticalUntested: number;
    };
}

export interface WorkspaceAnalysis {
    totalFiles: number;
    totalFunctions: number;
    overallCoverage: number;
    fileResults: AnalysisResult[];
    topRisks: RiskArea[];
    summary: {
        wellTested: number;
        needsWork: number;
        critical: number;
    };
}
