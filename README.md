# RuleMint — AI Agent Security Auditor, Token Profiler & Rule Compiler

**100% browser-local Workbench (`Content-Security-Policy: connect-src 'none'`) & zero-dependency Node.js `>=18.0.0` ESM CLI.**

Audit `CLAUDE.md`, `AGENTS.md`, `.cursor/rules/*.mdc`, `.cursorrules`, `SKILL.md`, `settings.json`, and `mcp.json` across **24 deterministic rules** (12 Security · 6 Token Bloat · 6 Cross-Agent Hygiene), estimate monthly API input spend from built-in MCP schema profiles, preview auto-fixes, and compile a single `rulemint.yaml` spec across 6 AI coding tools.

## Live Browser-Local Studio (Zero Audit-Input Egress)
- Live Workbench: `https://rulemint.vercel.app/`
- Mirror (GitHub Pages): `https://jinrov41-spec.github.io/rulemint/`
- Deploy on Vercel in 1 click: [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/jinrov41-spec/rulemint)

Open DevTools → **Network** tab while scanning or dropping local files: the Workbench processes audit inputs strictly in browser memory with **0 outbound audit-input requests** (`connect-src 'none'`; optional Team GitHub Actions SARIF CI is user-enabled).

## Quick CLI Usage (Node 18+)

```bash
git clone https://github.com/jinrov41-spec/rulemint.git
cd rulemint

# Audit current workspace (EN / KO / JSON / SARIF 2.1.0)
node cli/bin/rulemint.mjs scan .
node cli/bin/rulemint.mjs scan . --lang ko
node cli/bin/rulemint.mjs scan . --ci --fail-on high --sarif rulemint.sarif

# Estimate context token & monthly API cost (profile-based estimates)
node cli/bin/rulemint.mjs budget .

# Verify runtime setup
node cli/bin/rulemint.mjs doctor .

# Run full test suite
node --test tests/*.test.mjs
```

## Open-Core vs Pro & Team Kits
- **Open-Core (Free)**: Browser-local Workbench + CLI (`scan`, `budget`, `fix`, `compile`, `doctor`, `init`, `presets`).
- **Pro & Team Commercial Kits (`v1.0.1`)**: Ready-to-deploy **4 fail-closed runtime safety hooks** (`3 PreToolUse` + `1 UserPromptSubmit` — `block-destructive-bash`, `block-secret-exfil`, `protect-sensitive-paths`, `enforce-context-budget` as a pattern-based defense-in-depth layer, not a full OS sandbox), `settings.hardened.json`, staged Git `pre-commit` script, all 10 production stack YAML specs, Team org MCP identity policy (`rulemint.policy.json`), optional GitHub Actions SARIF CI workflow (enforces PR checks when configured with GitHub branch protection), commercial team licensing, and priority support.
