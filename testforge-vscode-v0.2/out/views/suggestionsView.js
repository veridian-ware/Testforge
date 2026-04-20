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
exports.SuggestionsViewProvider = void 0;
const vscode = __importStar(require("vscode"));
class SuggestionsViewProvider {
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
        const priorityEmoji = { critical: '🔴', high: '🟠', medium: '🟡', low: '🟢' };
        const typeEmoji = { missing: '❓', incomplete: '⚠️', 'edge-case': '🔲', 'error-handling': '💥', integration: '🔗' };
        const allSuggestions = [];
        for (const [, result] of this.analyses) {
            for (const s of result.suggestions) {
                allSuggestions.push({ suggestion: s, file: result.fileName });
            }
        }
        // Sort by priority
        const order = { critical: 0, high: 1, medium: 2, low: 3 };
        allSuggestions.sort((a, b) => order[a.suggestion.priority] - order[b.suggestion.priority]);
        for (const { suggestion: s, file } of allSuggestions) {
            const emoji = priorityEmoji[s.priority];
            const typeIcon = typeEmoji[s.type];
            const item = new SuggestionItem(`${emoji} ${typeIcon} ${s.functionName}`, vscode.TreeItemCollapsibleState.None);
            item.description = `${file} L${s.line + 1} • ${s.effort}`;
            item.tooltip = new vscode.MarkdownString(`**${s.description}**\n\n` +
                `Priority: ${s.priority} | Effort: ${s.effort}\n\n` +
                '```\n' + s.suggestedTest + '\n```');
            items.push(item);
        }
        if (items.length === 0) {
            const empty = new SuggestionItem('No suggestions yet', vscode.TreeItemCollapsibleState.None);
            empty.iconPath = new vscode.ThemeIcon('check-all');
            items.push(empty);
        }
        return items;
    }
}
exports.SuggestionsViewProvider = SuggestionsViewProvider;
class SuggestionItem extends vscode.TreeItem {
}
//# sourceMappingURL=suggestionsView.js.map