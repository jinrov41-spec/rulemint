/**
 * 10 Production Stack Presets for RuleMint Compiler & CLI `init`.
 * Pure ESM: zero Node-only imports.
 */

export const STACK_PRESETS = [
  {
    id: 'nextjs-ts',
    name: { en: 'Next.js 15/16 + TypeScript App Router', ko: 'Next.js + TypeScript 풀스택' },
    yaml: `project: Next.js App
stack: Next.js App Router + TypeScript + Tailwind
packageManager: pnpm
cursorGlobs: "src/**/*.{ts,tsx}"
architecture:
  - Server Components by default; add "use client" only for interactive leaf components.
  - Validate every Server Action and Route Handler input with Zod at the boundary.
  - Keep database queries inside src/lib/db/ with explicit column projections.
conventions:
  - Strict TypeScript; never use \`any\` or suppress lint rules without a comment.
  - Use next/image and semantic HTML buttons/links for interactive controls.
verify:
  - pnpm typecheck
  - pnpm lint
  - pnpm test
guardrails:
  - NEVER commit .env.local or expose server-only secrets to NEXT_PUBLIC_* vars.
  - NEVER run rm -rf /, git push --force, or unpinned curl | sh scripts.
mcp:
  - name: context7
    command: npx
    args: ["@upstash/context7-mcp@1.0.26"]
`
  },
  {
    id: 'fastapi-python',
    name: { en: 'FastAPI + Python 3.12 Backend', ko: 'FastAPI + Python 3.12 백엔드' },
    yaml: `project: FastAPI Service
stack: Python 3.12 + FastAPI + Pydantic v2 + SQLAlchemy
packageManager: uv
cursorGlobs: "app/**/*.py"
architecture:
  - Separate HTTP routers (app/api), business services (app/services), and repositories (app/db).
  - Use Pydantic v2 BaseModel schemas for all request/response contracts.
conventions:
  - Full type annotations on all public functions; async endpoints must not call blocking I/O.
  - Raise domain exceptions mapped cleanly in FastAPI exception handlers.
verify:
  - uv run ruff check .
  - uv run mypy app
  - uv run pytest -q
guardrails:
  - NEVER log Authorization headers, JWTs, or database DSNs.
  - NEVER execute raw f-string SQL queries; always use bound parameters.
mcp:
  - name: postgres
    command: npx
    args: ["@modelcontextprotocol/server-postgres@0.6.2", "\${DATABASE_URL}"]
    envVars: ["DATABASE_URL"]
`
  },
  {
    id: 'node-api',
    name: { en: 'Node.js ESM REST/Webhook API', ko: 'Node.js ESM API 서버' },
    yaml: `project: Node ESM API
stack: Node.js 22+ ESM + Fastify/Express + PostgreSQL
packageManager: npm
cursorGlobs: "src/**/*.{js,mjs,ts}"
architecture:
  - Keep HTTP transport thin; isolate domain logic in pure modules for unit testing.
  - Verify webhook HMAC signatures with crypto.timingSafeEqual before parsing payloads.
conventions:
  - Prefer node:test and strict ESM imports with explicit file extensions.
  - Enforce request timeouts and bounded payload sizes on all routes.
verify:
  - npm run lint
  - npm test
guardrails:
  - NEVER hardcode API tokens or disable TLS certificate verification.
  - NEVER pass unvalidated user input to child_process or eval.
mcp:
  - name: github
    command: npx
    args: ["@modelcontextprotocol/server-github@2025.4.8"]
    envVars: ["GITHUB_PERSONAL_ACCESS_TOKEN"]
`
  },
  {
    id: 'flutter-mobile',
    name: { en: 'Flutter Cross-Platform App', ko: 'Flutter 크로스플랫폼 앱' },
    yaml: `project: Flutter App
stack: Flutter 3.x + Dart 3 + Riverpod
packageManager: flutter
cursorGlobs: "lib/**/*.dart"
architecture:
  - Follow layered separation: ui/, domain/, and data/ repositories.
  - Keep widgets small and const-constructible where possible.
conventions:
  - Use Semantics labels and >=48dp tap targets for accessibility.
  - Never block the UI isolate with synchronous file or JSON parsing on large payloads.
verify:
  - dart analyze
  - flutter test
guardrails:
  - NEVER commit google-services.json, keystores, or signing passwords.
  - NEVER store sensitive tokens in plain SharedPreferences; use secure storage.
mcp:
  - name: context7
    command: npx
    args: ["@upstash/context7-mcp@1.0.26"]
`
  },
  {
    id: 'go-microservice',
    name: { en: 'Go Microservice + Clean Ports', ko: 'Go 마이크로서비스' },
    yaml: `project: Go Service
stack: Go 1.24 + net/http + sqlc
packageManager: go
cursorGlobs: "**/*.go"
architecture:
  - Keep packages cohesive under internal/ with explicit interfaces at consumer boundaries.
  - Propagate context.Context across all DB, HTTP, and RPC calls with deadlines.
conventions:
  - Wrap errors with %w for actionable context; never ignore returned errors.
  - Keep concurrency bounded with errgroup or worker pools.
verify:
  - go vet ./...
  - go test -race ./...
guardrails:
  - NEVER bind production admin endpoints to 0.0.0.0 without authentication.
  - NEVER embed private keys or cloud credentials in Go source or Dockerfiles.
mcp:
  - name: postgres
    command: npx
    args: ["@modelcontextprotocol/server-postgres@0.6.2", "\${DATABASE_URL}"]
    envVars: ["DATABASE_URL"]
`
  },
  {
    id: 'rust-systems',
    name: { en: 'Rust CLI / Systems Service', ko: 'Rust CLI / 시스템 서비스' },
    yaml: `project: Rust Service
stack: Rust + Tokio + Axum / Clap
packageManager: cargo
cursorGlobs: "src/**/*.rs"
architecture:
  - Keep core domain types zero-copy and pure; isolate I/O in adapters.
  - Use thiserror for library errors and anyhow only at binary boundaries.
conventions:
  - Avoid unwrap() or expect() in production paths; propagate Result cleanly.
  - Document any unsafe block with a SAFETY invariant comment.
verify:
  - cargo clippy --all-targets -- -D warnings
  - cargo test
guardrails:
  - NEVER disable TLS verification or expose raw filesystem paths outside root.
  - NEVER run destructive shell commands or unpinned remote installers.
mcp:
  - name: filesystem
    command: npx
    args: ["@modelcontextprotocol/server-filesystem@2025.3.28", "./src"]
`
  },
  {
    id: 'react-vite-spa',
    name: { en: 'React + Vite Client SPA', ko: 'React + Vite 프론트엔드' },
    yaml: `project: Vite React App
stack: React 19 + TypeScript + Vite
packageManager: pnpm
cursorGlobs: "src/**/*.{ts,tsx,css}"
architecture:
  - Colocate feature components, hooks, and tests under src/features/<name>/.
  - Derive state instead of duplicating props into useEffect + useState.
conventions:
  - Support light/dark color-scheme, keyboard focus rings, and semantic native dialogs.
  - Lazy-load heavy routes and charts to protect Core Web Vitals.
verify:
  - pnpm typecheck
  - pnpm test
  - pnpm build
guardrails:
  - NEVER embed private API keys in VITE_* environment variables.
  - NEVER inject unsanitized HTML via dangerouslySetInnerHTML.
mcp:
  - name: playwright
    command: npx
    args: ["@playwright/mcp@0.0.28"]
`
  },
  {
    id: 'indie-saas-polar',
    name: { en: 'Indie SaaS (Next.js + Polar + Supabase)', ko: '1인 SaaS (Next.js + Polar + Supabase)' },
    yaml: `project: Indie SaaS
stack: Next.js + Supabase + Polar.sh Billing
packageManager: pnpm
cursorGlobs: "src/**/*.{ts,tsx}"
architecture:
  - Verify Polar webhook signatures before granting or revoking entitlements.
  - Enforce Supabase Row-Level Security (RLS) on every user-owned table.
conventions:
  - Keep landing, checkout, and dashboard free of client-side entitlement spoofing.
  - Log billing state transitions with idempotent event IDs.
verify:
  - pnpm typecheck
  - pnpm test
guardrails:
  - NEVER expose SUPABASE_SERVICE_ROLE_KEY or POLAR_WEBHOOK_SECRET to the browser.
  - NEVER bypass auth checks or commit .env files.
mcp:
  - name: polar
    command: npx
    args: ["@polar-sh/mcp@0.4.0"]
    envVars: ["POLAR_ACCESS_TOKEN"]
`
  },
  {
    id: 'mcp-server-dev',
    name: { en: 'MCP Server Builder Kit', ko: 'MCP 서버 개발 표준' },
    yaml: `project: Custom MCP Server
stack: TypeScript + @modelcontextprotocol/sdk + Zod
packageManager: npm
cursorGlobs: "src/**/*.ts"
architecture:
  - Keep tool schemas minimal and concise to avoid polluting client context windows.
  - Validate every tool argument strictly with Zod and return structured error text.
conventions:
  - Bind local HTTP/SSE transports strictly to 127.0.0.1 with explicit origin checks.
  - Never log sensitive tool arguments or env tokens to stdout (breaks stdio transport).
verify:
  - npm run typecheck
  - npm test
guardrails:
  - NEVER execute shell commands built from raw unescaped tool parameters.
  - NEVER read files outside explicitly allowlisted workspace roots.
mcp:
  - name: context7
    command: npx
    args: ["@upstash/context7-mcp@1.0.26"]
`
  },
  {
    id: 'enterprise-monorepo',
    name: { en: 'Enterprise Monorepo (Turborepo + CI Gate)', ko: '엔터프라이즈 모노레포' },
    yaml: `project: Enterprise Monorepo
stack: Turborepo + pnpm Workspaces + TypeScript
packageManager: pnpm
cursorGlobs: "packages/**/*.{ts,tsx}"
architecture:
  - Respect package dependency boundaries; cross-app code must live in packages/*.
  - Keep root CLAUDE.md/AGENTS.md under 1,500 tokens; scope app rules inside apps/*/.cursor/rules/.
conventions:
  - Run affected workspace tests and typechecks before opening any PR.
  - Use workspace:* protocol for internal package references.
verify:
  - pnpm turbo typecheck
  - pnpm turbo test
guardrails:
  - NEVER introduce unapproved MCP servers or hardcoded personal paths (/Users/*).
  - NEVER disable ESLint/TypeScript strict checks or commit credentials.
mcp:
  - name: github
    command: npx
    args: ["@modelcontextprotocol/server-github@2025.4.8"]
    envVars: ["GITHUB_PERSONAL_ACCESS_TOKEN"]
`
  }
];
