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
exports.DashboardPanel = void 0;
const vscode = __importStar(require("vscode"));
class DashboardPanel {
    static currentPanel;
    panel;
    disposables = [];
    static createOrShow(extensionUri, analyses) {
        const column = vscode.window.activeTextEditor?.viewColumn ?? vscode.ViewColumn.One;
        if (DashboardPanel.currentPanel) {
            DashboardPanel.currentPanel.panel.reveal(column);
            DashboardPanel.currentPanel.update(analyses);
            return;
        }
        const panel = vscode.window.createWebviewPanel('testforgeDashboard', 'TestForge Dashboard', column, { enableScripts: true, retainContextWhenHidden: true });
        DashboardPanel.currentPanel = new DashboardPanel(panel, analyses);
    }
    constructor(panel, analyses) {
        this.panel = panel;
        this.update(analyses);
        this.panel.onDidDispose(() => this.dispose(), null, this.disposables);
    }
    update(analyses) {
        this.panel.webview.html = this.getHtml(analyses);
    }
    dispose() {
        DashboardPanel.currentPanel = undefined;
        this.panel.dispose();
        for (const d of this.disposables)
            d.dispose();
    }
    getHtml(analyses) {
        const results = Array.from(analyses.values());
        const totalFunctions = results.reduce((s, r) => s + r.stats.totalFunctions, 0);
        const testedFunctions = results.reduce((s, r) => s + r.stats.testedFunctions, 0);
        const totalSuggestions = results.reduce((s, r) => s + r.suggestions.length, 0);
        const totalRisks = results.reduce((s, r) => s + r.risks.length, 0);
        const avgCoverage = results.length > 0
            ? Math.round(results.reduce((s, r) => s + r.coverageScore, 0) / results.length)
            : 0;
        const criticalRisks = results.reduce((s, r) => s + r.risks.filter(x => x.severity === 'high').length, 0);
        // File rows
        const fileRows = results.map(r => {
            const bar = Math.round(r.coverageScore);
            const color = bar >= 80 ? '#4ade80' : bar >= 50 ? '#facc15' : '#ef4444';
            return `
                <tr>
                    <td class="file-name">${r.fileName}</td>
                    <td>
                        <div class="bar-container">
                            <div class="bar" style="width:${bar}%;background:${color}"></div>
                            <span class="bar-label">${bar}%</span>
                        </div>
                    </td>
                    <td class="num">${r.stats.testedFunctions}/${r.stats.totalFunctions}</td>
                    <td class="num">${r.stats.avgComplexity}</td>
                    <td class="num">${r.suggestions.length}</td>
                    <td class="num">${r.risks.filter(x => x.severity === 'high').length}</td>
                </tr>`;
        }).join('');
        // Top suggestions
        const allSuggestions = results.flatMap(r => r.suggestions.map(s => ({ ...s, file: r.fileName })));
        const topSuggestions = allSuggestions
            .sort((a, b) => {
            const o = { critical: 0, high: 1, medium: 2, low: 3 };
            return o[a.priority] - o[b.priority];
        })
            .slice(0, 10);
        const suggestionCards = topSuggestions.map(s => {
            const priorityColor = {
                critical: '#ef4444', high: '#f97316', medium: '#eab308', low: '#22c55e'
            };
            return `
                <div class="suggestion-card">
                    <div class="suggestion-header">
                        <span class="priority-badge" style="background:${priorityColor[s.priority]}">${s.priority}</span>
                        <span class="suggestion-fn">${s.functionName}</span>
                        <span class="suggestion-file">${s.file}:${s.line + 1}</span>
                    </div>
                    <p class="suggestion-desc">${s.description}</p>
                    <span class="effort-badge">${s.effort} effort</span>
                </div>`;
        }).join('');
        return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>TestForge Dashboard</title>
<style>
:root {
    --bg: #0f1117;
    --card: #1a1d27;
    --border: #2a2d3a;
    --text: #e2e8f0;
    --text-dim: #94a3b8;
    --accent: #818cf8;
    --green: #4ade80;
    --yellow: #facc15;
    --red: #ef4444;
    --orange: #f97316;
}
* { margin: 0; padding: 0; box-sizing: border-box; }
body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    background: var(--bg);
    color: var(--text);
    padding: 24px;
}
.header {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 32px;
}
.header h1 {
    font-size: 24px;
    font-weight: 700;
    background: linear-gradient(135deg, var(--accent), var(--green));
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
}
.header .subtitle {
    color: var(--text-dim);
    font-size: 14px;
}

/* Stat cards */
.stats-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
    gap: 16px;
    margin-bottom: 32px;
}
.stat-card {
    background: var(--card);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 20px;
    text-align: center;
}
.stat-value {
    font-size: 36px;
    font-weight: 800;
    line-height: 1;
}
.stat-label {
    font-size: 12px;
    color: var(--text-dim);
    text-transform: uppercase;
    letter-spacing: 0.05em;
    margin-top: 8px;
}

/* Coverage ring */
.coverage-ring {
    width: 120px;
    height: 120px;
    margin: 0 auto 8px;
    position: relative;
}
.coverage-ring svg { transform: rotate(-90deg); }
.coverage-ring .value {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 28px;
    font-weight: 800;
}

/* Table */
.section-title {
    font-size: 16px;
    font-weight: 600;
    margin-bottom: 12px;
    color: var(--text);
}
table {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 32px;
}
th {
    text-align: left;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--text-dim);
    padding: 8px 12px;
    border-bottom: 1px solid var(--border);
}
td {
    padding: 10px 12px;
    border-bottom: 1px solid var(--border);
    font-size: 13px;
}
td.num { text-align: center; }
.file-name {
    font-weight: 600;
    font-family: 'SF Mono', 'Fira Code', monospace;
    font-size: 12px;
}
.bar-container {
    display: flex;
    align-items: center;
    gap: 8px;
}
.bar {
    height: 8px;
    border-radius: 4px;
    min-width: 4px;
    transition: width 0.6s ease;
}
.bar-label {
    font-size: 12px;
    font-weight: 600;
    min-width: 36px;
}

/* Suggestions */
.suggestions-grid {
    display: flex;
    flex-direction: column;
    gap: 8px;
}
.suggestion-card {
    background: var(--card);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 14px 16px;
}
.suggestion-header {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 6px;
}
.priority-badge {
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    padding: 2px 8px;
    border-radius: 4px;
    color: #fff;
}
.suggestion-fn {
    font-family: 'SF Mono', 'Fira Code', monospace;
    font-weight: 600;
    font-size: 13px;
}
.suggestion-file {
    margin-left: auto;
    color: var(--text-dim);
    font-size: 11px;
}
.suggestion-desc {
    font-size: 12px;
    color: var(--text-dim);
    margin-bottom: 6px;
}
.effort-badge {
    font-size: 10px;
    background: var(--border);
    padding: 2px 8px;
    border-radius: 4px;
}

.empty-state {
    text-align: center;
    padding: 60px;
    color: var(--text-dim);
}
.empty-state h2 { font-size: 18px; margin-bottom: 8px; color: var(--text); }
</style>
</head>
<body>
    <div class="header">
        <h1>⚗️ TestForge Dashboard</h1>
        <span class="subtitle">${results.length} files analyzed</span>
    </div>

    ${results.length === 0 ? `
        <div class="empty-state">
            <h2>No analysis data yet</h2>
            <p>Run <strong>TestForge: Analyze Current File</strong> or <strong>Analyze Workspace</strong> to get started.</p>
        </div>
    ` : `
        <div class="stats-grid">
            <div class="stat-card">
                <div class="coverage-ring">
                    <svg viewBox="0 0 120 120" width="120" height="120">
                        <circle cx="60" cy="60" r="52" fill="none" stroke="${avgCoverage >= 80 ? '#4ade8033' : avgCoverage >= 50 ? '#facc1533' : '#ef444433'}" stroke-width="10"/>
                        <circle cx="60" cy="60" r="52" fill="none" stroke="${avgCoverage >= 80 ? '#4ade80' : avgCoverage >= 50 ? '#facc15' : '#ef4444'}" stroke-width="10" stroke-dasharray="${(avgCoverage / 100) * 327} 327" stroke-linecap="round"/>
                    </svg>
                    <div class="value" style="color:${avgCoverage >= 80 ? '#4ade80' : avgCoverage >= 50 ? '#facc15' : '#ef4444'}">${avgCoverage}%</div>
                </div>
                <div class="stat-label">Avg Coverage</div>
            </div>
            <div class="stat-card">
                <div class="stat-value" style="color:var(--accent)">${totalFunctions}</div>
                <div class="stat-label">Functions Found</div>
            </div>
            <div class="stat-card">
                <div class="stat-value" style="color:var(--green)">${testedFunctions}</div>
                <div class="stat-label">With Tests</div>
            </div>
            <div class="stat-card">
                <div class="stat-value" style="color:var(--yellow)">${totalSuggestions}</div>
                <div class="stat-label">Suggestions</div>
            </div>
            <div class="stat-card">
                <div class="stat-value" style="color:var(--red)">${criticalRisks}</div>
                <div class="stat-label">High Risks</div>
            </div>
        </div>

        <h3 class="section-title">📁 File Coverage</h3>
        <table>
            <thead>
                <tr>
                    <th>File</th>
                    <th>Coverage</th>
                    <th>Tested</th>
                    <th>Complexity</th>
                    <th>Suggestions</th>
                    <th>Risks</th>
                </tr>
            </thead>
            <tbody>${fileRows}</tbody>
        </table>

        <h3 class="section-title">💡 Top Suggestions</h3>
        <div class="suggestions-grid">${suggestionCards}</div>
    `}
</body>
</html>`;
    }
}
exports.DashboardPanel = DashboardPanel;
//# sourceMappingURL=dashboardPanel.js.map