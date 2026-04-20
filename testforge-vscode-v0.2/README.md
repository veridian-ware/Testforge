# ⚗️ TestForge — AI Test Coverage Analyzer

**Analyze test coverage, detect gaps, and get smart suggestions for JavaScript/TypeScript and Python projects — right inside VS Code.**

TestForge analyzes your source code statically, finds corresponding test files, identifies untested functions, and generates actionable test suggestions prioritized by risk and complexity.

---

## Features

### 📊 Coverage Analysis
- Scans source files for functions, methods, and classes
- Matches them against existing test files automatically
- Shows inline coverage indicators in the gutter
- Calculates per-file and workspace-wide coverage scores

### 💡 Smart Test Suggestions
- Generates test skeletons for untested functions
- Prioritizes by: complexity, export status, async patterns
- Suggests edge-case tests for complex functions
- Suggests error-handling tests for async functions
- Estimates effort level (trivial / small / medium / large)

### 🔴 Risk Detection
- Flags untested exported functions (public API surface)
- Warns about high cyclomatic complexity
- Detects side effects (file I/O, network, DB) that need mocking
- Categorizes risks: untested, complex, side-effect, error-prone

### 📈 Dashboard
- Visual coverage ring chart
- File-by-file coverage table
- Top suggestions ranked by priority
- Risk summary with severity indicators

---

## Commands

| Command | Description |
|---------|-------------|
| `TestForge: Analyze Current File` | Analyze the active file's coverage |
| `TestForge: Analyze Workspace` | Scan all JS/TS/Python files in workspace |
| `TestForge: Generate Missing Tests` | Create test file with suggestions |
| `TestForge: Open Dashboard` | Open the visual coverage dashboard |

---

## Supported Languages

| Language | Test Patterns Detected |
|----------|----------------------|
| JavaScript / TypeScript | `*.test.js`, `*.spec.ts`, `__tests__/` |
| Python | `test_*.py`, `*_test.py`, `tests/` |

---

## Configuration

| Setting | Default | Description |
|---------|---------|-------------|
| `testforge.autoAnalyze` | `true` | Auto-analyze on file save |
| `testforge.minCoverageThreshold` | `80` | Minimum coverage % target |
| `testforge.testPatterns` | (see below) | Glob patterns for test files |

---

## How It Works

1. **Parse** — Extracts functions, methods, classes via regex-based static analysis
2. **Match** — Finds corresponding test files by naming convention
3. **Analyze** — Checks which functions appear in test files (imports, describe blocks, assertions)
4. **Score** — Calculates coverage %, cyclomatic complexity, risk priority
5. **Suggest** — Generates test skeletons prioritized by impact

> **Note:** This is static analysis, not runtime coverage. For runtime coverage, pair with `jest --coverage`, `pytest-cov`, or `c8`.

---

## Installation

```bash
# Clone and build
git clone <repo-url>
cd testforge-vscode
npm install
npm run compile

# Package as .vsix
npx vsce package

# Install in VS Code
code --install-extension testforge-0.1.0.vsix
```

---

## Roadmap

- [ ] Integration with runtime coverage tools (Jest, pytest-cov)
- [ ] AI-powered test generation via LLM API
- [ ] Mutation testing integration
- [ ] GitHub Action for CI/CD coverage gates
- [ ] Team coverage trends over time
- [ ] Support for Go, Rust, Java

---

## License

MIT
