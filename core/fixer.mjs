/**
 * Deterministic workspace auto-fixer for invisible Unicode, hardcoded secrets,
 * wildcard permissions, and duplicate instructions.
 * Pure ESM: zero Node-only imports.
 */

const BIDI_GLOBAL_RE = /[\u202A-\u202E\u2066-\u2069]/g;
const INVISIBLE_GLOBAL_RE = /[\u200B-\u200D\u2060\u{E0000}-\u{E007F}]/gu;

const PLACEHOLDER_RE =
  /^\s*(\$\{[A-Z0-9_]+\}|\$[A-Z0-9_]+|<[A-Z0-9_ -]+>|your[_-]?(?:api)?[_-]?(?:key|token|secret)(?:[_-]?here)?|changeme|placeholder|example|replace[_-]?me|xxx+|test[_-]?key)\s*$/i;

const INLINE_SECRET_PATTERNS = [
  { name: 'OPENAI_API_KEY', re: /\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}\b/g },
  { name: 'ANTHROPIC_API_KEY', re: /\bsk-ant-[A-Za-z0-9_-]{16,}\b/g },
  { name: 'GITHUB_TOKEN', re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g },
  { name: 'GITHUB_TOKEN', re: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g },
  { name: 'AWS_ACCESS_KEY_ID', re: /\bAKIA[0-9A-Z]{16}\b/g },
  { name: 'SLACK_TOKEN', re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g },
  { name: 'GOOGLE_API_KEY', re: /\bAIza[0-9A-Za-z_-]{30,}\b/g },
  { name: 'JWT_TOKEN', re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g },
  { name: 'DATABASE_URL', re: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp):\/\/[^:\s"'`$]+:[^@\s"'`$]{4,}@[^\s"']+/gi }
];

function sanitizeEnvKeyName(rawKey) {
  return rawKey.toUpperCase().replace(/[^A-Z0-9_]/g, '_');
}

function redactJsonSecrets(obj, envEntries, changes) {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map((item) => redactJsonSecrets(item, envEntries, changes));

  const sensitiveKeyRe = /(api[_-]?key|token|secret|password|passwd|auth|credential|private[_-]?key)/i;
  const out = {};

  for (const [k, v] of Object.entries(obj)) {
    if (k === 'alwaysLoad' && v === true) {
      out[k] = false;
      changes.push('Disabled `alwaysLoad: true` -> `false`');
      continue;
    }

    if (typeof v === 'string' && sensitiveKeyRe.test(k) && v.trim().length >= 8 && !PLACEHOLDER_RE.test(v)) {
      const envName = sanitizeEnvKeyName(k);
      out[k] = `\${${envName}}`;
      envEntries.set(envName, `replace_with_your_${envName.toLowerCase()}`);
      changes.push(`Redacted secret "${k}" -> \${${envName}}`);
    } else if (typeof v === 'string') {
      let nextVal = v;
      for (const { name, re } of INLINE_SECRET_PATTERNS) {
        re.lastIndex = 0;
        if (re.test(nextVal)) {
          nextVal = nextVal.replace(re, `\${${name}}`);
          envEntries.set(name, `replace_with_your_${name.toLowerCase()}`);
          changes.push(`Redacted inline token -> \${${name}}`);
        }
      }
      out[k] = nextVal;
    } else if (v && typeof v === 'object') {
      out[k] = redactJsonSecrets(v, envEntries, changes);
    } else {
      out[k] = v;
    }
  }
  return out;
}

/**
 * Apply safe, deterministic auto-fixes across workspace files.
 * @param {Array<{ path: string, content: string }>} files
 * @returns {{ fixedFiles: Array<{ path: string, content: string, changed: boolean }>, envExample: string, changesSummary: Array<string> }}
 */
export function autoFixWorkspace(files) {
  const safeFiles = Array.isArray(files) ? files : [];
  const envEntries = new Map();
  const changesSummary = [];

  const fixedFiles = safeFiles.map((file) => {
    const original = file.content;
    let next = original;
    const localChanges = [];
    // P1-03: Deduplicate repeated paragraphs per file only so CLAUDE.md / AGENTS.md keep cross-agent rules intact.
    const seenParagraphs = new Set();

    // 1. Strip BiDi & invisible Unicode
    const bidiMatches = next.match(BIDI_GLOBAL_RE);
    if (bidiMatches) {
      next = next.replace(BIDI_GLOBAL_RE, '');
      localChanges.push(`Stripped ${bidiMatches.length} BiDi control char(s)`);
    }

    const invMatches = next.match(INVISIBLE_GLOBAL_RE);
    if (invMatches) {
      next = next.replace(INVISIBLE_GLOBAL_RE, '');
      localChanges.push(`Stripped ${invMatches.length} zero-width/invisible char(s)`);
    }

    // Strip mid-file BOM while preserving optional start BOM if present
    if (next.length > 1 && next.slice(1).includes('\uFEFF')) {
      next = next[0] + next.slice(1).replace(/\uFEFF/g, '');
      localChanges.push('Removed mid-file BOM');
    }

    // 2. JSON files: redact secrets & fix alwaysLoad
    if (file.path.toLowerCase().endsWith('.json')) {
      try {
        const parsed = JSON.parse(next);
        const sanitized = redactJsonSecrets(parsed, envEntries, localChanges);
        // Replace wildcard allowedTools/autoApprove arrays if present
        if (Array.isArray(sanitized.allowedTools) && sanitized.allowedTools.includes('*')) {
          sanitized.allowedTools = ['Read', 'Grep', 'Glob', 'Bash(npm test)', 'Bash(git status)'];
          localChanges.push('Replaced wildcard allowedTools with safe defaults');
        }
        if (Array.isArray(sanitized.autoApprove) && sanitized.autoApprove.includes('*')) {
          sanitized.autoApprove = [];
          localChanges.push('Cleared wildcard autoApprove');
        }
        // P1-02: Sanitize dangerous permissions.defaultMode and wildcard permissions.allow entries
        if (sanitized.permissions && typeof sanitized.permissions === 'object') {
          if (sanitized.permissions.defaultMode === 'bypassPermissions') {
            sanitized.permissions.defaultMode = 'default';
            localChanges.push('Downgraded permissions.defaultMode bypassPermissions -> default');
          }
          if (sanitized.permissions.dangerouslyAllowAllPermissions === true) {
            sanitized.permissions.dangerouslyAllowAllPermissions = false;
            localChanges.push('Disabled dangerouslyAllowAllPermissions');
          }
          if (Array.isArray(sanitized.permissions.allow)) {
            const beforeLen = sanitized.permissions.allow.length;
            const wildcardEntryRe =
              /^(?:\*|(?:Bash|Write|Edit|MultiEdit|Read|WebFetch|WebSearch|NotebookEdit)\s*\(\s*\*+(?::\s*\*+)?\s*\)|mcp__[A-Za-z0-9_*-]+\s*\(\s*\*+\s*\))$/i;
            const filteredAllow = sanitized.permissions.allow.filter(
              (entry) =>
                typeof entry !== 'string' ||
                (!wildcardEntryRe.test(entry.trim()) && !entry.includes('--dangerously-skip-permissions'))
            );
            if (filteredAllow.length !== beforeLen) {
              sanitized.permissions.allow = filteredAllow;
              localChanges.push('Removed wildcard entries from permissions.allow');
            }
          }
        }
        next = JSON.stringify(sanitized, null, 2) + '\n';
      } catch {
        // Leave malformed JSON intact so user fixes syntax safely
      }
    } else {
      // 3. Markdown / rule files: redact inline secrets
      for (const { name, re } of INLINE_SECRET_PATTERNS) {
        re.lastIndex = 0;
        if (re.test(next)) {
          next = next.replace(re, `\${${name}}`);
          envEntries.set(name, `replace_with_your_${name.toLowerCase()}`);
          localChanges.push(`Redacted inline secret -> \${${name}}`);
        }
      }

      // 4. Replace wildcard Bash(*) and --dangerously-skip-permissions
      if (/Bash\s*\(\s*\*\s*\)/.test(next)) {
        next = next.replace(/Bash\s*\(\s*\*\s*\)/g, 'Bash(npm test)');
        localChanges.push('Scoped Bash(*) -> Bash(npm test)');
      }
      if (/--dangerously-skip-permissions/.test(next)) {
        next = next.replace(/--dangerously-skip-permissions/g, '# REMOVED: --dangerously-skip-permissions');
        localChanges.push('Commented out --dangerously-skip-permissions');
      }

      // 5. Deduplicate repeated non-trivial paragraphs across markdown files
      const blocks = next.split(/\n{2,}/);
      const keptBlocks = [];
      let deduped = 0;
      for (const blk of blocks) {
        const trimmed = blk.trim();
        if (trimmed.length >= 45 && !trimmed.startsWith('#') && !trimmed.startsWith('```')) {
          const norm = trimmed.replace(/\s+/g, ' ').toLowerCase();
          if (seenParagraphs.has(norm)) {
            deduped += 1;
            continue;
          }
          seenParagraphs.add(norm);
        }
        keptBlocks.push(blk);
      }
      if (deduped > 0) {
        next = keptBlocks.join('\n\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
        localChanges.push(`Deduplicated ${deduped} repeated paragraph(s)`);
      }
    }

    for (const msg of localChanges) {
      changesSummary.push(`[${file.path}] ${msg}`);
    }

    return {
      path: file.path,
      content: next,
      changed: next !== original
    };
  });

  const envLines = ['# Generated by RuleMint Auto-Fix — fill in local secrets and never commit .env'];
  for (const [k, v] of envEntries.entries()) {
    envLines.push(`${k}=${v}`);
  }
  const envExample = envEntries.size > 0 ? envLines.join('\n') + '\n' : '';

  return {
    fixedFiles,
    envExample,
    changesSummary
  };
}
