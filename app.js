import { analyzeWorkspace } from './core/scanner.mjs';
import { autoFixWorkspace } from './core/fixer.mjs';
import { compileRuleMintSpec } from './core/compiler.mjs';
import { toSarif } from './core/sarif.mjs';
import { STACK_PRESETS } from './core/presets.mjs';
import { DEMO_SAMPLES } from './core/samples.mjs';
import { estimateMonthlyCost } from './core/tokenizer.mjs';

/**
 * Centralized checkout URLs. Leave empty ('') until Polar / Gumroad / CTEE listings are published;
 * when empty, clicking opens an informative native <dialog> with direct order/inquiry links.
 */
export const CHECKOUT_CONFIG = {
  'pro-global': {
    url: 'https://buy.polar.sh/polar_cl_TAiGl1iyh3KDb6RQVGkYtyej4wR8kfI8Dukcc43RJx3',
    title: { en: 'RuleMint Pro — Global ($39 Early Launch)', ko: 'RuleMint Pro — 글로벌 ($39 얼리버드)' },
    price: '$39 USD (reg. $49)',
    archive: 'RuleMint_Pro_v1.0.1.zip',
    platform: 'Polar.sh / Gumroad (Instant Digital Download + VAT Receipt)'
  },
  'pro-korea': {
    url: 'https://ctee.kr/item/store/125200',
    title: { en: 'RuleMint Pro — Korea (₩49,000)', ko: 'RuleMint Pro — 국내 카드결제 (₩49,000)' },
    price: '₩49,000 KRW (정가 ₩69,000)',
    archive: 'RuleMint_Pro_v1.0.1.zip',
    platform: '크티 (CTEE) 비사업자/카드결제 · 카드 매출전표 즉시 발급'
  },
  'pass-recurring': {
    url: 'https://buy.polar.sh/polar_cl_bZQfZ1XL9wblpZHK3vPBySfRVJgnJ0XQfAnEW16ITix',
    title: { en: 'RuleMint Policy & Signature Pass (US$9/month)', ko: 'RuleMint 정책 업데이트 패스 (US$9/월)' },
    price: 'US$9/month',
    archive: 'Monthly MCP Signatures, Model Benchmarks & Stack Presets',
    platform: 'Polar.sh Subscription'
  },
  'team-global': {
    url: 'https://buy.polar.sh/polar_cl_nmzaPgdQc0LLTVxiWMuVBFameU1zq9sUb5aSh19qw8r',
    title: { en: 'RuleMint Team & Agency — Global ($129 · 15 Seats)', ko: 'RuleMint Team & 에이전시 — 글로벌 ($129 · 15석)' },
    price: '$129 USD (reg. $169)',
    archive: 'RuleMint_Team_v1.0.1.zip',
    platform: 'Polar.sh (15 Seats + Org Policy + SARIF CI + Client Rights)'
  },
  'team-korea': {
    url: 'https://ctee.kr/item/store/125204',
    title: { en: 'RuleMint Team & Agency — Korea (₩149,000 · 15 Seats)', ko: 'RuleMint Team & 에이전시 — 국내 (₩149,000 · 15석)' },
    price: '₩149,000 KRW (정가 ₩199,000)',
    archive: 'RuleMint_Team_v1.0.1.zip',
    platform: '크티 (CTEE) 카드결제 · 15인 팀 + 클라이언트 납품권 포함'
  }
};

const I18N = {
  en: {
    skipToStudio: 'Skip to workbench',
    navStudio: 'Workbench',
    navCaps: 'Capabilities',
    navPricing: 'Pricing',
    navFaq: 'FAQ',
    heroEyebrow: "Browser-local static engine · CSP connect-src 'none'",
    heroTitle: 'Detect leaked secrets in AI agent rules & trim estimated MCP token overhead.',
    heroSub: 'Static security & token auditor for CLAUDE.md, AGENTS.md, .cursor/rules, SKILL.md, and mcp.json. The Web Workbench processes inputs strictly inside browser memory—your audit inputs are never sent to a server.',
    ctaTryFree: 'Open Workbench',
    ctaGetPro: 'Pro & Team Kits',
    copyLabel: 'Copy',
    m1Label: 'Deterministic Rules',
    m1Sub: '12 Sec · 6 Tok · 6 Drift',
    m2Label: 'Synced Targets',
    m3Label: 'Runtime Deps',
    m4Label: 'Network Egress',
    studioTitle: 'RuleMint Local Workbench',
    studioSub: 'Choose a sample or open local config files. After editing, run the scan again.',
    sampleGroup: 'Demo samples',
    workspaceFilesLabel: 'Workspace files',
    resultsViewsLabel: 'Results views',
    findingsFilterLabel: 'Filter diagnostics',
    fixedFilesLabel: 'Fixed output files',
    compiledFilesLabel: 'Compiled target files',
    scanStale: 'Changes not scanned',
    sampleBloated: 'Bloated Indie',
    samplePoisoned: 'Poisoned PR',
    sampleHardened: 'Hardened 100',
    uploadBtn: 'Open local files',
    addFileBtn: '+ File',
    runAuditBtn: 'Re-scan',
    editorLabel: 'Active file content editor',
    tabAudit: 'Audit',
    tabFix: 'Auto-Fix',
    tabCompile: 'Compiler',
    tabExport: 'Export',
    scoreLabel: 'Security & Context Health',
    auditProHint: 'Want runtime hooks or pre-commit checks in your project?',
    auditProLink: 'See what’s in Pro',
    turnsLabel: 'Turns/day',
    modelLabel: 'Model',
    findingsHeading: 'Diagnostics',
    filterAll: 'All',
    filterSecurity: 'Security',
    filterTokens: 'Tokens',
    filterHygiene: 'Hygiene',
    fixIntro: 'Strips invisible Unicode, replaces hardcoded secrets with ${VAR} placeholders + .env.rulemint.example template, and tightens wildcards.',
    applyFixBtn: 'Apply to Workbench',
    presetSelectLabel: 'Stack preset',
    compileBtn: 'Compile',
    yamlLabel: 'Source Spec (rulemint.yaml)',
    exportIntro: 'Export audit artifacts locally from browser memory.',
    dlJsonBtn: 'JSON',
    dlSarifBtn: 'SARIF 2.1.0',
    copyMdBtn: 'Copy Markdown',
    capsTitle: 'Built for Teams Shipping with AI Agents',
    capsSub: 'Replace ad-hoc markdown drift and bloated MCP setups with verifiable engineering guardrails.',
    cap1Title: 'Supply-Chain & Hook Defense',
    cap1Body: 'Detects hidden BiDi/zero-width Unicode injections, plaintext keys, and wildcard Bash(*), while optional runtime hooks filter known destructive or exfiltration patterns before tool execution.',
    cap2Title: 'MCP Schema & Token Profiler',
    cap2Body: 'Estimates per-turn context overhead from built-in MCP profiles, duplicated rules, and inline code dumps—translating bloat into estimated monthly USD/KRW API spend.',
    cap3Title: 'Single-Source 6-Tool Sync',
    cap3Body: 'Compile one concise rulemint.yaml spec into synchronized CLAUDE.md, AGENTS.md, .cursor/rules/core.mdc, Copilot, Windsurf, and hardened MCP JSON (2,000-token target).',
    pricingTitle: 'Simple, Transparent Licensing',
    pricingSub: 'Open-core workbench & CLI are free. Upgrade for fail-closed runtime safety hooks, 10 stack specs, and SARIF CI integration.',
    tierFreeTitle: 'Open Core',
    tierFreeDesc: 'Web Workbench + Open CLI (scan, fix, compile, doctor)',
    freeF1: '24 deterministic security & token rules',
    freeF2: 'Browser-local studio (CSP connect-src none)',
    freeF3: 'Local CLI scan/fix/compile & JSON/SARIF export',
    tierFreeCta: 'Use Free Workbench',
    tierProTitle: 'RuleMint Pro',
    popularTag: 'Early Launch',
    tierProDesc: 'Perpetual commercial kit + fail-closed runtime safety hooks',
    proF1: '4 fail-closed runtime hooks (3 PreToolUse + 1 UserPromptSubmit)',
    proF2: 'Hardened Claude settings.json + staged Git pre-commit gate',
    proF3: '10 production stack specs (rulemint.yaml)',
    proF4: 'EN/KO setup guides + commercial single-dev license & support',
    buyProCta: 'Get Pro Toolkit',
    proPurchaseType: 'One-time purchase',
    buyPassSub: 'Optional Policy Pass · US$9/month',
    tierTeamTitle: 'Team & Agency',
    tierTeamDesc: 'Up to 15 developer seats + commercial client rights',
    teamF1: 'Full Pro Toolkit for up to 15 seats',
    teamF2: 'Org policy rulemint.policy.json MCP identity allowlist',
    teamF3: 'GitHub Actions SARIF 2.1.0 CI workflow template',
    teamF4: 'Commercial client delivery rights',
    buyTeamCta: 'Get Team Pack',
    faqTitle: 'Frequently Asked Questions',
    faq1Q: 'How can I verify that my API keys and rules never leave my browser?',
    faq1A: "Open DevTools Network tab and run any scan in the Workbench. Content-Security-Policy: connect-src 'none' blocks outbound fetch/XHR from this web workbench so your pasted rules never leave browser memory (note: optional Team GitHub Actions SARIF upload is user-enabled CI).",
    faq2Q: 'What is the difference between the free workbench and Pro/Team kits?',
    faq2A: 'The open-source Workbench & CLI give you static diagnostics, auto-fix, doctor, and compiler tooling. Pro adds 4 fail-closed runtime safety hooks (3 PreToolUse + 1 UserPromptSubmit, pattern-based defense-in-depth with settings.hardened.json), staged Git pre-commit hook, 10 stack YAML specs, EN/KO setup guides, and commercial support. Team adds 15 seats, org MCP identity policy, and GitHub SARIF workflow templates (merges are blocked when GitHub branch protection is enabled).',
    faq3Q: 'How do payment receipts, VAT invoices, and refunds work?',
    faq3A: 'Global orders via Polar/Gumroad include automated VAT/sales tax receipts. Korean orders via CTEE issue standard card sales slips. Because Pro/Team delivers source code archives immediately, refunds apply when a reproducible defect is not resolved within 48 hours.',
    faq4Q: 'Does RuleMint run on Windows, macOS, and Linux (and is it a full OS sandbox)?',
    faq4A: 'All CLI commands and hooks are zero-dependency Node.js (>=18.0.0) ESM running identically on macOS, Windows (PowerShell/WSL), Linux, and GitHub Actions. Runtime hooks filter known dangerous/exfiltration patterns as defense-in-depth and do not replace an OS container/sandbox.',
    dialogClose: 'Close'
  },
  ko: {
    skipToStudio: '워크벤치로 건너뛰기',
    navStudio: '워크벤치',
    navCaps: '핵심 기능',
    navPricing: '가격 안내',
    navFaq: 'FAQ',
    heroEyebrow: "브라우저 로컬 정적 엔진 · CSP connect-src 'none'",
    heroTitle: 'AI 에이전트 설정의 시크릿 노출과 추정 토큰 과소비를 미리 점검하세요.',
    heroSub: 'CLAUDE.md, AGENTS.md, .cursor/rules, SKILL.md, mcp.json을 브라우저 메모리 내부에서만 검사합니다. 웹 워크벤치 입력값은 외부 서버로 전송되지 않습니다.',
    ctaTryFree: '워크벤치 바로 열기',
    ctaGetPro: 'Pro & Team 툴킷',
    copyLabel: '복사',
    m1Label: '정적 진단 규칙',
    m1Sub: '보안 12 · 토큰 6 · 정렬 6',
    m2Label: '동시 컴파일 대상',
    m3Label: '외부 의존성',
    m4Label: '외부 네트워크 전송',
    studioTitle: 'RuleMint 로컬 워크벤치',
    studioSub: '샘플을 고르거나 내 설정 파일을 여세요. 내용을 바꾼 뒤에는 다시 검사하세요.',
    sampleGroup: '샘플',
    workspaceFilesLabel: '작업 중인 파일',
    resultsViewsLabel: '결과 보기',
    findingsFilterLabel: '진단 항목 필터',
    fixedFilesLabel: '수정된 출력 파일',
    compiledFilesLabel: '컴파일된 출력 파일',
    scanStale: '아직 검사하지 않은 변경사항',
    sampleBloated: '누출·토큰 과다',
    samplePoisoned: '악성 PR 인젝션',
    sampleHardened: '최적화 100점',
    uploadBtn: '파일 불러오기',
    addFileBtn: '+ 새 파일',
    runAuditBtn: '다시 검사',
    editorLabel: '선택된 설정 파일 편집기',
    tabAudit: '보안·토큰 감사',
    tabFix: '자동 수정',
    tabCompile: '컴파일러',
    tabExport: '내보내기',
    scoreLabel: '보안 및 컨텍스트 건전성',
    auditProHint: '프로젝트에 실행 훅이나 커밋 전 검사를 붙이고 싶다면',
    auditProLink: 'Pro 구성 보기',
    turnsLabel: '하루 턴 수',
    modelLabel: '모델',
    findingsHeading: '진단 항목',
    filterAll: '전체',
    filterSecurity: '보안',
    filterTokens: '토큰',
    filterHygiene: '정렬·위생',
    fixIntro: '비가시 유니코드를 제거하고 하드코딩 시크릿 자리에 ${VAR} 플레이스홀더와 .env.rulemint.example 템플릿을 생성합니다.',
    applyFixBtn: '수정본 워크벤치에 반영',
    presetSelectLabel: '스택 프리셋',
    compileBtn: '6종 일괄 컴파일',
    yamlLabel: '단일 원본 스펙 (rulemint.yaml)',
    exportIntro: '브라우저 메모리에서 CI·코드리뷰용 리포트를 바로 저장합니다.',
    dlJsonBtn: 'JSON 저장',
    dlSarifBtn: 'SARIF 2.1.0',
    copyMdBtn: 'Markdown 복사',
    capsTitle: 'AI 에이전트 실무 팀을 위한 표준 보안·컨텍스트 가드레일',
    capsSub: '제각각 흩어진 마크다운 지침과 비대해진 MCP 설정을 검증 가능한 단일 파이프라인으로 대체합니다.',
    cap1Title: '공급망 & 런타임 훅 방어',
    cap1Body: '숨겨진 BiDi/제로 너비 유니코드, 평문 키, Bash(*)를 정적 탐지하고, Pro/Team 런타임 훅은 알려진 파괴적 명령·시크릿 유출 패턴을 실행 전 보조 차단합니다.',
    cap2Title: 'MCP 스키마 & 토큰 비용 프로파일러',
    cap2Body: '내장 MCP 스키마 프로파일과 중복 지침을 바탕으로 턴당 예상 고정 토큰과 월간 추정 USD/KRW 비용을 산출합니다.',
    cap3Title: '단일 YAML 6개 도구 동기화',
    cap3Body: '간결한 rulemint.yaml 하나로 CLAUDE.md, AGENTS.md, .cursor/rules/core.mdc, Copilot, Windsurf, 하드닝 MCP JSON을 동시 생성합니다 (2,000 추정 토큰 목표).',
    pricingTitle: '투명한 오픈코어 & 커머셜 라이선스',
    pricingSub: '오픈소스 웹 워크벤치·CLI는 무료입니다. 실시간 차단 훅 4종, 스택 프리셋 10종, 조직 정책·SARIF CI 키트가 필요할 때 업그레이드하세요.',
    tierFreeTitle: 'Open Core (무료)',
    tierFreeDesc: '웹 워크벤치 + 오픈소스 CLI (진단·수정·컴파일·doctor)',
    freeF1: '24개 정적 보안·토큰 비대화 규칙 전체',
    freeF2: '브라우저 로컬 처리 (CSP connect-src none)',
    freeF3: '로컬 CLI 진단/수정/컴파일 & JSON/SARIF 내보내기',
    tierFreeCta: '무료 워크벤치 쓰기',
    tierProTitle: 'RuleMint Pro',
    popularTag: '얼리버드 런칭',
    tierProDesc: '1인 상업 라이선스 키트 + fail-closed 런타임 안전 훅',
    proF1: '런타임 안전 훅 4종 (PreToolUse 3종 + UserPromptSubmit 1종)',
    proF2: '하드닝 settings.hardened.json + Git 스테이징 pre-commit 게이트',
    proF3: '실전 스택 YAML 프리셋 10종 (rulemint.yaml)',
    proF4: '한/영 상세 운영 가이드 + 1인 상업 라이선스 & 우선 지원',
    buyProCta: 'Pro 툴킷 구매하기',
    proPurchaseType: '1회 구매',
    buyPassSub: '선택형 정책 업데이트 구독 · US$9/월',
    tierTeamTitle: 'Team & 에이전시',
    tierTeamDesc: '최대 15인 팀 라이선스 + 고객사 납품 상업권',
    teamF1: '최대 15석 전체 Pro 툴킷 구성품 제공',
    teamF2: '조직 MCP 신원·토큰 정책(rulemint.policy.json)',
    teamF3: 'GitHub Actions SARIF 2.1.0 CI 워크플로우 템플릿',
    teamF4: '외주·에이전시 클라이언트 납품 상업권 포함',
    buyTeamCta: 'Team 팩 구매하기',
    faqTitle: '자주 묻는 질문 (FAQ)',
    faq1Q: '내 API 키나 설정 파일이 외부 서버로 전송되지 않는다는 것을 어떻게 확인하나요?',
    faq1A: "개발자 도구(F12) Network 탭을 열고 워크벤치에서 검사를 실행해 보세요. 웹 워크벤치는 Content-Security-Policy: connect-src 'none'으로 브라우저 발신 요청을 차단하므로 감사 입력이 서버로 전송되지 않습니다. (단, Team 에디션의 GitHub Actions SARIF 업로드는 사용자가 CI 워크플로우를 켠 경우에만 동작합니다.)",
    faq2Q: '무료 워크벤치와 유료 Pro / Team 키트의 차이는 무엇인가요?',
    faq2A: '무료 오픈코어는 웹 워크벤치와 오픈 CLI(진단·예산·수정·컴파일·doctor)를 제공합니다. Pro는 즉시 배포 가능한 fail-closed 런타임 안전 훅 4종(PreToolUse 3종 + UserPromptSubmit 1종, 알려진 패턴 기반 보조 방어 계층), Git 스테이징 pre-commit 훅, 실전 스택 YAML 10종, 한/영 가이드 및 상업 지원을 제공합니다. Team은 15석, 조직 MCP 신원 정책, GitHub SARIF CI 템플릿(저장소 브랜치 보호 규칙 설정 시 머지 차단)을 포함합니다.',
    faq3Q: '결제 영수증(카드전표), 세금 및 환불 정책은 어떻게 되나요?',
    faq3A: '해외 결제는 Polar/Gumroad가 VAT 및 인보이스를 자동 발급하며, 국내 크티(CTEE) 결제는 카드 매출전표가 즉시 발급됩니다. 디지털 소스코드 ZIP 즉시 다운로드 상품 특성상 재현 가능한 결함이 48시간 내 미해결 시 환불 가능합니다.',
    faq4Q: 'Windows, macOS, Linux 모두 지원하나요? 완전한 OS 샌드박스인가요?',
    faq4A: '모든 CLI와 훅은 순수 Node.js (>=18.0.0) ESM으로 macOS, Windows(PowerShell/WSL), Linux, GitHub Actions에서 동일하게 실행됩니다. 단, 런타임 훅은 알려진 위험·유출 패턴을 막는 보조 방어 계층이며 OS 컨테이너/샌드박스를 대체하지는 않습니다.',
    dialogClose: '닫기'
  }
};

const GAUGE_CIRCUMFERENCE = 2 * Math.PI * 37; // ~232.48

const initialLang = typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('ko') ? 'ko' : 'en';

const state = {
  lang: initialLang,
  currency: initialLang === 'ko' ? 'krw' : 'usd',
  currencyTouched: false,
  sampleId: 'bloated-indie',
  files: DEMO_SAMPLES['bloated-indie'].files.map((f) => ({ ...f })),
  activeFileIndex: 0,
  activeFixIndex: 0,
  activeCompileIndex: 0,
  activeFilter: 'all',
  scanDirty: false,
  lastAnalysis: null,
  lastFix: null,
  lastCompiled: null
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function updateEditorStatus() {
  const active = state.files[state.activeFileIndex];
  if (!active) return;
  const content = document.getElementById('fileContentEditor').value;
  const lines = content ? content.split(/\r?\n/).length : 0;
  const match = state.lastAnalysis?.tokenBreakdown?.find((b) => b.path === active.path);
  const tok = match ? match.tokens : Math.max(1, Math.round(content.length / 3.8));
  document.getElementById('editorStatusFile').textContent = active.path;
  document.getElementById('editorStatusMeta').textContent = state.lang === 'ko'
    ? `${lines}줄 · 약 ${tok.toLocaleString()} 토큰`
    : `${lines} lines · ~${tok.toLocaleString()} tok`;
  document.getElementById('editorScanState').hidden = !state.scanDirty;
}

function applyCurrency(currency, manual = false) {
  state.currency = currency;
  if (manual) state.currencyTouched = true;

  const isKrw = currency === 'krw';
  document.getElementById('currUsdBtn').setAttribute('aria-pressed', String(!isKrw));
  document.getElementById('currKrwBtn').setAttribute('aria-pressed', String(isKrw));

  document.getElementById('priceFree').textContent = isKrw ? '₩0' : '$0';
  document.getElementById('pricePro').textContent = isKrw ? '₩49,000' : '$39';
  document.getElementById('strikePro').textContent = isKrw ? '₩69,000' : '$49';
  document.getElementById('priceTeam').textContent = isKrw ? '₩149,000' : '$129';
  document.getElementById('strikeTeam').textContent = isKrw ? '₩199,000' : '$169';

  document.getElementById('buyProBtn').dataset.tier = isKrw ? 'pro-korea' : 'pro-global';
  document.getElementById('buyTeamBtn').dataset.tier = isKrw ? 'team-korea' : 'team-global';
}

function applyLanguage(lang) {
  state.lang = lang;
  document.documentElement.lang = lang;
  document.getElementById('langEnBtn').setAttribute('aria-pressed', String(lang === 'en'));
  document.getElementById('langKoBtn').setAttribute('aria-pressed', String(lang === 'ko'));

  const dict = I18N[lang];
  document.querySelectorAll('[data-i18n]').forEach((node) => {
    const key = node.getAttribute('data-i18n');
    if (dict[key]) node.textContent = dict[key];
  });
  document.querySelectorAll('[data-i18n-aria-label]').forEach((node) => {
    const label = dict[node.dataset.i18nAriaLabel];
    if (label) node.setAttribute('aria-label', label);
  });
  updateEditorStatus();

  if (!state.currencyTouched) {
    applyCurrency(lang === 'ko' ? 'krw' : 'usd', false);
  }

  renderPresetSelect();
  renderAllResults();
  if (state.lastCompiled) {
    renderCompiledViewer();
  }
}

function renderFilePills(focusIndex = -1) {
  const list = document.getElementById('workspaceFileList');
  list.replaceChildren();
  state.files.forEach((f, idx) => {
    const btn = el('button', 'file-pill', f.path);
    btn.type = 'button';
    btn.setAttribute('aria-pressed', String(idx === state.activeFileIndex));
    btn.addEventListener('click', () => {
      syncEditorToState();
      state.activeFileIndex = idx;
      renderFilePills(idx);
      document.getElementById('fileContentEditor').value = state.files[idx]?.content || '';
      updateEditorStatus();
    });
    list.appendChild(btn);
  });
  list.children[focusIndex]?.focus();
}

function selectSampleIndicator(id) {
  if (state.sampleId === id) return;
  state.sampleId = id;
  document.querySelectorAll('[data-sample]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.sample === id));
  });
}

function syncEditorToState() {
  const active = state.files[state.activeFileIndex];
  if (active) {
    active.content = document.getElementById('fileContentEditor').value;
  }
}

function runAnalysisAndFix() {
  syncEditorToState();
  const turnsPerDay = Number(document.getElementById('turnsSlider').value || 80);
  state.lastAnalysis = analyzeWorkspace(state.files, { turnsPerDay });
  state.lastFix = autoFixWorkspace(state.files);
  state.activeFixIndex = 0;
  state.scanDirty = false;
  updateEditorStatus();
  renderAllResults();
}

function renderAllResults() {
  if (!state.lastAnalysis) return;
  renderAuditPanel();
  renderFixPanel();
  renderExportPanel();
}

function renderAuditPanel() {
  const res = state.lastAnalysis;
  const isKo = state.lang === 'ko';

  document.getElementById('auditCountBadge').textContent = String(res.summary.totalFindings);
  const auditProPath = document.getElementById('auditProPath');
  if (auditProPath) auditProPath.hidden = res.summary.filesScanned === 0;

  const ring = document.getElementById('scoreRing');
  ring.dataset.grade = res.grade;
  const numericScore = typeof res.score === 'number' ? res.score : 0;
  document.getElementById('scoreNumber').textContent = res.score === null ? 'N/A' : String(res.score);
  document.getElementById('scoreGrade').textContent = res.grade;

  const arc = document.getElementById('scoreArc');
  const dashOffset = GAUGE_CIRCUMFERENCE * (1 - Math.max(0, Math.min(100, numericScore)) / 100);
  arc.style.strokeDashoffset = dashOffset.toFixed(2);

  const totalPerTurn = res.summary.instructionTokens + res.summary.mcpTokens;
  document.getElementById('auditSummaryLine').textContent = isKo
    ? `${res.summary.filesScanned}개 파일 검사 · 고정 컨텍스트 ~${totalPerTurn.toLocaleString()} tok/turn`
    : `${res.summary.filesScanned} files · ~${totalPerTurn.toLocaleString()} static tok/turn`;

  const pills = document.getElementById('severityPills');
  pills.replaceChildren();
  for (const sev of ['critical', 'high', 'medium', 'low']) {
    const count = res.summary[sev] || 0;
    pills.appendChild(el('span', `sev-pill sev-${sev}`, `${sev.toUpperCase()} ${count}`));
  }

  renderCostBox();
  renderFindingsList();
}

function renderCostBox() {
  const res = state.lastAnalysis;
  const isKo = state.lang === 'ko';
  const turnsPerDay = Number(document.getElementById('turnsSlider').value || 80);
  document.getElementById('turnsValue').textContent = String(turnsPerDay);

  const selectedModelId = document.getElementById('modelSelect').value;
  const currentCost = estimateMonthlyCost({
    instructionTokens: res.summary.instructionTokens,
    mcpTokens: res.summary.mcpTokens,
    turnsPerDay
  });
  const targetTokens = Math.min(2200, currentCost.tokensPerTurn);
  const optimizedCost = estimateMonthlyCost({
    instructionTokens: Math.min(1200, res.summary.instructionTokens),
    mcpTokens: Math.min(1000, res.summary.mcpTokens),
    turnsPerDay
  });

  const curModel = currentCost.models.find((m) => m.id === selectedModelId) || currentCost.models[0];
  const optModel = optimizedCost.models.find((m) => m.id === selectedModelId) || optimizedCost.models[0];
  const savedUsd = Math.max(0, curModel.blendedUsd - optModel.blendedUsd);
  const savedKrw = Math.max(0, curModel.blendedKrw - optModel.blendedKrw);

  const box = document.getElementById('costSummaryBox');
  box.replaceChildren();
  box.appendChild(
    el(
      'span',
      '',
      isKo
        ? `현재 월 추정치: $${curModel.blendedUsd.toFixed(2)} (₩${curModel.blendedKrw.toLocaleString()})`
        : `Est. Burn (70% cache): $${curModel.blendedUsd.toFixed(2)}/mo (₩${curModel.blendedKrw.toLocaleString()})`
    )
  );
  box.appendChild(
    el(
      'span',
      'status-local',
      isKo
        ? `최적화 후 (~${targetTokens.toLocaleString()} tok): 월 $${savedUsd.toFixed(2)} (₩${savedKrw.toLocaleString()}) 절감`
        : `Trimmed (~${targetTokens.toLocaleString()} tok): Save $${savedUsd.toFixed(2)}/mo (₩${savedKrw.toLocaleString()})`
    )
  );
}

function renderFindingsList() {
  const list = document.getElementById('findingsList');
  list.replaceChildren();
  const isKo = state.lang === 'ko';

  const items = state.lastAnalysis.findings.filter(
    (f) => state.activeFilter === 'all' || f.category === state.activeFilter
  );

  const countLabel = isKo
    ? `전체 ${state.lastAnalysis.findings.length}건 중 ${items.length}건`
    : `${items.length} of ${state.lastAnalysis.findings.length}`;
  const countNode = document.getElementById('findingsVisibleCount');
  if (countNode.textContent !== countLabel) countNode.textContent = countLabel;

  if (items.length === 0) {
    const empty = el('div', 'finding-card');
    empty.appendChild(
      el(
        'p',
        'muted',
        isKo ? '이 필터에 해당하는 진단 항목이 없습니다.' : 'No findings match this filter.'
      )
    );
    list.appendChild(empty);
    return;
  }

  for (const f of items) {
    const card = el('article', 'finding-card');
    card.dataset.severity = f.severity;

    const top = el('div', 'finding-top');
    top.appendChild(el('span', `sev-pill sev-${f.severity}`, `${f.severity.toUpperCase()} · ${f.ruleId}`));
    top.appendChild(el('strong', '', f.title[isKo ? 'ko' : 'en']));
    top.appendChild(el('span', 'finding-loc', `${f.file}:${f.line} · ${f.cwe}`));
    card.appendChild(top);

    if (f.snippet) {
      card.appendChild(el('div', 'finding-snippet', f.snippet));
    }

    card.appendChild(el('p', 'finding-fix', `${isKo ? '조치: ' : 'Fix: '}${f.remediation[isKo ? 'ko' : 'en']}`));
    list.appendChild(card);
  }
}

function renderFixPanel(focusIndex = -1) {
  const fix = state.lastFix;
  if (!fix) return;
  const isKo = state.lang === 'ko';

  document.getElementById('fixCountBadge').textContent = String(fix.changesSummary.length);

  const changesBox = document.getElementById('fixChangesList');
  changesBox.replaceChildren();
  if (fix.changesSummary.length === 0) {
    changesBox.appendChild(el('p', 'muted', isKo ? '자동 수정이 필요한 위험 항목이 없습니다.' : 'No auto-fixable issues detected.'));
  } else {
    const ul = el('ul', '');
    for (const msg of fix.changesSummary) {
      ul.appendChild(el('li', '', msg));
    }
    changesBox.appendChild(ul);
  }

  const itemsToShow = fix.fixedFiles.filter((f) => f.changed);
  if (fix.envExample) {
    itemsToShow.push({ path: '.env.rulemint.example', content: fix.envExample });
  }

  const tabs = document.getElementById('fixFileTabs');
  const codeEl = document.getElementById('fixActiveCode');
  tabs.replaceChildren();

  if (itemsToShow.length === 0) {
    codeEl.textContent = isKo ? '# 변경된 파일이 없습니다.' : '# No files modified.';
    return;
  }

  if (state.activeFixIndex >= itemsToShow.length) state.activeFixIndex = 0;

  itemsToShow.forEach((item, idx) => {
    const btn = el('button', 'file-pill', item.path);
    btn.type = 'button';
    btn.setAttribute('aria-pressed', String(idx === state.activeFixIndex));
    btn.addEventListener('click', () => {
      state.activeFixIndex = idx;
      renderFixPanel(idx);
    });
    tabs.appendChild(btn);
  });

  codeEl.textContent = itemsToShow[state.activeFixIndex].content;
  tabs.children[focusIndex]?.focus();
}

function renderPresetSelect() {
  const select = document.getElementById('presetSelect');
  const prev = select.value || STACK_PRESETS[0].id;
  select.replaceChildren();
  for (const p of STACK_PRESETS) {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.name[state.lang === 'ko' ? 'ko' : 'en'];
    select.appendChild(opt);
  }
  select.value = prev;
  if (!document.getElementById('yamlSpecEditor').value) {
    const chosen = STACK_PRESETS.find((p) => p.id === prev) || STACK_PRESETS[0];
    document.getElementById('yamlSpecEditor').value = chosen.yaml;
  }
}

function renderCompiledViewer(focusIndex = -1) {
  const compiled = state.lastCompiled;
  if (!compiled) return;
  const isKo = state.lang === 'ko';

  const badge = document.getElementById('compilerBudgetBadge');
  badge.textContent = compiled.withinBudget
    ? isKo
      ? `예산 PASS · 최대 ${compiled.perFileMaxTokens} tok`
      : `Budget PASS · Max ${compiled.perFileMaxTokens} tok`
    : isKo
      ? `예산 초과 (${compiled.perFileMaxTokens} tok)`
      : `Over Budget (${compiled.perFileMaxTokens} tok)`;

  const tabs = document.getElementById('compileFileTabs');
  tabs.replaceChildren();
  if (state.activeCompileIndex >= compiled.files.length) state.activeCompileIndex = 0;

  compiled.files.forEach((f, idx) => {
    const btn = el('button', 'file-pill', f.path);
    btn.type = 'button';
    btn.setAttribute('aria-pressed', String(idx === state.activeCompileIndex));
    btn.addEventListener('click', () => {
      state.activeCompileIndex = idx;
      renderCompiledViewer(idx);
    });
    tabs.appendChild(btn);
  });

  const activeFile = compiled.files[state.activeCompileIndex];
  document.getElementById('compileActiveMeta').textContent = `${activeFile.tokens} tok`;
  document.getElementById('compileActiveCode').textContent = activeFile.content;
  tabs.children[focusIndex]?.focus();
}

function runCompiler() {
  const yamlText = document.getElementById('yamlSpecEditor').value;
  state.lastCompiled = compileRuleMintSpec(yamlText, { maxTokens: 2000 });
  renderCompiledViewer();
}

function buildMarkdownSummary(res) {
  const scoreDisplay = res.score === null ? 'N/A (No files scanned)' : `${res.score}/100 (Grade ${res.grade})`;
  const lines = [
    `# RuleMint Audit Report`,
    `- Score: **${scoreDisplay}**`,
    `- Files Scanned: ${res.summary.filesScanned}`,
    `- Static Tokens / Turn: ${res.summary.instructionTokens + res.summary.mcpTokens}`,
    `- Findings: ${res.summary.totalFindings} (Critical: ${res.summary.critical}, High: ${res.summary.high}, Medium: ${res.summary.medium}, Low: ${res.summary.low})`,
    '',
    '## Top Findings'
  ];
  for (const f of res.findings) {
    lines.push(`- **[${f.severity.toUpperCase()}] ${f.ruleId}** (\`${f.file}:${f.line}\`): ${f.title.en}`);
  }
  return lines.join('\n') + '\n';
}

function renderExportPanel() {
  if (!state.lastAnalysis) return;
  const code = document.querySelector('#exportPreview code');
  code.textContent = buildMarkdownSummary(state.lastAnalysis);
}

function triggerLocalDownload(filename, content, mime = 'application/json') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copyWithFeedback(btn, text) {
  const orig = btn.textContent;
  try {
    await navigator.clipboard.writeText(text);
    btn.textContent = state.lang === 'ko' ? '복사됨' : 'Copied';
  } catch {
    btn.textContent = 'Ctrl+C';
  }
  setTimeout(() => {
    btn.textContent = orig;
  }, 1400);
}

function setupTabs() {
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const panels = [...document.querySelectorAll('[role="tabpanel"]')];

  function activateTab(tab, focusTab = false) {
    for (const t of tabs) {
      const selected = t === tab;
      t.setAttribute('aria-selected', String(selected));
      t.tabIndex = selected ? 0 : -1;
    }
    for (const p of panels) {
      const match = p.id === tab.dataset.panel;
      p.hidden = !match;
      if (match) p.tabIndex = 0;
      else p.removeAttribute('tabindex');
    }
    if (focusTab) tab.focus();
  }

  tabs.forEach((tab, idx) => {
    tab.addEventListener('click', () => activateTab(tab));
    tab.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        activateTab(tabs[(idx + 1) % tabs.length], true);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        activateTab(tabs[(idx - 1 + tabs.length) % tabs.length], true);
      } else if (e.key === 'Home') {
        e.preventDefault();
        activateTab(tabs[0], true);
      } else if (e.key === 'End') {
        e.preventDefault();
        activateTab(tabs[tabs.length - 1], true);
      }
    });
  });

  return function showAuditResults() {
    activateTab(document.getElementById('tab-audit'));
    document.getElementById('auditResultTitle').focus();
  };
}

function setupCheckoutDialog() {
  const dialog = document.getElementById('checkoutDialog');
  const body = document.getElementById('dialogBody');
  const titleNode = document.getElementById('dialogTitle');

  document.getElementById('closeDialogBtn').addEventListener('click', () => dialog.close());

  if (!('closedBy' in HTMLDialogElement.prototype)) {
    dialog.addEventListener('click', (event) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) dialog.close();
    });
  }

  document.querySelectorAll('.checkout-trigger').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tier = btn.dataset.tier;
      const cfg = CHECKOUT_CONFIG[tier];
      if (!cfg) return;

      if (cfg.url) {
        window.open(cfg.url, '_blank', 'noopener,noreferrer');
        return;
      }

      const isKo = state.lang === 'ko';
      titleNode.textContent = cfg.title[isKo ? 'ko' : 'en'];
      body.replaceChildren();

      body.appendChild(el('p', '', `${isKo ? '가격: ' : 'Price: '}${cfg.price}`));
      body.appendChild(el('p', '', `${isKo ? '결제 채널: ' : 'Checkout Channel: '}${cfg.platform}`));
      body.appendChild(el('p', '', `${isKo ? '포함 패키지: ' : 'Deliverable: '}${cfg.archive}`));
      body.appendChild(
        el(
          'p',
          'muted',
          isKo
            ? '실시간 스토어 결제 링크 최종 연동 중입니다. 지금 바로 구매·납품을 원하시면 아래 카카오톡 오픈채팅 또는 이메일로 패키지명을 남겨주시면 즉시 결제 링크와 SHA-256 검증본을 전달해 드립니다.'
            : 'Checkout links are currently in final store binding. For immediate priority purchase & SHA-256 verified ZIP delivery right now, contact us directly via Kakao OpenChat or email below.'
        )
      );

      const links = el('div', 'hero-cta-row');
      const kakao = el('a', 'btn btn-primary btn-sm', isKo ? '카카오톡 즉시 구매 문의' : 'Direct Order via Kakao OpenChat');
      kakao.href = 'https://open.kakao.com/o/swGMGB1i';
      kakao.target = '_blank';
      kakao.rel = 'noopener noreferrer';

      const mail = el('a', 'btn btn-outline btn-sm', 'jinrov72@gmail.com');
      mail.href = `mailto:jinrov72@gmail.com?subject=${encodeURIComponent('[RuleMint Order] ' + cfg.title.en)}`;

      links.appendChild(kakao);
      links.appendChild(mail);
      body.appendChild(links);

      dialog.showModal();
    });
  });
}

function loadFilesIntoWorkspace(newFiles) {
  if (!newFiles || newFiles.length === 0) return;
  state.files = newFiles;
  state.activeFileIndex = 0;
  renderFilePills();
  document.getElementById('fileContentEditor').value = state.files[0]?.content || '';
  runAnalysisAndFix();
}

function init() {
  const showAuditResults = setupTabs();
  setupCheckoutDialog();

  document.getElementById('langEnBtn').addEventListener('click', () => applyLanguage('en'));
  document.getElementById('langKoBtn').addEventListener('click', () => applyLanguage('ko'));

  document.getElementById('currUsdBtn').addEventListener('click', () => applyCurrency('usd', true));
  document.getElementById('currKrwBtn').addEventListener('click', () => applyCurrency('krw', true));

  document.getElementById('copyCliBtn').addEventListener('click', (e) => {
    copyWithFeedback(e.currentTarget, 'node cli/bin/rulemint.mjs scan .');
  });

  document.querySelectorAll('[data-sample]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.sample;
      const sample = DEMO_SAMPLES[id];
      if (!sample) return;
      selectSampleIndicator(id);
      loadFilesIntoWorkspace(sample.files.map((f) => ({ ...f })));
    });
  });

  const fileInput = document.getElementById('fileInput');
  document.getElementById('chooseLocalFilesBtn').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async (e) => {
    const selected = [...(e.target.files || [])];
    if (selected.length === 0) return;
    const loaded = await Promise.all(
      selected.map(async (f) => ({ path: f.webkitRelativePath || f.name, content: await f.text() }))
    );
    fileInput.value = '';
    selectSampleIndicator(null);
    loadFilesIntoWorkspace(loaded);
  });

  const dropZone = document.getElementById('dropZone');
  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('is-dragover');
  });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('is-dragover'));
  dropZone.addEventListener('drop', async (e) => {
    e.preventDefault();
    dropZone.classList.remove('is-dragover');
    const dropped = [...(e.dataTransfer?.files || [])];
    if (dropped.length === 0) return;
    const loaded = await Promise.all(dropped.map(async (f) => ({ path: f.name, content: await f.text() })));
    selectSampleIndicator(null);
    loadFilesIntoWorkspace(loaded);
  });

  const fileEditor = document.getElementById('fileContentEditor');
  fileEditor.addEventListener('input', () => {
    selectSampleIndicator(null);
    state.scanDirty = true;
    updateEditorStatus();
  });

  document.getElementById('addCustomFileBtn').addEventListener('click', () => {
    syncEditorToState();
    const newName = `CLAUDE-${state.files.length + 1}.md`;
    state.files.push({ path: newName, content: '# Custom Rule\n' });
    state.activeFileIndex = state.files.length - 1;
    selectSampleIndicator(null);
    state.scanDirty = true;
    renderFilePills();
    fileEditor.value = state.files[state.activeFileIndex].content;
    updateEditorStatus();
    fileEditor.focus();
  });

  document.getElementById('runAuditBtn').addEventListener('click', () => {
    runAnalysisAndFix();
    showAuditResults();
  });
  document.getElementById('turnsSlider').addEventListener('input', renderCostBox);
  document.getElementById('modelSelect').addEventListener('change', renderCostBox);

  document.querySelectorAll('[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeFilter = btn.dataset.filter;
      document.querySelectorAll('[data-filter]').forEach((b) => {
        b.setAttribute('aria-pressed', String(b === btn));
      });
      renderFindingsList();
    });
  });

  document.getElementById('copyFixBtn').addEventListener('click', (e) => {
    const code = document.getElementById('fixActiveCode').textContent || '';
    copyWithFeedback(e.currentTarget, code);
  });

  document.getElementById('applyFixPreviewBtn').addEventListener('click', () => {
    if (!state.lastFix) return;
    const updated = state.lastFix.fixedFiles.map((f) => ({ path: f.path, content: f.content }));
    selectSampleIndicator(null);
    loadFilesIntoWorkspace(updated);
    showAuditResults();
  });

  document.getElementById('presetSelect').addEventListener('change', (e) => {
    const preset = STACK_PRESETS.find((p) => p.id === e.target.value);
    if (preset) {
      document.getElementById('yamlSpecEditor').value = preset.yaml;
      state.activeCompileIndex = 0;
      runCompiler();
    }
  });
  document.getElementById('compileSpecBtn').addEventListener('click', runCompiler);
  document.getElementById('copyCompileBtn').addEventListener('click', (e) => {
    const code = document.getElementById('compileActiveCode').textContent || '';
    copyWithFeedback(e.currentTarget, code);
  });

  document.getElementById('downloadJsonBtn').addEventListener('click', () => {
    if (state.lastAnalysis) triggerLocalDownload('rulemint-report.json', JSON.stringify(state.lastAnalysis, null, 2));
  });
  document.getElementById('downloadSarifBtn').addEventListener('click', () => {
    if (state.lastAnalysis) triggerLocalDownload('rulemint.sarif', JSON.stringify(toSarif(state.lastAnalysis), null, 2));
  });
  document.getElementById('copyMdBtn').addEventListener('click', (e) => {
    if (!state.lastAnalysis) return;
    copyWithFeedback(e.currentTarget, buildMarkdownSummary(state.lastAnalysis));
  });

  renderFilePills();
  document.getElementById('fileContentEditor').value = state.files[0]?.content || '';
  applyLanguage(state.lang);
  runAnalysisAndFix();
  runCompiler();
}

init();
