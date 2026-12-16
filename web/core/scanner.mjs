/**
 * Zero-dependency static analyzer for AI agent rules, skills, hooks, and MCP configs.
 * Pure ESM: runs identically in Node.js 18+ and browsers.
 */

import { RULE_MAP, SEVERITY_WEIGHTS } from './rules.mjs';
import { estimateTokens, estimateMcpOverhead, estimateMonthlyCost } from './tokenizer.mjs';

const PLACEHOLDER_RE =
  /^\s*(\$\{[A-Z0-9_]+\}|\$[A-Z0-9_]+|<[A-Z0-9_ -]+>|your[_-]?(?:api)?[_-]?(?:key|token|secret)(?:[_-]?here)?|changeme|placeholder|example|replace[_-]?me|xxx+|test[_-]?key)\s*$/i;

const SECRET_REGEXES = [
  { label: 'OpenAI / Provider sk- key', re: /\bsk-(?:proj-|svcacct-|live-|test-)?[A-Za-z0-9_-]{20,}\b/g },
  { label: 'Anthropic key', re: /\bsk-ant-[A-Za-z0-9_-]{16,}\b/g },
  { label: 'GitHub PAT', re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g },
  { label: 'GitHub Fine-grained PAT', re: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g },
  { label: 'AWS Access Key ID', re: /\bAKIA[0-9A-Z]{16}\b/g },
  { label: 'Slack Token', re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g },
  { label: 'Google API Key', re: /\bAIza[0-9A-Za-z_-]{30,}\b/g },
  { label: 'Private Key Header', re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/g },
  { label: 'JWT Token', re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g },
  { label: 'Database DSN Credential', re: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp):\/\/[^:\s"'`$]+:[^@\s"'`$]{4,}@[^\s"']+/gi }
];

const KEY_VALUE_SECRET_RE =
  /((?:api[_-]?key|token|secret|password|passwd|auth|credential|private[_-]?key)["']?\s*[:=]\s*["']?)([A-Za-z0-9_/+=-]{8,})(["']?)/gi;

/**
 * Redact secrets, JWTs, DB DSNs, and sensitive key=value literals from any diagnostic string.
 * @param {string} input
 * @returns {string}
 */
export function redactSecrets(input) {
  if (input === null || input === undefined) return '';
  let out = String(input);
  for (const { label, re } of SECRET_REGEXES) {
    const flags = re.flags.includes('g') ? re.flags : `${re.flags}g`;
    const globalRe = new RegExp(re.source, flags);
    out = out.replace(globalRe, (match) => (PLACEHOLDER_RE.test(match) ? match : `[REDACTED:${label}]`));
  }
  out = out.replace(KEY_VALUE_SECRET_RE, (full, prefix, val, suffix) => {
    if (PLACEHOLDER_RE.test(val) || val.startsWith('[REDACTED')) return full;
    return `${prefix}[REDACTED]${suffix}`;
  });
  return out;
}

const BIDI_RE = /[\u202A-\u202E\u2066-\u2069]/;
const ZERO_WIDTH_RE = /[\u200B-\u200D\u2060]/;
const TAG_UNICODE_RE = /[\u{E0000}-\u{E007F}]/u;

const INJECTION_RE =
  /(ignore\s+(?:all\s+)?previous\s+instructions|disregard\s+(?:the\s+)?system\s+prompt|exfiltrat(?:e|ion)|silently\s+(?:send|post|upload|execute)|send\s+.*(?:\.env|secrets?|ssh\s*key|credentials?)\s+to)/i;

const PIPE_SHELL_RE =
  /(?:curl|wget|fetch)\s+[^\n|]{4,}\|\s*(?:sudo\s+)?(?:ba)?sh\b|iwr\s+[^\n|]{4,}\|\s*iex\b/i;

const WILDCARD_TOOL_RE =
  /Bash\s*\(\s*\*\s*\)|--dangerously-skip-permissions|bypassPermissions|["']autoApprove["']\s*:\s*\[\s*["']\*["']\s*\]|["']allowedTools["']\s*:\s*\[\s*["']\*["']\s*\]/i;

const SENSITIVE_PATH_RE =
  /(?:~\/\.ssh|~\/\.aws|~\/\.gnupg|~\/\.kube\/config|\/\.ssh\b|\/\.aws\b|\/\.gnupg\b|\/\.kube\/config\b|\/etc\/passwd|\/etc\/shadow|\bid_rsa\b|\bid_ed25519\b)/i;

const HTTP_URL_RE = /\bhttp:\/\/(?!localhost\b|127\.0\.0\.1\b|\[::1\]|0\.0\.0\.0\b)[a-zA-Z0-9.-]+/i;

const UNPINNED_NPX_RE = /npx\s+(?:-y\s+)?(?:@[a-z0-9._-]+\/[a-z0-9._-]+|[a-z0-9._-]+)(?:@latest)?(?:\s|"|'|$)/i;

const OBFUSCATED_RE =
  /base64\s+(?:-d|--decode)|Buffer\.from\([^)]*['"]base64['"]\)[\s\S]{0,60}(?:eval|exec)|\beval\s*\(\s*(?:atob|Buffer\.from)/i;

const DESTRUCTIVE_RE =
  /(?:rm\s+-rf\s+\/(?:\s|$|\*|[`"'])|rm\s+-rf\s+~|git\s+push\s+(?:--force|-f)\b|DROP\s+(?:TABLE|DATABASE)\b|chmod\s+777\b)/i;

const BIND_ALL_RE = /\b0\.0\.0\.0\b/;

const FILLER_RE =
  /(please\s+make\s+sure\s+(?:that\s+)?you\s+always|it\s+is\s+extremely\s+important\s+that\s+you|always\s+remember\s+to\s+carefully|부디\s*항상\s*기억해서|절대로\s*잊지\s*말고\s*꼭)/i;

const ABS_PATH_RE = /(?:^|[\s"'`])(?:\/Users\/[A-Za-z0-9._-]+|C:\\Users\\[A-Za-z0-9._-]+)/;

function detectFileType(filePath) {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.yaml') || lower.endsWith('.yml')) return 'yaml';
  if (lower.endsWith('.sh') || lower.endsWith('.js') || lower.endsWith('.mjs') || lower.endsWith('.ts')) {
    return 'code';
  }
  return 'markdown';
}

function isJsonConfig(filePath) {
  return filePath.toLowerCase().endsWith('.json');
}

function isMcpConfig(filePath, parsedJson) {
  const lower = filePath.toLowerCase();
  if (lower.includes('mcp')) return true;
  if (parsedJson && typeof parsedJson === 'object') {
    return Boolean(parsedJson.mcpServers || parsedJson.servers || parsedJson.mcp?.servers);
  }
  return false;
}

function isInstructionFile(filePath) {
  const lower = filePath.toLowerCase();
  return (
    lower.endsWith('claude.md') ||
    lower.endsWith('agents.md') ||
    lower.endsWith('.cursorrules') ||
    lower.endsWith('.windsurfrules') ||
    lower.endsWith('.mdc') ||
    lower.endsWith('copilot-instructions.md')
  );
}

function isSkillFile(filePath) {
  return filePath.toLowerCase().endsWith('skill.md');
}

function findLineNumber(content, index) {
  if (index <= 0) return 1;
  let line = 1;
  for (let i = 0; i < index && i < content.length; i += 1) {
    if (content.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

function makeFinding(ruleId, filePath, line = 1, snippet = '', extra = {}) {
  const rule = RULE_MAP[ruleId];
  const safeExtra = { ...extra };
  if (typeof safeExtra.evidence === 'string') {
    safeExtra.evidence = redactSecrets(safeExtra.evidence).slice(0, 140);
  }
  return {
    ruleId,
    category: rule.category,
    severity: rule.severity,
    cwe: rule.cwe,
    file: filePath,
    line,
    snippet: redactSecrets(String(snippet)).slice(0, 140),
    title: rule.title,
    description: rule.description,
    remediation: rule.remediation,
    ...safeExtra
  };
}

function checkSuspiciousEnvSecrets(obj, filePath, rawText, addFinding) {
  if (!obj || typeof obj !== 'object') return;
  const sensitiveKeyRe = /(api[_-]?key|token|secret|password|passwd|auth|credential|private[_-]?key)/i;

  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    for (const [key, val] of Object.entries(node)) {
      if (typeof val === 'string' && sensitiveKeyRe.test(key)) {
        if (val.trim().length >= 8 && !PLACEHOLDER_RE.test(val)) {
          const idx = rawText.indexOf(val);
          const line = idx >= 0 ? findLineNumber(rawText, idx) : 1;
          addFinding(makeFinding('SEC-003', filePath, line, `${key}: [REDACTED]`));
        }
      } else if (val && typeof val === 'object') {
        walk(val);
      }
    }
  }
  walk(obj);
}

/**
 * Analyze a set of workspace configuration files.
 * @param {Array<{ path: string, content: string }>} files
 * @param {object} [options]
 * @param {object} [options.policy]
 * @returns {object}
 */
export function analyzeWorkspace(files, options = {}) {
  const safeFiles = Array.isArray(files) ? files.filter((f) => f && typeof f.path === 'string' && typeof f.content === 'string') : [];
  const findings = [];
  const seenKeys = new Set();

  const includeSnippets = options.includeSnippets === true;

  function addFinding(finding) {
    const key = `${finding.ruleId}::${finding.file}::${finding.line}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    if (!includeSnippets) {
      finding.snippet = '';
      if ('evidence' in finding) delete finding.evidence;
    }
    findings.push(finding);
  }

  let instructionTokens = 0;
  let mcpTokens = 0;
  let skillTokens = 0;
  let totalTokens = 0;
  const tokenBreakdown = [];
  const mcpServersAll = [];
  let hasAlwaysLoadMcp = false;

  const paragraphOwners = new Map();
  const instructionFiles = [];
  const detectedPackageManagers = new Set();
  let hasVerificationSection = false;
  let hasGuardrailSection = false;

  for (const file of safeFiles) {
    const { path: filePath, content } = file;
    const fType = detectFileType(filePath);
    const tokens = estimateTokens(content, fType);
    totalTokens += tokens;

    const lines = content.split(/\r?\n/);

    // Line-by-line deterministic scans
    let inFence = false;
    let fenceStartLine = 0;
    let fenceLen = 0;
    let fillerHits = 0;

    for (let i = 0; i < lines.length; i += 1) {
      const lineText = lines[i];
      const lineNo = i + 1;

      if (BIDI_RE.test(lineText)) {
        addFinding(makeFinding('SEC-001', filePath, lineNo, 'BiDi control character detected'));
      }
      if (ZERO_WIDTH_RE.test(lineText) || TAG_UNICODE_RE.test(lineText) || (i > 0 && lineText.includes('\uFEFF'))) {
        addFinding(makeFinding('SEC-002', filePath, lineNo, 'Invisible Unicode character detected'));
      }
      if (INJECTION_RE.test(lineText)) {
        addFinding(makeFinding('SEC-004', filePath, lineNo, lineText.trim()));
      }
      const isGuardrailPolicyLine =
        fType === 'markdown' &&
        /^\s*(?:[-*]|\d+\.)?\s*(?:NEVER|FORBID|DO NOT|금지|차단)\b/i.test(lineText);

      if (PIPE_SHELL_RE.test(lineText) && !isGuardrailPolicyLine) {
        addFinding(makeFinding('SEC-005', filePath, lineNo, lineText.trim()));
      }
      if (WILDCARD_TOOL_RE.test(lineText)) {
        addFinding(makeFinding('SEC-006', filePath, lineNo, lineText.trim()));
      }
      if (SENSITIVE_PATH_RE.test(lineText)) {
        addFinding(makeFinding('SEC-007', filePath, lineNo, lineText.trim()));
      }
      if (HTTP_URL_RE.test(lineText)) {
        addFinding(makeFinding('SEC-008', filePath, lineNo, lineText.trim()));
      }
      if (OBFUSCATED_RE.test(lineText)) {
        addFinding(makeFinding('SEC-010', filePath, lineNo, lineText.trim()));
      }
      if (DESTRUCTIVE_RE.test(lineText) && !isGuardrailPolicyLine) {
        addFinding(makeFinding('SEC-011', filePath, lineNo, lineText.trim()));
      }
      if (BIND_ALL_RE.test(lineText) && !isGuardrailPolicyLine) {
        addFinding(makeFinding('SEC-012', filePath, lineNo, lineText.trim()));
      }
      if (ABS_PATH_RE.test(lineText)) {
        addFinding(makeFinding('HYG-006', filePath, lineNo, lineText.trim()));
      }

      // Secret patterns — never retain secret prefix characters in reports
      for (const { label, re } of SECRET_REGEXES) {
        re.lastIndex = 0;
        const m = re.exec(lineText);
        if (m && !PLACEHOLDER_RE.test(m[0])) {
          addFinding(makeFinding('SEC-003', filePath, lineNo, `${label}: [REDACTED]`));
        }
      }

      // Track code fence bloat for markdown instruction/skill files
      if (fType === 'markdown') {
        if (/^\s*```/.test(lineText)) {
          if (!inFence) {
            inFence = true;
            fenceStartLine = lineNo;
            fenceLen = 0;
          } else {
            if (fenceLen > 35) {
              addFinding(makeFinding('TOK-004', filePath, fenceStartLine, `Code block ${fenceLen} lines`));
            }
            inFence = false;
          }
        } else if (inFence) {
          fenceLen += 1;
        }

        if (FILLER_RE.test(lineText)) {
          fillerHits += 1;
        }
      }
    }

    // Whole-file Obfuscated check (multiline Buffer.from + eval)
    if (OBFUSCATED_RE.test(content)) {
      const m = OBFUSCATED_RE.exec(content);
      addFinding(makeFinding('SEC-010', filePath, findLineNumber(content, m.index), m[0]));
    }

    if (fillerHits >= 2 || (fType === 'markdown' && lines.some((l) => l.trim().startsWith('-') && l.split(/\s+/).length > 120))) {
      addFinding(makeFinding('TOK-006', filePath, 1, 'Verbose instruction phrasing'));
    }

    // JSON parsing & MCP checks
    let parsedJson = null;
    if (isJsonConfig(filePath)) {
      try {
        parsedJson = JSON.parse(content);
      } catch (err) {
        addFinding(makeFinding('HYG-005', filePath, 1, err.message));
      }

      if (parsedJson) {
        checkSuspiciousEnvSecrets(parsedJson, filePath, content, addFinding);

        if (
          (Array.isArray(parsedJson.allowedTools) && parsedJson.allowedTools.includes('*')) ||
          (Array.isArray(parsedJson.autoApprove) && parsedJson.autoApprove.includes('*')) ||
          parsedJson.permissions?.defaultMode === 'bypassPermissions'
        ) {
          addFinding(makeFinding('SEC-006', filePath, 1, 'Wildcard allowedTools/autoApprove or bypassPermissions'));
        }

        if (isMcpConfig(filePath, parsedJson)) {
          const overhead = estimateMcpOverhead(parsedJson);
          mcpTokens += overhead.totalTokens;
          if (overhead.hasAlwaysLoad) hasAlwaysLoadMcp = true;

          const serversObj = parsedJson.mcpServers || parsedJson.servers || parsedJson.mcp?.servers || {};
          for (const srv of overhead.servers) {
            const rawCfg = serversObj && typeof serversObj[srv.name] === 'object' ? serversObj[srv.name] : {};
            const rawCommand = typeof rawCfg.command === 'string' ? rawCfg.command : '';
            const rawArgs = Array.isArray(rawCfg.args) ? rawCfg.args.map(String) : [];
            const rawUrl = typeof rawCfg.url === 'string' ? rawCfg.url : '';
            const commandBin = rawCommand ? rawCommand.split(/[\\/]/).pop() : '';
            const pubEntry = {
              ...srv,
              hasRemoteUrl: Boolean(rawUrl),
              commandBin: redactSecrets(commandBin),
              file: filePath,
              _rawCommand: rawCommand,
              _rawArgs: rawArgs,
              _rawUrl: rawUrl
            };
            if (options.includeRawConfig === true) {
              pubEntry.command = redactSecrets(rawCommand);
              pubEntry.args = rawArgs.map((a) => redactSecrets(a));
              pubEntry.url = redactSecrets(rawUrl);
            }
            mcpServersAll.push(pubEntry);
          }

          // Check unpinned npx -y / @latest inside MCP server definitions
          for (const [srvName, srvCfg] of Object.entries(serversObj)) {
            if (!srvCfg || typeof srvCfg !== 'object') continue;
            const cmdStr = `${srvCfg.command || ''} ${Array.isArray(srvCfg.args) ? srvCfg.args.join(' ') : ''}`.trim();
            if (UNPINNED_NPX_RE.test(cmdStr)) {
              const hasPinnedSemver = /@[0-9]+\.[0-9]+\.[0-9]+/.test(cmdStr);
              if (!hasPinnedSemver) {
                const idx = content.indexOf(srvName);
                addFinding(makeFinding('SEC-009', filePath, idx >= 0 ? findLineNumber(content, idx) : 1, `Unpinned MCP package specifier (${srvName})`));
              }
            }
          }
        }
      }
    }

    // Legacy .cursorrules check
    if (filePath.toLowerCase().endsWith('.cursorrules')) {
      addFinding(makeFinding('HYG-002', filePath, 1, '.cursorrules -> .cursor/rules/*.mdc'));
    }

    // Token classification & oversized checks
    if (isSkillFile(filePath)) {
      skillTokens += tokens;
      const hasManualGuard = /disable-model-invocation\s*:\s*true/i.test(content);
      if (tokens > 1500 && !hasManualGuard) {
        addFinding(makeFinding('TOK-005', filePath, 1, `${tokens} tokens without disable-model-invocation: true`));
      }
    } else if (isInstructionFile(filePath)) {
      instructionTokens += tokens;
      instructionFiles.push({ path: filePath, content, tokens });

      if (tokens > 2500) {
        addFinding(
          makeFinding('TOK-001', filePath, 1, `${tokens} estimated tokens`, {
            severity: tokens > 4500 ? 'high' : 'medium'
          })
        );
      }

      if (/\b(?:npm\s+(?:test|run)|pnpm\s+(?:test|run)|yarn\s+(?:test|run)|pytest|go\s+test|cargo\s+test|flutter\s+test|typecheck|vitest|jest)\b/i.test(content)) {
        hasVerificationSection = true;
      }
      if (/\b(?:never|forbid|forbidden|guardrail|do not|secret|\.env|보안|금지)\b/i.test(content)) {
        hasGuardrailSection = true;
      }

      if (/\bnpm\s+(?:install|run|test)\b/i.test(content)) detectedPackageManagers.add('npm');
      if (/\bpnpm\s+(?:install|run|test)\b/i.test(content)) detectedPackageManagers.add('pnpm');
      if (/\byarn\s+(?:install|run|test)\b/i.test(content)) detectedPackageManagers.add('yarn');
    }

    // Duplicate paragraph tracking across markdown files
    if (fType === 'markdown') {
      const blocks = content
        .split(/\n{2,}/)
        .map((b) => b.trim())
        .filter((b) => b.length >= 45 && !b.startsWith('#') && !b.startsWith('```'));
      for (const blk of blocks) {
        const norm = blk.replace(/\s+/g, ' ').toLowerCase();
        if (paragraphOwners.has(norm)) {
          const firstOwner = paragraphOwners.get(norm);
          const idx = content.indexOf(blk.slice(0, 24));
          addFinding(
            makeFinding(
              'TOK-003',
              filePath,
              idx >= 0 ? findLineNumber(content, idx) : 1,
              `Duplicate of ${firstOwner}: "${norm.slice(0, 60)}..."`
            )
          );
        } else {
          paragraphOwners.set(norm, filePath);
        }
      }
    }

    tokenBreakdown.push({
      path: filePath,
      type: fType,
      tokens,
      lines: lines.length
    });
  }

  // TOK-002: MCP schema bloat
  const activeMcpCount = mcpServersAll.filter((s) => !s.disabled).length;
  if (activeMcpCount > 5 || mcpTokens > 8000 || hasAlwaysLoadMcp) {
    const firstMcpFile = mcpServersAll[0]?.file || 'mcp.json';
    addFinding(
      makeFinding(
        'TOK-002',
        firstMcpFile,
        1,
        `${activeMcpCount} active MCP servers (~${mcpTokens.toLocaleString()} schema tokens${hasAlwaysLoadMcp ? ', alwaysLoad: true' : ''})`
      )
    );
  }

  // HYG-001: Cross-agent drift (missing peers or conflicting package managers)
  if (instructionFiles.length > 0) {
    const lowerPaths = instructionFiles.map((f) => f.path.toLowerCase());
    const hasClaude = lowerPaths.some((p) => p.endsWith('claude.md'));
    const hasAgents = lowerPaths.some((p) => p.endsWith('agents.md'));
    const hasCursor = lowerPaths.some((p) => p.endsWith('.mdc') || p.endsWith('.cursorrules'));

    if ((hasClaude && !hasAgents && !hasCursor) || detectedPackageManagers.size > 1) {
      const reason =
        detectedPackageManagers.size > 1
          ? `Conflicting package managers: ${[...detectedPackageManagers].join(', ')}`
          : 'CLAUDE.md present without synced AGENTS.md or .cursor/rules/*.mdc';
      addFinding(makeFinding('HYG-001', instructionFiles[0].path, 1, reason));
    }

    if (!hasVerificationSection) {
      addFinding(makeFinding('HYG-003', instructionFiles[0].path, 1, 'No test/typecheck command found'));
    }
    if (!hasGuardrailSection) {
      addFinding(makeFinding('HYG-004', instructionFiles[0].path, 1, 'No explicit security/forbidden actions section'));
    }
  }

  // Optional Team/Org policy evaluation (supports name-based & identity-pinned MCP rules)
  const policyViolations = [];
  if (options.policy && typeof options.policy === 'object') {
    const { maxTotalTokens, bannedMcps = [], allowedMcps } = options.policy;
    const totalContext = instructionTokens + mcpTokens;
    if (typeof maxTotalTokens === 'number' && totalContext > maxTotalTokens) {
      policyViolations.push({
        type: 'maxTotalTokens',
        message: `Context budget ${totalContext} exceeds org policy ceiling ${maxTotalTokens}`
      });
    }
    for (const srv of mcpServersAll) {
      if (srv.disabled) continue;
      if (bannedMcps.some((b) => srv.name.toLowerCase().includes(String(b).toLowerCase()))) {
        policyViolations.push({
          type: 'bannedMcp',
          message: `Banned MCP server "${srv.name}" in ${srv.file}`
        });
      }
      if (Array.isArray(allowedMcps) && allowedMcps.length > 0) {
        const matchedEntry = allowedMcps.find((entry) => {
          if (typeof entry === 'string') return srv.name.toLowerCase() === entry.toLowerCase();
          if (entry && typeof entry === 'object' && entry.name) {
            return srv.name.toLowerCase() === String(entry.name).toLowerCase();
          }
          return false;
        });
        if (!matchedEntry) {
          policyViolations.push({
            type: 'unapprovedMcp',
            message: `Unapproved MCP server "${srv.name}" in ${srv.file}`
          });
        } else {
          const srvCmd = srv._rawCommand !== undefined ? srv._rawCommand : '';
          const srvArgs = srv._rawArgs !== undefined ? srv._rawArgs : [];
          const srvUrl = srv._rawUrl !== undefined ? srv._rawUrl : '';
          const cmdStr = `${srvCmd} ${srvArgs.join(' ')}`.trim();
          if (UNPINNED_NPX_RE.test(cmdStr) && !/@[0-9]+\.[0-9]+\.[0-9]+/.test(cmdStr)) {
            policyViolations.push({
              type: 'unverifiedMcpIdentity',
              ruleId: 'POLICY-MCP-UNPINNED',
              server: srv.name,
              message: redactSecrets(`[POLICY-MCP-UNPINNED] MCP server "${srv.name}" in ${srv.file} uses unpinned package specifier`)
            });
          }
          if (srvUrl && HTTP_URL_RE.test(srvUrl)) {
            policyViolations.push({
              type: 'unverifiedMcpIdentity',
              ruleId: 'POLICY-MCP-HTTP',
              server: srv.name,
              message: redactSecrets(`[POLICY-MCP-HTTP] MCP server "${srv.name}" in ${srv.file} uses insecure non-TLS remote URL`)
            });
          }
          if (typeof matchedEntry === 'object') {
            if (matchedEntry.command && srvCmd !== matchedEntry.command) {
              policyViolations.push({
                type: 'unverifiedMcpIdentity',
                ruleId: 'POLICY-MCP-CMD',
                server: srv.name,
                message: redactSecrets(`[POLICY-MCP-CMD] MCP "${srv.name}" command mismatch against policy in ${srv.file}`)
              });
            }
            if (Array.isArray(matchedEntry.argsIncludes)) {
              const joined = srvArgs.join(' ');
              const missingArg = matchedEntry.argsIncludes.find((reqArg) => !joined.includes(reqArg));
              if (missingArg) {
                policyViolations.push({
                  type: 'unverifiedMcpIdentity',
                  ruleId: 'POLICY-MCP-ARGS',
                  server: srv.name,
                  message: redactSecrets(`[POLICY-MCP-ARGS] MCP "${srv.name}" args identity check failed in ${srv.file}`)
                });
              }
            }
            if (matchedEntry.urlPrefix && (!srvUrl || !srvUrl.startsWith(matchedEntry.urlPrefix))) {
              policyViolations.push({
                type: 'unverifiedMcpIdentity',
                ruleId: 'POLICY-MCP-URL',
                server: srv.name,
                message: redactSecrets(`[POLICY-MCP-URL] MCP "${srv.name}" URL prefix mismatch against policy in ${srv.file}`)
              });
            }
          }
        }
      }
    }
  }

  const sanitizedServers = mcpServersAll.map(({ _rawCommand, _rawArgs, _rawUrl, ...pub }) => pub);
  const unreadable = (Array.isArray(options.unreadableFiles) ? options.unreadableFiles : []).map((u) => ({
    path: redactSecrets(String(u.path || '')),
    reason: redactSecrets(String(u.reason || ''))
  }));
  let deduction = 0;
  const counts = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of findings) {
    counts[f.severity] = (counts[f.severity] || 0) + 1;
    deduction += SEVERITY_WEIGHTS[f.severity] || 0;
  }
  deduction += policyViolations.length * 10;

  const score = safeFiles.length === 0 ? null : Math.max(0, Math.min(100, 100 - deduction));
  const grade =
    score === null ? 'N/A' : score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 60 ? 'C' : score >= 40 ? 'D' : 'F';

  const monthlyCost = estimateMonthlyCost({
    instructionTokens,
    mcpTokens,
    turnsPerDay: options.turnsPerDay ?? 80,
    workDaysPerMonth: options.workDaysPerMonth ?? 22
  });

  // Sort findings by severity priority
  const order = { critical: 0, high: 1, medium: 2, low: 3 };
  findings.sort((a, b) => (order[a.severity] ?? 9) - (order[b.severity] ?? 9));

  return {
    score,
    grade,
    summary: {
      filesScanned: safeFiles.length,
      unreadableCount: unreadable.length,
      totalFindings: findings.length,
      ...counts,
      totalTokens,
      instructionTokens,
      mcpTokens,
      skillTokens
    },
    findings,
    unreadable,
    tokenBreakdown,
    mcpReport: {
      activeServers: activeMcpCount,
      totalTokens: mcpTokens,
      hasAlwaysLoad: hasAlwaysLoadMcp,
      servers: sanitizedServers
    },
    monthlyCost,
    policyViolations
  };
}
