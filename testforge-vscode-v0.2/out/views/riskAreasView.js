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
exports.RiskAreasViewProvider = void 0;
const vscode = __importStar(require("vscode"));
class RiskAreasViewProvider {
    analyses;
    _onDidChangeTreeData = new vscode.EventEmitter();
    onDidChangeTreeData = this._onDidChangeTreeData.event;
    constructor(analyses) {
        this.analyses = analyses;
    }
    refresh() {
        this._onDidChangeTreeData.fire(undefined);
    }
    getTreeItem(element) {
        return element;
    }
    getChildren() {
        const items = [];
        const severityEmoji = { high: '🔴', medium: '🟡', low: '🟢' };
        const categoryEmoji = { untested: '❌', complex: '⚡', mutation: '🔄', 'side-effect': '📡', 'error-prone': '💣' };
        const allRisks = [];
        for (const [uri, result] of this.analyses) {
            for (const r of result.risks) {
                allRisks.push({ risk: r, file: result.fileName, uri });
            }
        }
        // Sort by severity
        const order = { high: 0, medium: 1, low: 2 };
        allRisks.sort((a, b) => order[a.risk.severity] - order[b.risk.severity]);
        for (const { risk, file, uri } of allRisks) {
            const sIcon = severityEmoji[risk.severity];
            const cIcon = categoryEmoji[risk.category] ?? '⚠️';
            const item = new RiskItem(`${sIcon} ${cIcon} ${risk.ruleId}`, vscode.TreeItemCollapsibleState.None);
            item.description = `${file} L${risk.line + 1}`;
            item.tooltip = risk.message;
            // Click to navigate
            item.command = {
                command: 'vscode.open',
                title: 'Go to risk',
                arguments: [
                    vscode.Uri.parse(uri),
                    { selection: new vscode.Range(risk.line, 0, risk.line, 0) }
                ]
            };
            items.push(item);
        }
        if (items.length === 0) {
            const empty = new RiskItem('No risks detected', vscode.TreeItemCollapsibleState.None);
            empty.iconPath = new vscode.ThemeIcon('shield');
            items.push(empty);
        }
        return items;
    }
}
exports.RiskAreasViewProvider = RiskAreasViewProvider;
class RiskItem extends vscode.TreeItem {
}
//# sourceMappingURL=riskAreasView.js.map