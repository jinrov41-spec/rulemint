#!/usr/bin/env node
/**
 * RuleMint CLI v1.0.0 — Zero-dependency AI Agent Config Auditor, Auto-Fixer & Compiler.
 * Node.js >=18.0.0 ESM
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { analyzeWorkspace } from '../../core/scanner.mjs';
import { autoFixWorkspace } from '../../core/fixer.mjs';
import { compileRuleMintSpec } from '../../core/compiler.mjs';
import { toSarif } from '../../core/sarif.mjs';
import { STACK_PRESETS } from '../../core/presets.mjs';

const VERSION = '1.0.0';
const IGNORE_DIRS = new Set(['node_modules', '.git', 'dist', '.next', 'build', 'vendor', '.rulemint-backup', 'release', 'coverage']);

const SEVERITY_RANK = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4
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
  const rootStat = fs.statSync(absRoot);
  if (rootStat.isFile()) {
    const content = fs.readFileSync(absRoot, 'utf8');
    return [{ path: path.basename(absRoot), content }];
  }
  if (!rootStat.isDirectory()) {
    throw new Error(`Target path is neither a file nor directory: ${rootDir}`);
  }

  const results = [];

  function walk(currentDir) {
    let entries;
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (!IGNORE_DIRS.has(entry.name)) {
          walk(path.join(currentDir, entry.name));
        }
      } else if (entry.isFile()) {
        const fullPath = path.join(currentDir, entry.name);
        const relPath = path.relative(absRoot, fullPath).replace(/\\/g, '/');
        if (isAgentConfigFile(relPath)) {
          try {
            const content = fs.readFileSync(fullPath, 'utf8');
            results.push({ path: relPath, content });
          } catch {
            // Skip unreadable file
          }
        }
      }
    }
  }

  walk(absRoot);
  return results;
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

function printHelp() {
  console.log(`RuleMint v${VERSION} — AI Agent Security Auditor, Token Profiler & Rule Compiler

Usage:
  rulemint scan [dir] [--json] [--sarif <out.sarif>] [--policy <file>] [--fail-on critical|high|medium|low] [--max-tokens <n>] [--lang en|ko] [--ci]
  rulemint fix [dir] [--dry-run] [--write] [--no-backup]
  rulemint compile <spec.yaml> [--out <dir>] [--max-tokens <n>]
  rulemint budget [dir]
  rulemint init [preset] [--out <dir>]
  rulemint presets
  rulemint --help | --version
`);
}

function printHumanScan(result, lang = 'en') {
  const isKo = lang === 'ko';
  console.log(`\n=== RuleMint Audit Report ===`);
  console.log(`Score: ${result.score}/100 (Grade ${result.grade})`);
  console.log(
    `Files: ${result.summary.filesScanned} | Findings: ${result.summary.totalFindings} ` +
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
      if (f.snippet) console.log(`    Detail: ${f.snippet}`);
    }
  }

  if (result.policyViolations.length > 0) {
    console.log('\nPolicy Violations:');
    for (const v of result.policyViolations) {
      console.log(`  [POLICY] ${v.type}: ${v.message}`);
    }
  }
  console.log('');
}

function runScan(dir, flags) {
  const files = collectWorkspaceFiles(dir);
  const policy = flags.policy ? loadPolicy(flags.policy) : undefined;
  const maxTokensFlag = flags['max-tokens'] ? Number(flags['max-tokens']) : undefined;
  const mergedPolicy = maxTokensFlag ? { ...(policy || {}), maxTotalTokens: maxTokensFlag } : policy;

  const result = analyzeWorkspace(files, { policy: mergedPolicy });

  if (flags.sarif) {
    const sarifOut = toSarif(result, VERSION);
    const outPath = path.resolve(String(flags.sarif));
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(sarifOut, null, 2) + '\n', 'utf8');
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
  const files = collectWorkspaceFiles(absRoot);
  const workDir = fs.statSync(absRoot).isFile() ? path.dirname(absRoot) : absRoot;
  const { fixedFiles, envExample, changesSummary } = autoFixWorkspace(files);

  if (changesSummary.length === 0) {
    console.log('RuleMint Fix: Workspace is already clean. No changes needed.');
    return;
  }

  console.log('RuleMint Fix Summary:');
  for (const line of changesSummary) {
    console.log(`  - ${line}`);
  }

  if (!flags.write) {
    console.log('\nDry-run only. Re-run with `--write` to apply changes (creates `.rulemint-backup/`, or pass `--no-backup`).');
    return;
  }

  const noBackup = Boolean(flags['no-backup']);
  const backupRoot = path.join(workDir, '.rulemint-backup');
  const backupDir = path.join(backupRoot, String(Date.now()));
  if (!noBackup) {
    fs.mkdirSync(backupRoot, { recursive: true, mode: 0o700 });
    fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });
  }

  for (const item of fixedFiles) {
    if (!item.changed) continue;
    const targetPath = path.join(workDir, item.path);
    if (!noBackup) {
      const backupPath = path.join(backupDir, item.path);
      fs.mkdirSync(path.dirname(backupPath), { recursive: true, mode: 0o700 });
      fs.copyFileSync(targetPath, backupPath);
      try {
        fs.chmodSync(backupPath, 0o600);
      } catch {
        // Ignore chmod unsupported filesystems
      }
    }
    fs.writeFileSync(targetPath, item.content, 'utf8');
  }

  if (envExample) {
    fs.writeFileSync(path.join(workDir, '.env.rulemint.example'), envExample, 'utf8');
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
    console.warn('Warning: .rulemint-backup/ retains original unredacted files; delete it once you verify the changes.');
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
  const compiled = compileRuleMintSpec(yamlText, { maxTokens });

  const outDir = path.resolve(flags.out ? String(flags.out) : path.dirname(absSpec));
  for (const f of compiled.files) {
    const dest = path.join(outDir, f.path);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, f.content, 'utf8');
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
  const files = collectWorkspaceFiles(dir);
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
  console.error(`RuleMint Error: ${err.message}`);
  process.exitCode = 2;
}
