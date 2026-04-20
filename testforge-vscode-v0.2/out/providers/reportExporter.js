"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReportExporter = void 0;
const vscode = __importStar(require("vscode"));
const path = __importStar(require("path"));
const fs = __importStar(require("fs"));
/**
 * Report Exporter — Generates beautiful HTML coverage reports
 * that can be opened in a browser or saved as PDF.
 */
class ReportExporter {
    async exportHTML(analyses) {
        const workspaceFolder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
        if (!workspaceFolder) {
            vscode.window.showWarningMessage('TestForge: No workspace open.');
            return null;
        }
        if (analyses.size === 0) {
            vscode.window.showWarningMessage('TestForge: No analysis data. Run "Analyze Workspace" first.');
            return null;
        }
        const results = Array.from(analyses.values());
        const html = this.generateHTML(results);
        const reportDir = path.join(workspaceFolder, 'testforge-reports');
        if (!fs.existsSync(reportDir)) {
            fs.mkdirSync(reportDir, { recursive: true });
        }
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const reportPath = path.join(reportDir, `testforge-report-${timestamp}.html`);
        fs.writeFileSync(reportPath, html, 'utf-8');
        // Open in browser
        const openChoice = await vscode.window.showInformationMessage(`TestForge: Report saved to testforge-reports/`, 'Open in Browser', 'Open in Editor');
        if (openChoice === 'Open in Browser') {
            vscode.env.openExternal(vscode.Uri.file(reportPath));
        }
        else if (openChoice === 'Open in Editor') {
            const doc = await vscode.workspace.openTextDocument(reportPath);
            await vscode.window.showTextDocument(doc);
        }
        return reportPath;
    }
    generateHTML(results) {
        const totalFunctions = results.reduce((s, r) => s + r.stats.totalFunctions, 0);
        const testedFunctions = results.reduce((s, r) => s + r.stats.testedFunctions, 0);
        const totalSuggestions = results.reduce((s, r) => s + r.suggestions.length, 0);
        const totalRisks = results.reduce((s, r) => s + r.risks.length, 0);
        const highRisks = results.reduce((s, r) => s + r.risks.filter(x => x.severity === 'high').length, 0);
        const avgCoverage = results.length > 0
            ? Math.round(results.reduce((s, r) => s + r.coverageScore, 0) / results.length)
            : 0;
        const coverageColor = avgCoverage >= 80 ? '#4ade80' : avgCoverage >= 50 ? '#facc15' : '#ef4444';
        const now = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        const workspaceName = vscode.workspace.workspaceFolders?.[0]?.name ?? 'Workspace';
        // File rows
        const fileRows = results
            .sort((a, b) => a.coverageScore - b.coverageScore) // worst coverage first
            .map(r => {
            const c = r.coverageScore;
            const color = c >= 80 ? '#4ade80' : c >= 50 ? '#facc15' : '#ef4444';
            const riskBadges = r.risks.filter(x => x.severity === 'high').length;
            return `<tr>
                    <td class="file-cell">
                        <span class="file-icon">${r.language === 'python' ? '🐍' : '📄'}</span>
                        <span class="file-name">${r.fileName}</span>
                    </td>
                    <td>
                        <div class="bar-wrap">
                            <div class="bar" style="width:${c}%;background:${color}"></div>
                        </div>
                    </td>
                    <td class="num" style="color:${color};font-weight:700">${c}%</td>
                    <td class="num">${r.stats.testedFunctions}/${r.stats.totalFunctions}</td>
                    <td class="num">${r.stats.avgComplexity}</td>
                    <td class="num">${r.suggestions.length}</td>
                    <td class="num">${riskBadges > 0 ? `<span class="risk-badge">${riskBadges}</span>` : '—'}</td>
                </tr>`;
        }).join('');
        // Top risks
        const allRisks = results.flatMap(r => r.risks.map(risk => ({ ...risk, file: r.fileName })));
        const topRisks = allRisks
            .filter(r => r.severity === 'high')
            .slice(0, 15)
            .map(r => `<tr>
                <td><span class="severity-dot high"></span></td>
                <td class="mono">${r.file}:${r.line + 1}</td>
                <td>${r.message}</td>
                <td class="mono">${r.ruleId}</td>
            </tr>`)
            .join('');
        // Top suggestions
        const allSuggestions = results.flatMap(r => r.suggestions.map(s => ({ ...s, file: r.fileName })));
        const topSuggestions = allSuggestions
            .sort((a, b) => {
            const o = { critical: 0, high: 1, medium: 2, low: 3 };
            return o[a.priority] - o[b.priority];
        })
            .slice(0, 20)
            .map(s => {
            const colors = { critical: '#ef4444', high: '#f97316', medium: '#eab308', low: '#22c55e' };
            return `<tr>
                    <td><span class="priority-pill" style="background:${colors[s.priority]}22;color:${colors[s.priority]};border:1px solid ${colors[s.priority]}44">${s.priority}</span></td>
                    <td class="mono">${s.file}</td>
                    <td class="mono">${s.functionName}</td>
                    <td>${s.description}</td>
                    <td>${s.effort}</td>
                </tr>`;
        }).join('');
        return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>TestForge Coverage Report — ${workspaceName}</title>
<style>
    @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap');

    :root {
        --bg: #09090b;
        --surface: #111113;
        --border: #1e1e22;
        --text: #e4e4e7;
        --dim: #71717a;
        --accent: #22d3ee;
    }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'DM Sans', sans-serif; background: var(--bg); color: var(--text); }

    .container { max-width: 1200px; margin: 0 auto; padding: 48px 32px; }

    /* Header */
    .report-header { margin-bottom: 48px; }
    .report-header h1 {
        font-size: 32px; font-weight: 800;
        background: linear-gradient(135deg, var(--accent), #a78bfa);
        -webkit-background-clip: text; -webkit-text-fill-color: transparent;
        margin-bottom: 8px;
    }
    .report-meta { color: var(--dim); font-size: 13px; }
    .report-meta span { margin-right: 16px; }

    /* Stats grid */
    .stats { display: grid; grid-template-columns: repeat(5, 1fr); gap: 16px; margin-bottom: 48px; }
    .stat {
        background: var(--surface); border: 1px solid var(--border);
        border-radius: 12px; padding: 24px; text-align: center;
    }
    .stat-value { font-size: 40px; font-weight: 800; font-family: 'JetBrains Mono', monospace; line-height: 1; }
    .stat-label { font-size: 11px; color: var(--dim); text-transform: uppercase; letter-spacing: 0.06em; margin-top: 8px; }

    /* Coverage ring */
    .ring-container { display: flex; justify-content: center; margin-bottom: 8px; }
    .ring-container svg { transform: rotate(-90deg); }
    .ring-value {
        position: absolute; display: flex; align-items: center; justify-content: center;
        font-size: 32px; font-weight: 800; font-family: 'JetBrains Mono', monospace;
    }
    .ring-wrap { position: relative; width: 100px; height: 100px; display: flex; align-items: center; justify-content: center; }

    /* Tables */
    .section { margin-bottom: 48px; }
    .section h2 { font-size: 18px; font-weight: 700; margin-bottom: 16px; display: flex; align-items: center; gap: 8px; }
    table { width: 100%; border-collapse: collapse; }
    th {
        text-align: left; font-size: 10px; text-transform: uppercase;
        letter-spacing: 0.06em; color: var(--dim); padding: 10px 12px;
        border-bottom: 1px solid var(--border);
    }
    td { padding: 10px 12px; border-bottom: 1px solid var(--border); font-size: 13px; }
    .num { text-align: center; }
    .mono { font-family: 'JetBrains Mono', monospace; font-size: 12px; }

    .file-cell { display: flex; align-items: center; gap: 8px; }
    .file-icon { font-size: 16px; }
    .file-name { font-weight: 600; font-family: 'JetBrains Mono', monospace; font-size: 12px; }

    .bar-wrap { width: 100%; background: #1a1a1e; border-radius: 4px; height: 8px; overflow: hidden; }
    .bar { height: 100%; border-radius: 4px; transition: width 0.6s ease; min-width: 3px; }

    .risk-badge {
        background: #ef444422; color: #ef4444; border: 1px solid #ef444444;
        padding: 2px 8px; border-radius: 4px; font-size: 10px; font-weight: 700;
    }
    .severity-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
    .severity-dot.high { background: #ef4444; }
    .severity-dot.medium { background: #facc15; }

    .priority-pill {
        display: inline-block; padding: 2px 8px; border-radius: 4px;
        font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em;
    }

    /* Footer */
    .footer { text-align: center; color: var(--dim); font-size: 11px; margin-top: 48px; padding-top: 24px; border-top: 1px solid var(--border); }

    /* Print styles */
    @media print {
        body { background: #fff; color: #111; }
        .stat, td, th { border-color: #e5e7eb; }
        .stat { background: #f9fafb; }
        .bar-wrap { background: #e5e7eb; }
        .report-header h1 { -webkit-text-fill-color: #111; background: none; }
    }
</style>
</head>
<body>
<div class="container">
    <div class="report-header">
        <h1>⚗️ TestForge Coverage Report</h1>
        <div class="report-meta">
            <span>📁 ${workspaceName}</span>
            <span>📅 ${now}</span>
            <span>📄 ${results.length} files analyzed</span>
        </div>
    </div>

    <div class="stats">
        <div class="stat">
            <div class="ring-wrap">
                <svg viewBox="0 0 100 100" width="100" height="100">
                    <circle cx="50" cy="50" r="42" fill="none" stroke="${coverageColor}22" stroke-width="8"/>
                    <circle cx="50" cy="50" r="42" fill="none" stroke="${coverageColor}" stroke-width="8"
                        stroke-dasharray="${(avgCoverage / 100) * 264} 264" stroke-linecap="round"/>
                </svg>
                <div class="ring-value" style="color:${coverageColor}">${avgCoverage}%</div>
            </div>
            <div class="stat-label">Average Coverage</div>
        </div>
        <div class="stat">
            <div class="stat-value" style="color:var(--accent)">${results.length}</div>
            <div class="stat-label">Files Analyzed</div>
        </div>
        <div class="stat">
            <div class="stat-value" style="color:#4ade80">${testedFunctions}<span style="font-size:16px;color:var(--dim)">/${totalFunctions}</span></div>
            <div class="stat-label">Functions Tested</div>
        </div>
        <div class="stat">
            <div class="stat-value" style="color:#facc15">${totalSuggestions}</div>
            <div class="stat-label">Suggestions</div>
        </div>
        <div class="stat">
            <div class="stat-value" style="color:#ef4444">${highRisks}</div>
            <div class="stat-label">High Risks</div>
        </div>
    </div>

    <div class="section">
        <h2>📊 File Coverage</h2>
        <table>
            <thead>
                <tr>
                    <th>File</th>
                    <th style="width:200px">Coverage</th>
                    <th>%</th>
                    <th>Tested</th>
                    <th>Complexity</th>
                    <th>Suggestions</th>
                    <th>Risks</th>
                </tr>
            </thead>
            <tbody>${fileRows}</tbody>
        </table>
    </div>

    ${topRisks ? `
    <div class="section">
        <h2>🔴 High-Severity Risks</h2>
        <table>
            <thead><tr><th></th><th>Location</th><th>Description</th><th>Rule</th></tr></thead>
            <tbody>${topRisks}</tbody>
        </table>
    </div>
    ` : ''}

    <div class="section">
        <h2>💡 Top Suggestions</h2>
        <table>
            <thead><tr><th>Priority</th><th>File</th><th>Function</th><th>Description</th><th>Effort</th></tr></thead>
            <tbody>${topSuggestions}</tbody>
        </table>
    </div>

    <div class="footer">
        Generated by TestForge v0.1.0 • ${now}<br>
        Save as PDF: File → Print → Save as PDF (Ctrl+P / Cmd+P)
    </div>
</div>
</body>
</html>`;
    }
}
exports.ReportExporter = ReportExporter;
//# sourceMappingURL=reportExporter.js.map