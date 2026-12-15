# RuleMint CLI (`v1.0.0`)

Zero-dependency AI agent security auditor, token-bloat profiler, and cross-agent rule compiler for **Claude Code**, **Cursor**, **OpenAI Codex**, **GitHub Copilot**, **Windsurf**, and **MCP**.

- **100% Local**: Zero network calls, zero telemetry, Node.js `>=18.0.0` only.
- **24 Deterministic Rules**: 12 Security (`SEC-001`..`SEC-012`), 6 Token Bloat (`TOK-001`..`TOK-006`), 6 Hygiene & Drift (`HYG-001`..`HYG-006`).

## Commands

```bash
# Audit current workspace (human-readable, JSON, or SARIF 2.1.0)
node cli/bin/rulemint.mjs scan .
node cli/bin/rulemint.mjs scan . --lang ko
node cli/bin/rulemint.mjs scan . --fail-on high --sarif rulemint.sarif

# Token & monthly API burn breakdown
node cli/bin/rulemint.mjs budget .

# Preview or apply safe auto-fixes (creates .rulemint-backup/ & .env.rulemint.example)
node cli/bin/rulemint.mjs fix . --dry-run
node cli/bin/rulemint.mjs fix . --write

# Initialize from 10 production presets or compile rulemint.yaml
node cli/bin/rulemint.mjs presets
node cli/bin/rulemint.mjs init nextjs-ts --out ./my-app
node cli/bin/rulemint.mjs compile rulemint.yaml --out .
```

## 한국어 빠른 사용법

```bash
# 현재 프로젝트의 CLAUDE.md, AGENTS.md, .cursor/rules, mcp.json 전수 점검
node cli/bin/rulemint.mjs scan . --lang ko

# 컨텍스트 토큰 및 월간 API 비용 추정
node cli/bin/rulemint.mjs budget .

# 비가시 유니코드/하드코딩 시크릿 자동 정리 (백업 생성)
node cli/bin/rulemint.mjs fix . --write
```
