import { AnalysisResult } from './types';
/**
 * Runtime Coverage Bridge — Integrates with Jest (coverage/coverage-final.json)
 * and pytest-cov (.coverage / coverage.json) to enrich TestForge analysis
 * with real execution data.
 */
export declare class RuntimeCoverageBridge {
    /**
     * Attempt to find and parse runtime coverage data for a file,
     * then merge it with TestForge's static analysis.
     */
    enrichWithRuntimeCoverage(result: AnalysisResult): Promise<AnalysisResult>;
    /**
     * Run Jest with coverage for the workspace
     */
    runJestCoverage(): Promise<boolean>;
    /**
     * Run pytest with coverage for the workspace
     */
    runPytestCoverage(): Promise<boolean>;
    private parseJestCoverage;
    private parsePytestCoverage;
    private mergeResults;
}
