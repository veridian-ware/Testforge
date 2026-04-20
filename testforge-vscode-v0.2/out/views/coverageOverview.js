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
exports.CoverageOverviewProvider = void 0;
const vscode = __importStar(require("vscode"));
class CoverageOverviewProvider {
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
    getChildren(element) {
        if (!element) {
            return this.getFileItems();
        }
        return this.getFunctionItems(element.uri);
    }
    getFileItems() {
        const items = [];
        for (const [uri, result] of this.analyses) {
            const score = result.coverageScore;
            const icon = score >= 80 ? '🟢' : score >= 50 ? '🟡' : '🔴';
            const item = new CoverageItem(`${icon} ${result.fileName} — ${score}%`, vscode.TreeItemCollapsibleState.Collapsed);
            item.uri = uri;
            item.description = `${result.stats.testedFunctions}/${result.stats.totalFunctions} functions`;
            item.tooltip = `Coverage: ${score}% | Risks: ${result.risks.length}`;
            items.push(item);
        }
        if (items.length === 0) {
            const empty = new CoverageItem('Run "TestForge: Analyze" to see coverage', vscode.TreeItemCollapsibleState.None);
            empty.iconPath = new vscode.ThemeIcon('info');
            items.push(empty);
        }
        return items;
    }
    getFunctionItems(uri) {
        const result = this.analyses.get(uri);
        if (!result)
            return [];
        return result.functions.map(fn => {
            const icon = fn.hasCoverage ? '$(check)' : '$(x)';
            const complexity = fn.complexity > 5 ? ` ⚡${fn.complexity}` : '';
            const item = new CoverageItem(`${fn.hasCoverage ? '✅' : '❌'} ${fn.name}${complexity}`, vscode.TreeItemCollapsibleState.None);
            item.description = `${fn.type}${fn.isExported ? ' • exported' : ''}${fn.isAsync ? ' • async' : ''}`;
            item.tooltip = `Complexity: ${fn.complexity} | Priority: ${fn.priority}`;
            if (!fn.hasCoverage) {
                item.command = {
                    command: 'testforge.generateTests',
                    title: 'Generate Test',
                    arguments: [fn]
                };
            }
            return item;
        });
    }
}
exports.CoverageOverviewProvider = CoverageOverviewProvider;
class CoverageItem extends vscode.TreeItem {
    uri;
}
//# sourceMappingURL=coverageOverview.js.map