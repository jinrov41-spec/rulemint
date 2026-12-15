/**
 * Pure ESM token, MCP schema overhead, and monthly API cost estimator.
 * Zero Node-specific imports: runs identically in Node.js 18+ and browsers.
 */

export const FX_USD_TO_KRW = 1430;

export const KNOWN_MCP_SCHEMAS = {
  github: { tools: 26, estTokens: 4200 },
  playwright: { tools: 22, estTokens: 3800 },
  supabase: { tools: 20, estTokens: 3400 },
  postgres: { tools: 12, estTokens: 2100 },
  filesystem: { tools: 14, estTokens: 2300 },
  slack: { tools: 16, estTokens: 2700 },
  notion: { tools: 19, estTokens: 3200 },
  linear: { tools: 15, estTokens: 2500 },
  puppeteer: { tools: 14, estTokens: 2400 },
  chrome: { tools: 24, estTokens: 4100 },
  devtools: { tools: 24, estTokens: 4100 },
  brave: { tools: 6, estTokens: 1100 },
  fetch: { tools: 4, estTokens: 800 },
  memory: { tools: 9, estTokens: 1500 },
  sequential: { tools: 5, estTokens: 950 },
  context7: { tools: 3, estTokens: 650 },
  stripe: { tools: 18, estTokens: 3100 },
  polar: { tools: 14, estTokens: 2400 },
  vercel: { tools: 16, estTokens: 2800 },
  cloudflare: { tools: 20, estTokens: 3400 },
  firebase: { tools: 22, estTokens: 3600 },
  docker: { tools: 12, estTokens: 2100 },
  jira: { tools: 18, estTokens: 3100 }
};

export const MODEL_PRICING_2026 = [
  {
    id: 'claude-sonnet',
    name: 'Claude Sonnet (4.x)',
    uncachedPer1M: 3.0,
    cachedPer1M: 0.30
  },
  {
    id: 'claude-opus',
    name: 'Claude Opus (4.x)',
    uncachedPer1M: 15.0,
    cachedPer1M: 1.50
  },
  {
    id: 'gpt-5-codex',
    name: 'GPT-5 / Codex',
    uncachedPer1M: 2.5,
    cachedPer1M: 0.25
  },
  {
    id: 'gemini-pro',
    name: 'Gemini Pro',
    uncachedPer1M: 1.25,
    cachedPer1M: 0.125
  }
];

/**
 * Deterministic token estimator distinguishing CJK/Hangul, JSON/code, and English prose.
 * @param {string} text
 * @param {'markdown' | 'json' | 'code' | 'yaml'} [fileType='markdown']
 * @returns {number}
 */
export function estimateTokens(text, fileType = 'markdown') {
  if (!text || typeof text !== 'string') return 0;

  let cjkCount = 0;
  let symbolCount = 0;
  let asciiWordChars = 0;
  let whitespaceCount = 0;

  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (
      (code >= 0xac00 && code <= 0xd7af) || // Hangul Syllables
      (code >= 0x1100 && code <= 0x11ff) || // Hangul Jamo
      (code >= 0x3130 && code <= 0x318f) || // Hangul Compatibility Jamo
      (code >= 0x4e00 && code <= 0x9fff) || // CJK Unified Ideographs
      (code >= 0x3040 && code <= 0x30ff)    // Hiragana/Katakana
    ) {
      cjkCount += 1;
    } else if (code === 32 || code === 9 || code === 10 || code === 13) {
      whitespaceCount += 1;
    } else if (
      (code >= 65 && code <= 90) ||
      (code >= 97 && code <= 122) ||
      (code >= 48 && code <= 57) ||
      code === 95
    ) {
      asciiWordChars += 1;
    } else {
      symbolCount += 1;
    }
  }

  const cjkTokens = cjkCount / 1.6;
  const wordDensity = fileType === 'json' || fileType === 'code' ? 3.3 : 4.0;
  const asciiTokens = asciiWordChars / wordDensity;
  const symbolFactor = fileType === 'json' ? 0.65 : 0.45;
  const symbolTokens = symbolCount * symbolFactor;
  const wsTokens = whitespaceCount * (fileType === 'json' ? 0.12 : 0.08);

  return Math.max(1, Math.round(cjkTokens + asciiTokens + symbolTokens + wsTokens));
}

/**
 * Estimate schema context overhead of an mcp.json / settings mcpServers object.
 * @param {object} mcpJsonObject
 */
export function estimateMcpOverhead(mcpJsonObject) {
  if (!mcpJsonObject || typeof mcpJsonObject !== 'object') {
    return { serverCount: 0, totalTokens: 0, servers: [], hasAlwaysLoad: false };
  }

  const serversObj =
    mcpJsonObject.mcpServers ||
    mcpJsonObject.servers ||
    (mcpJsonObject.mcp && mcpJsonObject.mcp.servers) ||
    {};

  if (!serversObj || typeof serversObj !== 'object' || Array.isArray(serversObj)) {
    return { serverCount: 0, totalTokens: 0, servers: [], hasAlwaysLoad: false };
  }

  const servers = [];
  let totalTokens = 0;
  let hasAlwaysLoad = false;

  for (const [name, cfg] of Object.entries(serversObj)) {
    if (!cfg || typeof cfg !== 'object') continue;
    const disabled = cfg.disabled === true || cfg.enabled === false;
    const alwaysLoad = cfg.alwaysLoad === true || cfg.deferLoading === false;
    if (alwaysLoad) hasAlwaysLoad = true;

    const hay = `${name} ${cfg.command || ''} ${Array.isArray(cfg.args) ? cfg.args.join(' ') : ''} ${cfg.url || ''}`.toLowerCase();
    let matched = null;
    for (const [key, info] of Object.entries(KNOWN_MCP_SCHEMAS)) {
      if (hay.includes(key)) {
        matched = info;
        break;
      }
    }

    const baseTokens = matched ? matched.estTokens : 1400;
    const estTools = matched ? matched.tools : 8;
    const activeTokens = disabled ? 0 : alwaysLoad ? Math.round(baseTokens * 1.15) : baseTokens;
    totalTokens += activeTokens;

    servers.push({
      name,
      estTools,
      estTokens: activeTokens,
      alwaysLoad,
      disabled,
      matchedProfile: matched ? true : false
    });
  }

  return {
    serverCount: servers.filter((s) => !s.disabled).length,
    totalTokens,
    servers,
    hasAlwaysLoad
  };
}

/**
 * Estimate monthly recurring API cost from static context overhead.
 * @param {object} params
 * @param {number} params.instructionTokens
 * @param {number} params.mcpTokens
 * @param {number} [params.turnsPerDay=80]
 * @param {number} [params.workDaysPerMonth=22]
 * @param {number} [params.cacheHitRatio=0.7]
 */
export function estimateMonthlyCost({
  instructionTokens = 0,
  mcpTokens = 0,
  turnsPerDay = 80,
  workDaysPerMonth = 22,
  cacheHitRatio = 0.7
}) {
  const tokensPerTurn = Math.max(0, instructionTokens + mcpTokens);
  const monthlyTurns = Math.max(0, turnsPerDay) * Math.max(1, workDaysPerMonth);
  const totalMonthlyInputTokens = tokensPerTurn * monthlyTurns;
  const millionTokens = totalMonthlyInputTokens / 1_000_000;

  const models = MODEL_PRICING_2026.map((model) => {
    const uncachedUsd = millionTokens * model.uncachedPer1M;
    const blendedRate =
      model.cachedPer1M * cacheHitRatio + model.uncachedPer1M * (1 - cacheHitRatio);
    const blendedUsd = millionTokens * blendedRate;
    return {
      id: model.id,
      name: model.name,
      uncachedUsd: Number(uncachedUsd.toFixed(2)),
      blendedUsd: Number(blendedUsd.toFixed(2)),
      blendedKrw: Math.round(blendedUsd * FX_USD_TO_KRW),
      uncachedKrw: Math.round(uncachedUsd * FX_USD_TO_KRW)
    };
  });

  return {
    tokensPerTurn,
    monthlyTurns,
    totalMonthlyInputTokens,
    fxRate: FX_USD_TO_KRW,
    cacheHitRatio,
    models
  };
}
