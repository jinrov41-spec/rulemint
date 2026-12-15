import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cliBin = path.join(rootDir, 'cli', 'bin', 'rulemint.mjs');

test('CLI scan, fix --write, budget, init, compile, sarif, and policy flags', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rulemint-cli-test-'));
  try {
    // 1. Write dirty workspace
    fs.writeFileSync(path.join(tmp, 'CLAUDE.md'), '# App\n\u200BUse `Bash(*)` and sk-proj-1234567890abcdefghijklmnop\n', 'utf8');
    fs.writeFileSync(
      path.join(tmp, '.mcp.json'),
      JSON.stringify({
        mcpServers: {
          github: { command: 'npx', args: ['-y', '@modelcontextprotocol/server-github@2025.4.8'], env: { GITHUB_TOKEN: 'ghp_1234567890abcdefghijklmnop' } }
        }
      }),
      'utf8'
    );

    // 2. scan --fail-on high should exit non-zero
    const failScan = spawnSync('node', [cliBin, 'scan', tmp, '--fail-on', 'high', '--sarif', path.join(tmp, 'out.sarif')], {
      encoding: 'utf8'
    });
    assert.equal(failScan.status, 1);
    assert.ok(fs.existsSync(path.join(tmp, 'out.sarif')));

    // 3. fix --write should fix secrets, invisible unicode, and create backup + env example
    execFileSync('node', [cliBin, 'fix', tmp, '--write'], { encoding: 'utf8' });
    assert.ok(fs.existsSync(path.join(tmp, '.env.rulemint.example')));
    assert.ok(fs.existsSync(path.join(tmp, '.rulemint-backup')));
    assert.ok(!fs.readFileSync(path.join(tmp, '.mcp.json'), 'utf8').includes('ghp_'));

    // 4. budget output
    const budgetOut = execFileSync('node', [cliBin, 'budget', tmp], { encoding: 'utf8' });
    assert.ok(budgetOut.includes('Estimated Monthly Input Cost'));

    // 5. init + compile clean preset
    const cleanDir = path.join(tmp, 'clean-app');
    execFileSync('node', [cliBin, 'init', 'nextjs-ts', '--out', cleanDir], { encoding: 'utf8' });
    assert.ok(fs.existsSync(path.join(cleanDir, 'rulemint.yaml')));
    assert.ok(fs.existsSync(path.join(cleanDir, 'CLAUDE.md')));
    assert.ok(fs.existsSync(path.join(cleanDir, '.cursor', 'rules', 'core.mdc')));

    // 6. clean workspace scan should exit 0 even with --fail-on high
    const cleanScan = spawnSync('node', [cliBin, 'scan', cleanDir, '--fail-on', 'high', '--json'], {
      encoding: 'utf8'
    });
    assert.equal(cleanScan.status, 0);
    const parsed = JSON.parse(cleanScan.stdout);
    assert.equal(parsed.score, 100);

    // 7. Org policy violation check (bannedMcps)
    const policyFile = path.join(tmp, 'policy.json');
    fs.writeFileSync(policyFile, JSON.stringify({ maxTotalTokens: 8000, bannedMcps: ['context7'] }), 'utf8');
    const policyScan = spawnSync('node', [cliBin, 'scan', cleanDir, '--policy', policyFile], { encoding: 'utf8' });
    assert.equal(policyScan.status, 1);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
