import { AnalysisResult } from '../analyzers/types';
/**
 * Report Exporter — Generates beautiful HTML coverage reports
 * that can be opened in a browser or saved as PDF.
 */
export declare class ReportExporter {
    exportHTML(analyses: Map<string, AnalysisResult>): Promise<string | null>;
    private generateHTML;
}
