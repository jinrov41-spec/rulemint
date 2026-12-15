# RuleMint — AI Agent Security Auditor, Token Profiler & Rule Compiler

**100% browser-local (`Content-Security-Policy: connect-src 'none'`) & zero-dependency Node.js `>=18.0.0` ESM.**

Audit `CLAUDE.md`, `AGENTS.md`, `.cursor/rules/*.mdc`, `.cursorrules`, `SKILL.md`, `settings.json`, and `mcp.json` across **24 deterministic rules** (12 Security · 6 Token Bloat · 6 Cross-Agent Hygiene), estimate monthly API input burn, preview auto-fixes, and compile a single `rulemint.yaml` spec across 6 AI coding tools.

## Live Browser-Local Studio (Zero Data Egress)
- GitHub Pages: `https://jinrov41-spec.github.io/rulemint/`
- Deploy on Vercel in 1 click: [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/jinrov41-spec/rulemint)

Open DevTools → **Network** tab while scanning or dropping local files: **0 outbound requests**.

## Quick CLI Usage (Node 18+)

```bash
git clone https://github.com/jinrov41-spec/rulemint.git
cd rulemint

# Audit current workspace (EN / KO / JSON / SARIF 2.1.0)
node cli/bin/rulemint.mjs scan .
node cli/bin/rulemint.mjs scan . --lang ko
node cli/bin/rulemint.mjs scan . --fail-on high --sarif rulemint.sarif

# Estimate context token & monthly API cost
node cli/bin/rulemint.mjs budget .

# Run full test suite
node --test tests/unit.test.mjs tests/cli-integration.test.mjs
```

## Pro & Team Commercial Kits
Need automated `PreToolUse` runtime safety hooks (`block-destructive-bash`, `block-secret-exfil`, `protect-sensitive-paths`, `enforce-context-budget`), all 10 production stack YAML specs, org MCP policy enforcement (`rulemint.policy.json`), and GitHub Actions SARIF CI gates? See the **Pro & Team** section inside the live studio.
