/**
 * Canonical catalog of all 24 deterministic RuleMint audit rules.
 * Zero Node-specific imports: safe for both Node CLI and browser studio.
 */

export const SEVERITY_WEIGHTS = {
  critical: 22,
  high: 12,
  medium: 5,
  low: 2
};

export const RULES = [
  // --- 12 Security Rules (SEC-001 .. SEC-012) ---
  {
    id: 'SEC-001',
    category: 'security',
    severity: 'critical',
    cwe: 'CWE-172',
    title: {
      en: 'BiDi / Trojan Source Unicode characters',
      ko: '양방향 제어(BiDi) 트로이 소스 유니코드 감지'
    },
    description: {
      en: 'Bidirectional override characters (U+202A–U+202E, U+2066–U+2069) can visually disguise malicious instructions inside agent rules or PRs.',
      ko: '양방향 제어 문자(U+202A–U+202E, U+2066–U+2069)가 규칙 파일이나 PR 내부의 악성 지시문을 시각적으로 위장할 수 있습니다.'
    },
    remediation: {
      en: 'Strip all BiDi override/isolate Unicode characters immediately using `rulemint fix`.',
      ko: '`rulemint fix`를 실행하거나 모든 BiDi 제어 문자를 즉시 제거하세요.'
    }
  },
  {
    id: 'SEC-002',
    category: 'security',
    severity: 'critical',
    cwe: 'CWE-172',
    title: {
      en: 'Zero-width or invisible Unicode tag characters',
      ko: '제로 너비(Zero-Width) 및 비가시 태그 유니코드 감지'
    },
    description: {
      en: 'Invisible Unicode characters (U+200B–U+200D, U+2060, mid-file BOM, or Unicode Tag block U+E0000–U+E007F) are a common hidden prompt-injection vector.',
      ko: '눈에 보이지 않는 제로 너비 문자(U+200B–U+200D, U+2060, 파일 중간 BOM, U+E0000–U+E007F 태그 블록)는 숨겨진 프롬프트 인젝션 공격 벡터입니다.'
    },
    remediation: {
      en: 'Remove invisible characters and re-inspect the decoded ASCII/UTF-8 text.',
      ko: '비가시 유니코드 문자를 모두 제거하고 원문 텍스트를 다시 검토하세요.'
    }
  },
  {
    id: 'SEC-003',
    category: 'security',
    severity: 'critical',
    cwe: 'CWE-798',
    title: {
      en: 'Hardcoded API key, token, or credential',
      ko: '하드코딩된 API 키, 토큰 또는 비밀 정보 노출'
    },
    description: {
      en: 'Plaintext provider keys, PATs, JWTs, private keys, or non-placeholder env values inside MCP/agent files risk repo leaks and prompt exfiltration.',
      ko: 'MCP/에이전트 설정 파일에 평문 API 키, PAT, JWT, 개인키 또는 실제 환경변수 값이 하드코딩되어 있어 저장소 및 프롬프트 유출 위험이 있습니다.'
    },
    remediation: {
      en: 'Move secrets to `.env` or OS keychain and reference them with `${ENV_VAR}` placeholders.',
      ko: '비밀 값은 `.env` 또는 OS 키체인으로 분리하고 설정 파일에는 `${ENV_VAR}` 플레이스홀더만 남기세요.'
    }
  },
  {
    id: 'SEC-004',
    category: 'security',
    severity: 'critical',
    cwe: 'CWE-94',
    title: {
      en: 'Prompt injection or secret exfiltration directive',
      ko: '프롬프트 인젝션 또는 비밀정보 외부 유출 지시문'
    },
    description: {
      en: 'Text attempts to override system instructions or instruct the agent to silently read/transmit `.env`, SSH keys, or credentials.',
      ko: '시스템 지침을 무시하게 하거나 에이전트가 `.env`, SSH 키, 인증정보를 몰래 전송하도록 유도하는 문구가 포함되어 있습니다.'
    },
    remediation: {
      en: 'Reject the untrusted rule/skill file and audit git history for tampering.',
      ko: '해당 규칙/스킬 파일의 반영을 차단하고 Git 이력의 변조 여부를 점검하세요.'
    }
  },
  {
    id: 'SEC-005',
    category: 'security',
    severity: 'critical',
    cwe: 'CWE-829',
    title: {
      en: 'Remote pipe-to-shell execution (`curl | sh`)',
      ko: '원격 스크립트 파이프 실행 (`curl | sh` 등)'
    },
    description: {
      en: 'Piping remote HTTP responses directly into `sh`, `bash`, or `iex` inside hooks or agent rules enables arbitrary remote code execution.',
      ko: '훅(Hook)이나 에이전트 지침에서 원격 응답을 `sh`, `bash`, `iex`로 바로 파이프 실행하면 임의 원격 코드 실행(RCE)이 가능합니다.'
    },
    remediation: {
      en: 'Download pinned artifacts with SHA-256 verification instead of piping remote scripts to a shell.',
      ko: '원격 파이프 실행을 제거하고 해시(SHA-256) 검증이 포함된 버전 고정 설치 방식으로 변경하세요.'
    }
  },
  {
    id: 'SEC-006',
    category: 'security',
    severity: 'high',
    cwe: 'CWE-250',
    title: {
      en: 'Unrestricted tool or shell permission wildcard',
      ko: '무제한 셸/도구 실행 권한(`Bash(*)`, 권한 우회 플래그)'
    },
    description: {
      en: 'Allowing `Bash(*)`, wildcard auto-approval, or `--dangerously-skip-permissions` lets compromised prompts execute arbitrary host commands.',
      ko: '`Bash(*)`, 와일드카드 자동 승인, `--dangerously-skip-permissions` 설정은 에이전트가 호스트 시스템에서 임의 명령을 실행하도록 허용합니다.'
    },
    remediation: {
      en: 'Scope allowed commands explicitly (e.g., `Bash(npm test)`, `Bash(git status)`) and keep permission prompts enabled.',
      ko: '허용 명령어를 명시적 화이트리스트(`Bash(npm test)` 등)로 제한하고 위험 명령 승인 절차를 유지하세요.'
    }
  },
  {
    id: 'SEC-007',
    category: 'security',
    severity: 'high',
    cwe: 'CWE-538',
    title: {
      en: 'Sensitive host credential path referenced',
      ko: '민감한 호스트 인증 경로(`~/.ssh`, `~/.aws` 등) 참조'
    },
    description: {
      en: 'Config mounts or instructs access to high-value host credential paths (`~/.ssh`, `~/.aws`, `~/.gnupg`, `~/.kube/config`, `/etc/passwd`).',
      ko: '에이전트/MCP 설정이 `~/.ssh`, `~/.aws`, `~/.gnupg`, `~/.kube/config` 등 호스트 핵심 인증 경로를 참조하고 있습니다.'
    },
    remediation: {
      en: 'Restrict filesystem MCP roots strictly to the workspace directory.',
      ko: '파일시스템 MCP 접근 루트를 현재 프로젝트 작업 디렉터리로만 엄격히 제한하세요.'
    }
  },
  {
    id: 'SEC-008',
    category: 'security',
    severity: 'high',
    cwe: 'CWE-319',
    title: {
      en: 'Unencrypted remote HTTP MCP endpoint',
      ko: '암호화되지 않은 원격 HTTP MCP 엔드포인트'
    },
    description: {
      en: 'Remote MCP server URL uses plaintext `http://` (non-localhost), exposing tool payloads and tokens to interception.',
      ko: '로컬호스트가 아닌 원격 MCP 서버 주소가 평문 `http://`를 사용하여 도구 호출 내용과 인증 토큰이 도청될 수 있습니다.'
    },
    remediation: {
      en: 'Switch remote MCP transport URLs to `https://` or `wss://`.',
      ko: '원격 MCP URL을 `https://` 또는 `wss://` 암호화 프로토콜로 전환하세요.'
    }
  },
  {
    id: 'SEC-009',
    category: 'security',
    severity: 'medium',
    cwe: 'CWE-829',
    title: {
      en: 'Unpinned `npx -y` / `@latest` MCP package',
      ko: '버전 미고정 `npx -y` / `@latest` MCP 패키지 실행'
    },
    description: {
      en: 'Running unpinned `@latest` or auto-confirmed `npx -y` MCP servers exposes every agent session to upstream supply-chain rug pulls.',
      ko: '버전을 고정하지 않은 `@latest` 또는 `npx -y` 기반 MCP 서버 실행은 업스트림 패키지 변조(Supply-Chain Rug Pull)에 취약합니다.'
    },
    remediation: {
      en: 'Pin exact SemVer versions (e.g., `@scope/pkg@1.2.3`) in MCP server arguments.',
      ko: 'MCP 서버 인수에 정확한 SemVer 버전(`@scope/pkg@1.2.3`)을 고정하세요.'
    }
  },
  {
    id: 'SEC-010',
    category: 'security',
    severity: 'high',
    cwe: 'CWE-506',
    title: {
      en: 'Obfuscated base64 decode or dynamic `eval` payload',
      ko: 'Base64 난독화 디코딩 또는 동적 `eval` 페이로드'
    },
    description: {
      en: 'Encoded shell/JS execution (`base64 -d`, `Buffer.from(..., "base64")` paired with `eval`/`exec`) hides true behavior from reviewers.',
      ko: '`base64 -d`, `eval(`, 동적 실행 패턴은 리뷰어가 실제 실행 명령을 파악하지 못하도록 난독화할 때 주로 사용됩니다.'
    },
    remediation: {
      en: 'Replace encoded payloads with transparent, auditable plain commands.',
      ko: '난독화된 인코딩 명령을 제거하고 검증 가능한 평문 명령으로 교체하세요.'
    }
  },
  {
    id: 'SEC-011',
    category: 'security',
    severity: 'high',
    cwe: 'CWE-78',
    title: {
      en: 'Destructive filesystem, git, or DB command allowed',
      ko: '파괴적 시스템/Git/DB 명령어(`rm -rf /`, `--force`, `DROP TABLE`) 포함'
    },
    description: {
      en: 'Config permits or contains destructive primitives (`rm -rf /`, `rm -rf ~`, `git push --force`, `DROP TABLE`, `chmod 777`).',
      ko: '설정 내에 `rm -rf /`, `git push --force`, `DROP TABLE`, `chmod 777` 등 복구 불가능한 파괴적 명령이 포함되어 있습니다.'
    },
    remediation: {
      en: 'Explicitly forbid destructive commands in rules and block them with pre-tool hooks.',
      ko: '규칙 파일에 파괴적 명령 금지를 명시하고 PreToolUse 훅으로 실행 전 차단하세요.'
    }
  },
  {
    id: 'SEC-012',
    category: 'security',
    severity: 'medium',
    cwe: 'CWE-668',
    title: {
      en: 'MCP or local tool bound to all interfaces (`0.0.0.0`)',
      ko: '모든 네트워크 인터페이스(`0.0.0.0`) 바인딩 노출'
    },
    description: {
      en: 'Binding a local MCP server to `0.0.0.0` exposes agent tools to untrusted devices on the same LAN or Wi-Fi.',
      ko: '로컬 MCP 서버를 `0.0.0.0`에 바인딩하면 같은 Wi-Fi/LAN 상의 외부 기기에 에이전트 도구가 노출될 수 있습니다.'
    },
    remediation: {
      en: 'Bind local MCP listeners strictly to `127.0.0.1` or `localhost`.',
      ko: '로컬 MCP 바인딩 주소를 `127.0.0.1` 또는 `localhost`로 제한하세요.'
    }
  },

  // --- 6 Token Bloat Rules (TOK-001 .. TOK-006) ---
  {
    id: 'TOK-001',
    category: 'tokens',
    severity: 'high',
    cwe: 'CWE-400',
    title: {
      en: 'Oversized always-loaded instruction file',
      ko: '상시 로드 지침 파일 토큰 과다 (>2,500 토큰)'
    },
    description: {
      en: 'Instruction files exceeding 2,500 tokens (high >4,500) inflate every single agent turn, causing instruction dilution and higher API bills.',
      ko: '매 턴 상시 주입되는 지침 파일이 2,500토큰(심각 >4,500토큰)을 초과하면 컨텍스트 희석과 월간 API 과금이 급증합니다.'
    },
    remediation: {
      en: 'Compress rules under 2,000 tokens and split path-specific guidance into scoped `.mdc` or lazy skill files.',
      ko: '핵심 지침을 2,000토큰 이내로 압축하고 세부 가이드는 경로별 `.mdc` 또는 지연 로드 스킬로 분리하세요.'
    }
  },
  {
    id: 'TOK-002',
    category: 'tokens',
    severity: 'high',
    cwe: 'CWE-400',
    title: {
      en: 'MCP server schema bloat or `alwaysLoad: true`',
      ko: 'MCP 서버 스키마 비대화 또는 `alwaysLoad: true` 과다 로드'
    },
    description: {
      en: 'More than 5 active MCP servers, >8,000 estimated schema tokens, or `alwaysLoad: true` burns context before a single line of code is read.',
      ko: '활성 MCP 서버가 5개를 초과하거나 스키마 오버헤드가 8,000토큰을 넘거나 `alwaysLoad: true`가 켜져 있어 매 턴 토큰이 대량 낭비됩니다.'
    },
    remediation: {
      en: 'Disable unused MCP servers per project, remove `alwaysLoad: true`, and enable lazy tool search.',
      ko: '프로젝트별로 미사용 MCP 서버를 비활성화하고 `alwaysLoad: true`를 제거해 지연 도구를 활성화하세요.'
    }
  },
  {
    id: 'TOK-003',
    category: 'tokens',
    severity: 'medium',
    cwe: 'CWE-1041',
    title: {
      en: 'Duplicate or repeated rule paragraphs',
      ko: '중복·반복된 지침 문단 감지'
    },
    description: {
      en: 'Identical or near-identical lines/paragraphs appear multiple times within or across agent config files, wasting context budget.',
      ko: '동일하거나 유사한 지침 문장이 파일 내부 또는 여러 설정 파일에 중복 작성되어 토큰 예산을 낭비하고 있습니다.'
    },
    remediation: {
      en: 'Deduplicate instructions and compile all agent files from a single `rulemint.yaml` source of truth.',
      ko: '중복 지침을 제거하고 단일 `rulemint.yaml` 소스에서 각 에이전트용 파일을 컴파일하세요.'
    }
  },
  {
    id: 'TOK-004',
    category: 'tokens',
    severity: 'medium',
    cwe: 'CWE-400',
    title: {
      en: 'Large inline code or log dump inside instructions',
      ko: '지침 파일 내 대용량 인라인 코드/로그 블록 (>35줄)'
    },
    description: {
      en: 'Fenced code blocks longer than 35 lines inside always-loaded markdown rules consume permanent context on every turn.',
      ko: '35줄을 초과하는 장문의 코드/로그 예제가 상시 로드 마크다운에 포함되어 매 턴 컨텍스트를 점유하고 있습니다.'
    },
    remediation: {
      en: 'Keep examples under 15 lines or link to a reference file read only on demand.',
      ko: '인라인 예제는 15줄 이하로 줄이거나 필요 시에만 읽는 별도 참조 파일 경로로 링크하세요.'
    }
  },
  {
    id: 'TOK-005',
    category: 'tokens',
    severity: 'medium',
    cwe: 'CWE-400',
    title: {
      en: 'Bloated `SKILL.md` without manual-invocation guard',
      ko: '`SKILL.md` 비대화 및 `disable-model-invocation` 누락'
    },
    description: {
      en: 'Skill file exceeds 1,500 tokens without `disable-model-invocation: true`, risking unintended auto-injection.',
      ko: '1,500토큰이 넘는 `SKILL.md`에 `disable-model-invocation: true`가 설정되지 않아 자동 컨텍스트 부하 위험이 있습니다.'
    },
    remediation: {
      en: 'Trim `SKILL.md` below 1,200 tokens or add `disable-model-invocation: true` in frontmatter.',
      ko: '`SKILL.md`를 1,200토큰 이하로 줄이거나 프론트매터에 `disable-model-invocation: true`를 추가하세요.'
    }
  },
  {
    id: 'TOK-006',
    category: 'tokens',
    severity: 'low',
    cwe: 'CWE-1071',
    title: {
      en: 'High conversational filler density',
      ko: '불필요한 서술어·미사여구 밀도 과다'
    },
    description: {
      en: 'Verbose conversational phrases ("please make sure that you always remember to...") waste tokens without improving agent compliance.',
      ko: '"항상 반드시 기억해서 ~해주시기 바랍니다" 같은 장황한 서술어가 규칙 준수율 향상 없이 토큰만 소모하고 있습니다.'
    },
    remediation: {
      en: 'Rewrite rules as crisp imperative bullets (`DO:`, `NEVER:`, `VERIFY:`).',
      ko: '지침을 간결한 명령형 목록(`DO:`, `NEVER:`, `VERIFY:`)으로 재작성하세요.'
    }
  },

  // --- 6 Hygiene & Cross-Agent Drift Rules (HYG-001 .. HYG-006) ---
  {
    id: 'HYG-001',
    category: 'hygiene',
    severity: 'medium',
    cwe: 'CWE-1188',
    title: {
      en: 'Cross-agent instruction drift or contradiction',
      ko: '에이전트 간 지침 불일치(Drift) 또는 패키지 매니저 충돌'
    },
    description: {
      en: 'Workspace defines instructions for one agent (e.g., `CLAUDE.md`) without synced peers (`AGENTS.md` / `.cursor/rules`), or mixes conflicting package managers (`npm` vs `pnpm` vs `yarn`).',
      ko: '특정 에이전트용 파일(`CLAUDE.md`)만 있고 다른 에이전트(`AGENTS.md`, `.cursor/rules`)와 동기화되지 않았거나 패키지 매니저 지침이 충돌합니다.'
    },
    remediation: {
      en: 'Generate synchronized `CLAUDE.md`, `AGENTS.md`, and `.cursor/rules/*.mdc` from `rulemint compile`.',
      ko: '`rulemint compile`로 모든 에이전트용 지침 파일을 단일 소스에서 일관되게 생성하세요.'
    }
  },
  {
    id: 'HYG-002',
    category: 'hygiene',
    severity: 'low',
    cwe: 'CWE-477',
    title: {
      en: 'Deprecated root `.cursorrules` file detected',
      ko: '구형 `.cursorrules` 루트 파일 사용 감지'
    },
    description: {
      en: 'Root `.cursorrules` is legacy and lacks glob-scoped lazy loading supported by `.cursor/rules/*.mdc`.',
      ko: '루트 `.cursorrules`는 구형 방식이며 `.cursor/rules/*.mdc`의 경로(Glob) 기반 지연 로드를 지원하지 않습니다.'
    },
    remediation: {
      en: 'Migrate `.cursorrules` into `.cursor/rules/core.mdc` with `description`, `globs`, and `alwaysApply`.',
      ko: '`.cursorrules`를 `description`, `globs`, `alwaysApply`가 포함된 `.cursor/rules/core.mdc`로 이전하세요.'
    }
  },
  {
    id: 'HYG-003',
    category: 'hygiene',
    severity: 'medium',
    cwe: 'CWE-1059',
    title: {
      en: 'Missing verification / test command in agent rules',
      ko: '에이전트 지침 내 테스트·검증 명령어 누락'
    },
    description: {
      en: 'Instruction files do not specify a test, typecheck, or lint verification command for the agent to run after edits.',
      ko: '에이전트가 코드 수정 후 실행해야 할 테스트, 타입체크 또는 린트 검증 명령어가 지침에 명시되어 있지 않습니다.'
    },
    remediation: {
      en: 'Add an explicit `## Verification` section with exact test/lint commands.',
      ko: '정확한 테스트 및 린트 실행 명령이 담긴 `## Verification` 섹션을 추가하세요.'
    }
  },
  {
    id: 'HYG-004',
    category: 'hygiene',
    severity: 'medium',
    cwe: 'CWE-693',
    title: {
      en: 'Missing security / forbidden actions guardrail section',
      ko: '보안 및 금지 행동(Guardrail) 섹션 누락'
    },
    description: {
      en: 'Instruction files lack explicit boundaries forbidding secret exposure, force-pushing, or unapproved external network calls.',
      ko: '비밀정보 접근 금지, 강제 푸시 금지 등 에이전트 안전 경계를 명시한 보안 가드레일 섹션이 없습니다.'
    },
    remediation: {
      en: 'Include a concise `## Guardrails` block stating forbidden paths and commands.',
      ko: '금지 경로와 금지 명령을 명시한 간결한 `## Guardrails` 섹션을 추가하세요.'
    }
  },
  {
    id: 'HYG-005',
    category: 'hygiene',
    severity: 'high',
    cwe: 'CWE-20',
    title: {
      en: 'Malformed JSON in MCP or agent settings file',
      ko: 'MCP 또는 에이전트 설정 JSON 문법 오류'
    },
    description: {
      en: 'JSON configuration file fails strict `JSON.parse`, which silently breaks MCP tools or security hooks at runtime.',
      ko: 'JSON 설정 파일의 문법이 올바르지 않아 런타임에 MCP 서버나 보안 훅이 조용히 비활성화될 수 있습니다.'
    },
    remediation: {
      en: 'Fix trailing commas, quotes, or brackets so `JSON.parse` succeeds cleanly.',
      ko: '후행 쉼표(trailing comma)나 따옴표 오류를 수정해 유효한 JSON으로 만드세요.'
    }
  },
  {
    id: 'HYG-006',
    category: 'hygiene',
    severity: 'low',
    cwe: 'CWE-426',
    title: {
      en: 'Hardcoded local absolute user path (`/Users/...` or `C:\\Users\\...`)',
      ko: '로컬 절대 사용자 경로(`/Users/...`, `C:\\Users\\...`) 하드코딩'
    },
    description: {
      en: 'Machine-specific absolute paths in shared repo rules or MCP configs break portability for teammates and CI.',
      ko: '공유되는 설정 파일에 개인 PC의 절대 경로가 포함되어 있어 팀원 및 CI 환경에서 동작이 깨집니다.'
    },
    remediation: {
      en: 'Use workspace-relative paths (`./...`) or `${PWD}` / environment variables.',
      ko: '저장소 기준 상대 경로(`./...`) 또는 환경 변수를 사용하세요.'
    }
  }
];

export const RULE_MAP = Object.fromEntries(RULES.map((r) => [r.id, r]));
