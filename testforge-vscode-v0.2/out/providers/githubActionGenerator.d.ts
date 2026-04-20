export declare class GitHubActionGenerator {
    /**
     * Generate and save a GitHub Action workflow that:
     * 1. Runs tests with coverage
     * 2. Checks coverage threshold
     * 3. Posts a coverage report as PR comment
     * 4. Blocks merge if below threshold
     */
    generate(): Promise<string | null>;
    private generateNodeWorkflow;
    private generatePythonWorkflow;
    private generateDualWorkflow;
}
