/**
 * SARIF 2.1.0 exporter compatible with GitHub Code Scanning.
 * Pure ESM: zero Node-only imports.
 */

import { RULES } from './rules.mjs';
import { redactSecrets } from './scanner.mjs';

const SARIF_LEVEL = {
  critical: 'error',
  high: 'error',
  medium: 'warning',
  low: 'note'
};

/**
 * Convert RuleMint analysis output into a valid SARIF 2.1.0 report object.
 * @param {object} analysisResult
 * @param {string} [toolVersion='1.0.1']
 * @returns {object}
 */
export function toSarif(analysisResult, toolVersion = '1.0.1') {
  const findings = analysisResult?.findings || [];

  return {
    $schema: 'https://raw.githubusercontent.com/oasis-tcs/sarif-spec/main/sarif-2.1/schema/sarif-schema-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: 'RuleMint',
            informationUri: 'https://rulemint.vercel.app/',
            version: toolVersion,
            rules: RULES.map((rule) => ({
              id: rule.id,
              name: rule.title.en,
              shortDescription: { text: rule.title.en },
              fullDescription: { text: rule.description.en },
              help: {
                text: `${rule.remediation.en} (${rule.cwe})`
              },
              properties: {
                category: rule.category,
                cwe: rule.cwe,
                severity: rule.severity
              }
            }))
          }
        },
        results: findings.map((f) => ({
          ruleId: f.ruleId,
          level: SARIF_LEVEL[f.severity] || 'warning',
          message: {
            text: redactSecrets(`${f.title?.en || f.ruleId}${f.snippet ? ` — ${redactSecrets(f.snippet)}` : ''}`)
          },
          locations: [
            {
              physicalLocation: {
                artifactLocation: {
                  uri: redactSecrets(String(f.file || '')).replace(/^\.\//, '')
                },
                region: {
                  startLine: Math.max(1, Number(f.line) || 1)
                }
              }
            }
          ]
        }))
      }
    ]
  };
}
