/**
 * Cross-Agent RuleMint Compiler & YAML Parser.
 * Compiles a single `rulemint.yaml` spec into synchronized, token-lean configs
 * for Claude Code, Codex, Cursor, GitHub Copilot, Windsurf, and hardened MCP.
 * Pure ESM: zero Node-only imports.
 */

import { estimateTokens } from './tokenizer.mjs';

function stripInlineComment(line) {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (ch === '#' && !inSingle && !inDouble) {
      if (i === 0 || /\s/.test(line[i - 1])) {
        return line.slice(0, i).trimEnd();
      }
    }
  }
  return line;
}

function parseScalar(raw, lineNum = 0) {
  const s = raw.trim();
  if (!s) return '';
  const startsDouble = s.startsWith('"');
  const startsSingle = s.startsWith("'");
  if ((startsDouble && !s.endsWith('"')) || (startsDouble && s.length === 1)) {
    throw new SyntaxError(`YAML error${lineNum ? ` on line ${lineNum}` : ''}: unclosed double-quoted scalar.`);
  }
  if ((startsSingle && !s.endsWith("'")) || (startsSingle && s.length === 1)) {
    throw new SyntaxError(`YAML error${lineNum ? ` on line ${lineNum}` : ''}: unclosed single-quoted scalar.`);
  }
  if ((startsDouble && s.endsWith('"')) || (startsSingle && s.endsWith("'"))) {
    return s.slice(1, -1);
  }
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s === 'null' || s === '~') return null;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  if (s.startsWith('[') && s.endsWith(']')) {
    const inner = s.slice(1, -1).trim();
    if (!inner) return [];
    return inner.split(',').map((item) => parseScalar(item, lineNum));
  }
  if (s.startsWith('[') && !s.endsWith(']')) {
    throw new SyntaxError(`YAML error${lineNum ? ` on line ${lineNum}` : ''}: unclosed inline sequence.`);
  }
  return s;
}

/**
 * Deterministic YAML subset parser for RuleMint spec files.
 * Supported YAML subset: nested maps (2-space indentation), scalar & object lists (`- item`),
 * inline arrays (`[a, b]`), inline comments (`#`), and block scalars (`|`, `>`).
 * Rejects tabs, unclosed quotes, orphan list items, and non-mapping top-level lines.
 * @param {string} yamlText
 * @returns {object}
 */
export function parseSimpleYaml(yamlText) {
  const lines = String(yamlText || '').split(/\r?\n/);
  const root = {};
  const stack = [{ indent: -1, container: root }];

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    if (/^\t+/.test(rawLine)) {
      throw new SyntaxError(`YAML error on line ${i + 1}: tab indentation is not supported; use spaces.`);
    }
    const clean = stripInlineComment(rawLine);
    if (!clean.trim()) {
      i += 1;
      continue;
    }

    const indent = clean.search(/\S/);
    const trimmed = clean.trim();

    if (trimmed === '---' || trimmed === '...') {
      i += 1;
      continue;
    }
    if (trimmed.startsWith('&') || trimmed.startsWith('<<:')) {
      throw new SyntaxError(`YAML error on line ${i + 1}: anchors/merge keys are outside the supported RuleMint YAML subset.`);
    }

    while (stack.length > 1 && indent <= stack[stack.length - 1].indent) {
      stack.pop();
    }
    const parent = stack[stack.length - 1].container;

    if (trimmed.startsWith('- ') || trimmed === '-') {
      const itemText = trimmed === '-' ? '' : trimmed.slice(2).trim();
      if (!Array.isArray(parent)) {
        throw new SyntaxError(`YAML error on line ${i + 1}: sequence item "- ${itemText}" found inside a mapping instead of a list.`);
      }
      const colonIdx = itemText.indexOf(':');
      if (colonIdx > 0 && !itemText.startsWith('"') && !itemText.startsWith("'")) {
        const obj = {};
        const k = itemText.slice(0, colonIdx).trim();
        const v = itemText.slice(colonIdx + 1).trim();
        obj[k] = v === '' ? {} : parseScalar(v, i + 1);
        parent.push(obj);
        stack.push({ indent: indent + 1, container: obj });
      } else {
        parent.push(parseScalar(itemText, i + 1));
      }
      i += 1;
      continue;
    }

    const colonIdx = trimmed.indexOf(':');
    if (colonIdx === -1) {
      throw new SyntaxError(`YAML error on line ${i + 1}: expected "key: value" mapping, got "${trimmed.slice(0, 40)}"`);
    }

    const key = trimmed.slice(0, colonIdx).trim().replace(/^["']|["']$/g, '');
    if (Object.prototype.hasOwnProperty.call(parent, key)) {
      throw new SyntaxError(`YAML error on line ${i + 1}: duplicate key "${key}".`);
    }
    const rest = trimmed.slice(colonIdx + 1).trim();

    if (rest === '|' || rest === '>') {
      const blockLines = [];
      i += 1;
      let blockIndent = -1;
      while (i < lines.length) {
        const nextRaw = lines[i];
        if (!nextRaw.trim()) {
          blockLines.push('');
          i += 1;
          continue;
        }
        const nextIndent = nextRaw.search(/\S/);
        if (blockIndent === -1) blockIndent = nextIndent;
        if (nextIndent <= indent) break;
        blockLines.push(nextRaw.slice(blockIndent));
        i += 1;
      }
      parent[key] = blockLines.join(rest === '|' ? '\n' : ' ').trimEnd();
      continue;
    }

    if (rest === '') {
      // Peek next non-empty line to decide array vs object
      let nextContainer = {};
      for (let j = i + 1; j < lines.length; j += 1) {
        const peek = stripInlineComment(lines[j]).trim();
        if (!peek) continue;
        if (peek.startsWith('- ')) nextContainer = [];
        break;
      }
      parent[key] = nextContainer;
      stack.push({ indent, container: nextContainer });
      i += 1;
      continue;
    }

    parent[key] = parseScalar(rest, i + 1);
    i += 1;
  }

  return root;
}

function renderList(title, items) {
  if (!Array.isArray(items) || items.length === 0) return '';
  return `## ${title}\n${items.map((x) => `- ${x}`).join('\n')}\n`;
}

function buildHardenedMcp(spec) {
  const servers = {};
  const mcpList = Array.isArray(spec.mcp) ? spec.mcp : [];
  for (const item of mcpList) {
    if (!item || !item.name) continue;
    const env = {};
    if (Array.isArray(item.envVars)) {
      for (const envName of item.envVars) {
        env[envName] = `\${${envName}}`;
      }
    }
    const entry = {
      command: item.command || 'npx',
      args: Array.isArray(item.args) ? item.args : [],
      alwaysLoad: false
    };
    if (Object.keys(env).length > 0) entry.env = env;
    servers[item.name] = entry;
  }
  return JSON.stringify({ mcpServers: servers }, null, 2) + '\n';
}

/**
 * Compile a parsed RuleMint spec object (or YAML string) into synchronized agent files.
 * @param {object | string} specInput
 * @param {object} [options]
 * @param {number} [options.maxTokens=2000]
 */
export function compileRuleMintSpec(specInput, options = {}) {
  const maxTokens = options.maxTokens ?? 2000;
  const spec = typeof specInput === 'string' ? parseSimpleYaml(specInput) : (specInput || {});

  const project = spec.project || 'Workspace';
  const stack = spec.stack || 'Modern Application';
  const packageManager = spec.packageManager || 'npm';
  const verifyCmds = Array.isArray(spec.verify) ? spec.verify : ['npm test'];
  const architecture = Array.isArray(spec.architecture) ? spec.architecture : [];
  const conventions = Array.isArray(spec.conventions) ? spec.conventions : [];
  const guardrails = Array.isArray(spec.guardrails) && spec.guardrails.length > 0
    ? spec.guardrails
    : [
        'NEVER read, print, or commit `.env`, `~/.ssh`, or secret credentials.',
        'NEVER run destructive shell/git commands (`rm -rf /`, `git push --force`) or `curl | sh`.'
      ];
  const cursorGlobs = spec.cursorGlobs || '**/*';

  const coreBody = [
    `# ${project} — Agent Instructions (${stack})`,
    `Package Manager: \`${packageManager}\``,
    '',
    renderList('Architecture', architecture),
    renderList('Coding Conventions', conventions),
    renderList('Verification (Run after edits)', verifyCmds.map((c) => `\`${c}\``)),
    renderList('Security Guardrails', guardrails)
  ]
    .filter(Boolean)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd() + '\n';

  const claudeMd = coreBody;
  const agentsMd = coreBody.replace('# ' + project + ' — Agent Instructions', `# ${project} — AGENTS.md`);
  const cursorMdc = [
    '---',
    `description: Core engineering rules, verification, and security guardrails for ${project}`,
    `globs: ${cursorGlobs}`,
    'alwaysApply: true',
    '---',
    '',
    coreBody
  ].join('\n');

  const copilotMd = coreBody.replace(
    '# ' + project + ' — Agent Instructions',
    `# ${project} — Copilot Instructions`
  );
  const windsurfRules = coreBody;
  const mcpHardenedJson = buildHardenedMcp(spec);

  const outputs = [
    { path: 'CLAUDE.md', content: claudeMd, type: 'markdown' },
    { path: 'AGENTS.md', content: agentsMd, type: 'markdown' },
    { path: '.cursor/rules/core.mdc', content: cursorMdc, type: 'markdown' },
    { path: '.github/copilot-instructions.md', content: copilotMd, type: 'markdown' },
    { path: '.windsurfrules', content: windsurfRules, type: 'markdown' },
    { path: '.mcp.hardened.json', content: mcpHardenedJson, type: 'json' }
  ].map((item) => ({
    path: item.path,
    content: item.content,
    tokens: estimateTokens(item.content, item.type)
  }));

  const perFileMaxTokens = Math.max(...outputs.filter((f) => f.path.endsWith('.md') || f.path.endsWith('.mdc') || f.path.endsWith('rules')).map((f) => f.tokens), 0);
  const withinBudget = perFileMaxTokens <= maxTokens;
  if (options.strictBudget && !withinBudget) {
    throw new Error(`Compiled output max file token count (${perFileMaxTokens}) exceeds strict budget (${maxTokens}).`);
  }

  return {
    spec,
    files: outputs,
    perFileMaxTokens,
    withinBudget,
    strictBudget: Boolean(options.strictBudget),
    maxTokens
  };
}
