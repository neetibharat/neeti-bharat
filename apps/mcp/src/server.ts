import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { Api } from './client.js';
import { INSTRUCTIONS } from './instructions.js';
import type { Registration } from './tool.js';
import { contextTools } from './tools/context.js';
import { controlTools } from './tools/controls.js';
import { evidenceTools } from './tools/evidence.js';
import { evidenceFileTools } from './tools/evidence-files.js';
import { evidenceStatusTools } from './tools/evidence-status.js';
import { frameworkTools } from './tools/frameworks.js';
import { policyTools } from './tools/policies.js';
import { proofTools } from './tools/proof.js';

/** Every tool, in the order Claude is shown them. Nothing touches API keys, sign-in or the AI settings. */
export const TOOLS: Registration[] = [
  ...contextTools,
  ...frameworkTools,
  ...controlTools,
  ...policyTools,
  ...proofTools,
  ...evidenceTools,
  ...evidenceFileTools,
  ...evidenceStatusTools,
];

export function createServer(api: Api): McpServer {
  const server = new McpServer(
    { name: 'neeti-bharat', version: '0.1.0' },
    { instructions: INSTRUCTIONS },
  );
  for (const register of TOOLS) register(server, api);
  return server;
}
