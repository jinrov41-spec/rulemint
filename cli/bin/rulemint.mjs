#!/usr/bin/env node
/**
 * RuleMint CLI v1.0.1 — Zero-dependency AI Agent Config Auditor, Auto-Fixer & Compiler.
 * Node.js >=18.0.0 ESM
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { analyzeWorkspace, redactSecrets } from '../../core/scanner.mjs';
import { autoFixWorkspace } from '../../core/fixer.mjs';
import { compileRuleMintSpec } from '../../core/compiler.mjs';
import { toSarif } from '../../core/sarif.mjs';
import { STACK_PRESETS } from '../../core/presets.mjs';

const VERSION = '1.0.1';
const IGNORE_DIRS = new Set(['node_modules', '.git', 'dist', '.next', 'build', 'vendor', '.rulemint-backup', 'release', 'coverage']);

const SEVERITY_RANK = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4
};

const GRADE_RANK = {
  A: 4,
  B: 3,
  C: 2,
  D: 1,
  F: 0,
  'N/A': -1
};

function isAgentConfigFile(relPath) {
  const norm = relPath.replace(/\\/g, '/');
  const base = path.basename(norm);
  const lower = norm.toLowerCase();

  if (
    base === 'CLAUDE.md' ||
    base === 'AGENTS.md' ||
    base === 'SKILL.md' ||
    base === '.cursorrules' ||
    base === '.windsurfrules' ||
    base === 'copilot-instructions.md'
  ) {
    return true;
  }
  if (lower.includes('.cursor/rules/') && lower.endsWith('.mdc')) return true;
  if (lower.endsWith('.json')) {
    if (
      base.toLowerCase().includes('mcp') ||
      lower.endsWith('.claude/settings.json') ||
      base.toLowerCase().includes('hooks')
    ) {
      return true;
    }
  }
  return false;
}

function collectWorkspaceFiles(rootDir) {
  const absRoot = path.resolve(rootDir);
  if (!fs.existsSync(absRoot)) {
    throw new Error(`Target path does not exist: ${rootDir}`);
  }
  const rootLstat = fs.lstatSync(absRoot);
  if (rootLstat.isSymbolicLink()) {
    throw new Error(`Refusing symlink scan root: ${rootDir}`);
  }
  const rootStat = fs.statSync(absRoot);
  if (rootStat.isFile()) {
    const content = fs.readFileSync(absRoot, 'utf8');
    return { files: [{ path: path.basename(absRoot), content }], unreadable: [] };
  }
  if (!rootStat.isDirectory()) {
    throw new Error(`Target path is neither a file nor directory: ${rootDir}`);
  }

  const results = [];
  const unreadable = [];

  function walk(currentDir) {
    let entries;
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch (err) {
      const relDir = path.relative(absRoot, currentDir).replace(/\\/g, '/') || '.';
      unreadable.push({ path: relDir, reason: err.message });
      return;
    }
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      const relPath = path.relative(absRoot, fullPath).replace(/\\/g, '/');
      if (entry.isSymbolicLink()) {
        if (isAgentConfigFile(relPath)) {
          unreadable.push({ path: relPath, reason: 'Skipped symbolic link' });
        }
        continue;
      }
      if (entry.isDirectory()) {
        if (!IGNORE_DIRS.has(entry.name)) {
          walk(fullPath);
        }
      } else if (entry.isFile()) {
        if (isAgentConfigFile(relPath)) {
          try {
            const content = fs.readFileSync(fullPath, 'utf8');
            results.push({ path: relPath, content });
          } catch (err) {
            unreadable.push({ path: relPath, reason: err.message });
          }
        }
      }
    }
  }

  walk(absRoot);
  return { files: results, unreadable };
}

function parseFlags(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const eqIdx = arg.indexOf('=');
      if (eqIdx > -1) {
        flags[arg.slice(2, eqIdx)] = arg.slice(eqIdx + 1);
      } else {
        const key = arg.slice(2);
        const next = argv[i + 1];
        if (next && !next.startsWith('--')) {
          flags[key] = next;
          i += 1;
        } else {
          flags[key] = true;
        }
      }
    } else if (arg === '-h') {
      flags.help = true;
    } else if (arg === '-v') {
      flags.version = true;
    } else {
      positional.push(arg);
    }
  }
  return { positional, flags };
}

function loadPolicy(policyPath) {
  if (!policyPath) return undefined;
  const resolved = path.resolve(policyPath);
  return JSON.parse(fs.readFileSync(resolved, 'utf8'));
}

function atomicWriteFile(targetPath, content, mode = undefined) {
  let effectiveMode = mode;
  if (fs.existsSync(targetPath)) {
    const lst = fs.lstatSync(targetPath);
    if (lst.isSymbolicLink()) {
      throw new Error(`Refusing to overwrite symbolic link: ${targetPath}`);
    }
    if (effectiveMode === undefined) {
      effectiveMode = lst.mode & 0o777;
    }
  }
  const dir = path.dirname(targetPath);
  const tmpPath = path.join(dir, `.${path.basename(targetPath)}.rulemint-tmp-${process.pid}-${Date.now()}`);
  fs.writeFileSync(
    tmpPath,
    content,
    effectiveMode !== undefined ? { encoding: 'utf8', mode: effectiveMode } : { encoding: 'utf8' }
  );
  if (effectiveMode !== undefined) {
    try {
      fs.chmodSync(tmpPath, effectiveMode);
    } catch {
      // Ignore on unsupported filesystems
    }
  }
  fs.renameSync(tmpPath, targetPath);
}

function printHelp() {
  console.log(`RuleMint v${VERSION} — AI Agent Security Auditor, Token Profiler & Rule Compiler

Usage:
  rulemint scan [dir] [--json] [--sarif <out.sarif>] [--policy <file>] [--fail-on critical|high|medium|low] [--min-grade A|B|C|D] [--max-tokens <n>] [--lang en|ko] [--ci]
  rulemint fix [dir] [--dry-run] [--write] [--no-backup] [--keep-raw-backup]
  rulemint compile <spec.yaml> [--out <dir>] [--max-tokens <n>] [--strict-budget]
  rulemint budget [dir]
  rulemint doctor [dir] [--require-hooks]
  rulemint init [preset] [--out <dir>]
  rulemint presets
  rulemint --help | --version
`);
}

function printHumanScan(result, lang = 'en') {
  const isKo = lang === 'ko';
  console.log(`\n=== RuleMint Audit Report ===`);
  if (result.score === null) {
    console.log(`Score: N/A (Grade N/A — 0 AI agent configuration files scanned)`);
  } else {
    console.log(`Score: ${result.score}/100 (Grade ${result.grade})`);
  }
  console.log(
    `Files: ${result.summary.filesScanned} | Unreadable: ${result.summary.unreadableCount || 0} | Findings: ${result.summary.totalFindings} ` +
      `(Critical: ${result.summary.critical}, High: ${result.summary.high}, Medium: ${result.summary.medium}, Low: ${result.summary.low})`
  );
  console.log(
    `Tokens/Turn: ${(result.summary.instructionTokens + result.summary.mcpTokens).toLocaleString()} ` +
      `(Instructions: ${result.summary.instructionTokens.toLocaleString()}, MCP Schemas: ${result.summary.mcpTokens.toLocaleString()})`
  );

  if (result.findings.length > 0) {
    console.log('\nFindings:');
    for (const f of result.findings) {
      const title = f.title?.[isKo ? 'ko' : 'en'] || f.ruleId;
      console.log(`  [${f.severity.toUpperCase()}] ${f.ruleId} (${f.file}:${f.line}) — ${title}`);
      if (f.snippet) console.log(`    Detail: ${redactSecrets(f.snippet)}`);
    }
  }

  if (result.unreadable && result.unreadable.length > 0) {
    console.log('\nSkipped / Unreadable Paths:');
    for (const u of result.unreadable) {
      console.log(`  [WARN] ${u.path}: ${u.reason}`);
    }
  }

  if (result.policyViolations.length > 0) {
    console.log('\nPolicy Violations:');
    for (const v of result.policyViolations) {
      console.log(`  [POLICY] ${v.type}: ${redactSecrets(v.message)}`);
    }
  }
  console.log('');
}

function runScan(dir, flags) {
  const { files, unreadable } = collectWorkspaceFiles(dir);
  const policy = flags.policy ? loadPolicy(flags.policy) : undefined;
  const maxTokensFlag = flags['max-tokens'] ? Number(flags['max-tokens']) : undefined;
  const mergedPolicy = maxTokensFlag ? { ...(policy || {}), maxTotalTokens: maxTokensFlag } : policy;

  const result = analyzeWorkspace(files, { policy: mergedPolicy, unreadableFiles: unreadable });

  if (flags.sarif) {
    const sarifOut = toSarif(result, VERSION);
    const outPath = path.resolve(String(flags.sarif));
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    atomicWriteFile(outPath, JSON.stringify(sarifOut, null, 2) + '\n');
  }

  if (flags.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    printHumanScan(result, flags.lang === 'ko' ? 'ko' : 'en');
  }

  if (result.policyViolations.length > 0) {
    process.exitCode = 1;
    return;
  }

  if (flags.ci && (result.summary.filesScanned === 0 || (result.unreadable && result.unreadable.length > 0))) {
    console.error(
      result.summary.filesScanned === 0
        ? 'RuleMint CI Error: 0 AI config files scanned; refusing pass in --ci mode.'
        : `RuleMint CI Error: ${result.unreadable.length} unreadable path(s) encountered in --ci mode.`
    );
    process.exitCode = 1;
    return;
  }

  if (flags['min-grade']) {
    const reqGrade = String(flags['min-grade']).toUpperCase();
    const minRank = GRADE_RANK[reqGrade] ?? 3;
    const actualRank = GRADE_RANK[result.grade] ?? -1;
    if (actualRank < minRank) {
      process.exitCode = 1;
      return;
    }
  }

  if (flags['fail-on']) {
    const threshold = SEVERITY_RANK[String(flags['fail-on']).toLowerCase()] || 3;
    const hit = result.findings.some((f) => (SEVERITY_RANK[f.severity] || 0) >= threshold);
    if (hit) process.exitCode = 1;
  }
}

function ensureBackupGitignored(rootDir) {
  const gitignorePath = path.join(rootDir, '.gitignore');
  const entry = '.rulemint-backup/';
  let existing = '';
  if (fs.existsSync(gitignorePath)) {
    existing = fs.readFileSync(gitignorePath, 'utf8');
    const lines = existing.split(/\r?\n/).map((line) => line.trim());
    if (lines.some((line) => /^\.?\/?\.rulemint-backup\/?$/.test(line))) {
      return false;
    }
  }
  const prefix = existing && !existing.endsWith('\n') ? '\n' : '';
  const block = `${existing ? `${prefix}\n` : ''}# RuleMint plaintext fix backups (may contain original secrets)\n${entry}\n`;
  fs.writeFileSync(gitignorePath, existing + block, 'utf8');
  return true;
}

function runFix(dir, flags) {
  const absRoot = path.resolve(dir);
  const { files } = collectWorkspaceFiles(absRoot);
  const workDir = fs.statSync(absRoot).isFile() ? path.dirname(absRoot) : absRoot;
  const { fixedFiles, envExample, changesSummary } = autoFixWorkspace(files);

  if (changesSummary.length === 0) {
    console.log('RuleMint Fix: Workspace is already clean. No changes needed.');
    return;
  }

  console.log('RuleMint Fix Summary:');
  for (const line of changesSummary) {
    console.log(`  - ${redactSecrets(line)}`);
  }

  if (!flags.write) {
    console.log('\nDry-run only. Re-run with `--write` to apply changes (creates `.rulemint-backup/`, or pass `--no-backup`).');
    return;
  }

  const noBackup = Boolean(flags['no-backup']);
  const keepRawBackup = Boolean(flags['keep-raw-backup']);
  const backupRoot = path.join(workDir, '.rulemint-backup');
  const backupDir = path.join(backupRoot, String(Date.now()));
  if (!noBackup) {
    if (fs.existsSync(backupRoot)) {
      if (fs.lstatSync(backupRoot).isSymbolicLink()) {
        throw new Error(`Refusing symlink backup directory: ${backupRoot}`);
      }
      try {
        fs.chmodSync(backupRoot, 0o700);
      } catch {
        // Ignore on unsupported filesystems
      }
    } else {
      fs.mkdirSync(backupRoot, { recursive: true, mode: 0o700 });
    }
    fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });
  }

  for (const item of fixedFiles) {
    if (!item.changed) continue;
    const targetPath = path.join(workDir, item.path);
    if (fs.lstatSync(targetPath).isSymbolicLink()) {
      throw new Error(`Refusing to modify symbolic link target: ${item.path}`);
    }
    if (!noBackup) {
      const backupPath = path.join(backupDir, item.path);
      fs.mkdirSync(path.dirname(backupPath), { recursive: true, mode: 0o700 });
      const origRaw = fs.readFileSync(targetPath, 'utf8');
      const backupBody = keepRawBackup ? origRaw : redactSecrets(origRaw);
      atomicWriteFile(backupPath, backupBody, 0o600);
    }
    atomicWriteFile(targetPath, item.content);
  }

  if (envExample) {
    atomicWriteFile(path.join(workDir, '.env.rulemint.example'), envExample, 0o600);
    console.log('Created .env.rulemint.example');
  }

  if (noBackup) {
    console.log('Applied fixes without creating .rulemint-backup/ (--no-backup).');
  } else {
    const addedGitignore = ensureBackupGitignored(workDir);
    console.log(`Applied fixes safely. Backups saved in ${path.relative(workDir, backupDir)}`);
    if (addedGitignore) {
      console.log('Added .rulemint-backup/ to .gitignore.');
    }
    console.log(
      keepRawBackup
        ? 'Warning: --keep-raw-backup preserved original unredacted secrets in .rulemint-backup/; remove after verification.'
        : 'Security note: Backup files inside .rulemint-backup/ have secrets redacted automatically.'
    );
  }
}

function runCompile(specPath, flags) {
  if (!specPath) {
    console.error('Error: Missing <spec.yaml> path.');
    process.exitCode = 2;
    return;
  }
  const absSpec = path.resolve(specPath);
  const yamlText = fs.readFileSync(absSpec, 'utf8');
  const maxTokens = flags['max-tokens'] ? Number(flags['max-tokens']) : 2000;
  const strictBudget = Boolean(flags['strict-budget']);
  const compiled = compileRuleMintSpec(yamlText, { maxTokens, strictBudget: false });

  if (strictBudget && !compiled.withinBudget) {
    console.error(
      `Error: Max compiled file token count (${compiled.perFileMaxTokens}) exceeds strict budget (${compiled.maxTokens}).`
    );
    process.exitCode = 1;
    return;
  }

  const outDir = path.resolve(flags.out ? String(flags.out) : path.dirname(absSpec));
  for (const f of compiled.files) {
    const dest = path.join(outDir, f.path);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    atomicWriteFile(dest, f.content);
  }

  console.log(`Compiled ${compiled.files.length} agent files into ${outDir}`);
  for (const f of compiled.files) {
    console.log(`  - ${f.path} (${f.tokens} tokens)`);
  }
  if (!compiled.withinBudget) {
    console.warn(`Warning: Max file token count (${compiled.perFileMaxTokens}) exceeds budget (${compiled.maxTokens}).`);
  }
}

function runBudget(dir) {
  const { files } = collectWorkspaceFiles(dir);
  const result = analyzeWorkspace(files);

  console.log('\n=== RuleMint Context Token & Cost Budget ===');
  for (const item of result.tokenBreakdown) {
    console.log(`  ${item.path.padEnd(36)} ${String(item.tokens).padStart(6)} tokens  (${item.lines} lines)`);
  }

  if (result.mcpReport.servers.length > 0) {
    console.log('\nMCP Server Schema Overhead:');
    for (const s of result.mcpReport.servers) {
      const status = s.disabled ? 'disabled' : s.alwaysLoad ? 'alwaysLoad:true!' : 'on-demand';
      console.log(`  ${s.name.padEnd(24)} ~${String(s.estTokens).padStart(5)} tokens  (${s.estTools} tools, ${status})`);
    }
  }

  console.log(`\nEstimated Monthly Input Cost (${result.monthlyCost.monthlyTurns} turns/mo, 70% cache hit):`);
  for (const m of result.monthlyCost.models) {
    console.log(`  ${m.name.padEnd(24)} $${m.blendedUsd.toFixed(2).padStart(6)}/mo  (~₩${m.blendedKrw.toLocaleString()}/mo)`);
  }
  console.log('');
}

function runDoctor(dir = '.', flags = {}) {
  const absDir = path.resolve(dir);
  const issues = [];
  const checks = [];
  const requireHooks = Boolean(flags['require-hooks']);

  const nodeMajor = Number(process.versions.node.split('.')[0]);
  if (nodeMajor >= 18) {
    checks.push(`PASS: Node.js v${process.versions.node} (>=18 required)`);
  } else {
    issues.push(`Node.js v${process.versions.node} is below supported >=18.0.0`);
  }

  const cliFile = fileURLToPath(import.meta.url);
  const scannerFile = path.resolve(path.dirname(cliFile), '../../core/scanner.mjs');
  if (fs.existsSync(scannerFile)) {
    checks.push(`PASS: Core scanner available at ${scannerFile}`);
  } else {
    issues.push(`Core scanner missing: ${scannerFile}`);
  }

  const requiredPreHooks = {
    'block-destructive-bash.mjs': ['Bash', 'PowerShell'],
    'block-secret-exfil.mjs': ['Bash', 'PowerShell', 'mcp__'],
    'protect-sensitive-paths.mjs': ['Read', 'Edit', 'Write', 'Grep', 'Glob', 'Bash', 'PowerShell', 'mcp__']
  };
  const settingsPath = path.join(absDir, '.claude', 'settings.json');
  if (!fs.existsSync(settingsPath)) {
    const msg = `No ${path.relative(absDir, settingsPath)} in workspace (runtime hooks not installed here yet)`;
    if (requireHooks) {
      issues.push(`${msg} [--require-hooks enabled]`);
    } else {
      checks.push(`INFO: ${msg}`);
    }
  } else {
    try {
      const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
      const preTool = settings.hooks?.PreToolUse;
      const userPrompt = settings.hooks?.UserPromptSubmit;
      const hookMatchersByScript = new Map();
      let allHooksFailClosed = true;

      if (!Array.isArray(preTool) || preTool.length === 0) {
        issues.push('.claude/settings.json has no PreToolUse hook entries');
        allHooksFailClosed = false;
      } else {
        for (const group of preTool) {
          const groupMatcher = String(group.matcher || '');
          for (const h of group.hooks || []) {
            if (h.onFailure !== 'block') {
              allHooksFailClosed = false;
              issues.push(`PreToolUse hook "${h.command || 'unknown'}" lacks "onFailure": "block"`);
            }
            const cmd = String(h.command || '');
            const m = cmd.match(/\bnode\s+([^\s'"]+)/);
            if (m) {
              const scriptBase = path.basename(m[1]);
              if (!hookMatchersByScript.has(scriptBase)) hookMatchersByScript.set(scriptBase, []);
              hookMatchersByScript.get(scriptBase).push(groupMatcher);
              const hookPath = path.resolve(absDir, m[1]);
              if (!fs.existsSync(hookPath)) {
                issues.push(`Configured PreToolUse hook file not found: ${m[1]}`);
              } else {
                checks.push(`PASS: Found PreToolUse hook ${m[1]} (matcher: ${groupMatcher || 'none'}, onFailure: ${h.onFailure || 'unset'})`);
              }
            }
          }
        }
        for (const [reqScript, reqTools] of Object.entries(requiredPreHooks)) {
          if (!hookMatchersByScript.has(reqScript)) {
            issues.push(`Missing required PreToolUse hook: ${reqScript}`);
            continue;
          }
          const boundMatcher = hookMatchersByScript.get(reqScript).join('|');
          const missingTools = reqTools.filter((tok) => !boundMatcher.includes(tok));
          if (missingTools.length > 0) {
            issues.push(`Hook ${reqScript} group matcher lacks required tools: ${missingTools.join(', ')}`);
          } else {
            checks.push(`PASS: ${reqScript} bound to required tools (${reqTools.join(', ')})`);
          }
        }
      }

      if (!Array.isArray(userPrompt) || userPrompt.length === 0) {
        issues.push('.claude/settings.json lacks UserPromptSubmit budget hook (enforce-context-budget.mjs)');
      } else {
        let foundBudget = false;
        for (const group of userPrompt) {
          for (const h of group.hooks || []) {
            if (h.onFailure !== 'block') {
              allHooksFailClosed = false;
              issues.push(`UserPromptSubmit hook "${h.command || 'unknown'}" lacks "onFailure": "block"`);
            }
            const cmd = String(h.command || '');
            const m = cmd.match(/\bnode\s+([^\s'"]+)/);
            if (m) {
              if (path.basename(m[1]) === 'enforce-context-budget.mjs') foundBudget = true;
              const hookPath = path.resolve(absDir, m[1]);
              if (!fs.existsSync(hookPath)) {
                issues.push(`Configured UserPromptSubmit hook file not found: ${m[1]}`);
              } else {
                const candidateCores = [
                  path.resolve(path.dirname(hookPath), '../core/scanner.mjs'),
                  path.resolve(path.dirname(hookPath), '../../core/scanner.mjs')
                ];
                if (!candidateCores.some((p) => fs.existsSync(p))) {
                  issues.push(`Budget hook ${m[1]} lacks core/scanner.mjs next to hooks/ (copy core/ alongside hooks/)`);
                } else {
                  checks.push(`PASS: Found UserPromptSubmit hook ${m[1]} + core/scanner.mjs (onFailure: ${h.onFailure || 'unset'})`);
                }
              }
            }
          }
        }
        if (!foundBudget) {
          issues.push('UserPromptSubmit does not invoke enforce-context-budget.mjs');
        }
      }

      if (allHooksFailClosed) {
        checks.push('PASS: Fail-closed "onFailure": "block" configured on all hooks');
        checks.push('INFO: Runtime Claude Code version (>=2.1.295 required for onFailure:"block") cannot be checked offline — verify with `claude --version`.');
      }
    } catch (err) {
      issues.push(`.claude/settings.json invalid JSON: ${redactSecrets(err.message)}`);
    }
  }

  console.log('\n=== RuleMint Doctor ===');
  for (const c of checks) console.log(`  ${c}`);
  if (issues.length > 0) {
    console.log('\nIssues Detected:');
    for (const issue of issues) console.log(`  [FAIL] ${issue}`);
    console.log('');
    process.exitCode = 1;
    return;
  }
  console.log('\nAll RuleMint diagnostics passed.\n');
}

function runInit(presetId = 'nextjs-ts', flags) {
  const preset = STACK_PRESETS.find((p) => p.id === presetId) || STACK_PRESETS[0];
  const outDir = path.resolve(flags.out ? String(flags.out) : '.');
  fs.mkdirSync(outDir, { recursive: true });

  const specPath = path.join(outDir, 'rulemint.yaml');
  fs.writeFileSync(specPath, preset.yaml, 'utf8');
  const compiled = compileRuleMintSpec(preset.yaml);
  for (const f of compiled.files) {
    const dest = path.join(outDir, f.path);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, f.content, 'utf8');
  }
  console.log(`Initialized preset "${preset.id}" in ${outDir} (rulemint.yaml + ${compiled.files.length} compiled files).`);
}

function runPresets() {
  console.log('Available RuleMint Stack Presets:');
  for (const p of STACK_PRESETS) {
    console.log(`  - ${p.id.padEnd(22)} ${p.name.en} / ${p.name.ko}`);
  }
}

const { positional, flags } = parseFlags(process.argv.slice(2));
if (flags.version) {
  console.log(`rulemint v${VERSION}`);
  process.exit(0);
}
const cmd = positional[0];
if (!cmd || flags.help) {
  printHelp();
  process.exit(0);
}

try {
  switch (cmd) {
    case 'scan':
      runScan(positional[1] || '.', flags);
      break;
    case 'fix':
      runFix(positional[1] || '.', flags);
      break;
    case 'compile':
      runCompile(positional[1], flags);
      break;
    case 'budget':
      runBudget(positional[1] || '.');
      break;
    case 'doctor':
      runDoctor(positional[1] || '.', flags);
      break;
    case 'init':
      runInit(positional[1] || 'nextjs-ts', flags);
      break;
    case 'presets':
      runPresets();
      break;
    default:
      console.error(`Unknown command: ${cmd}`);
      printHelp();
      process.exitCode = 2;
  }
} catch (err) {
  console.error(`RuleMint Error: ${redactSecrets(err.message)}`);
  process.exitCode = 2;
}
