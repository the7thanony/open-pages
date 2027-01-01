/**
 * Open Pages — MCP Server Entrypoint
 *
 * Starts a local Model Context Protocol server over stdio (JSON-RPC).
 * Desktop AI clients (e.g. Claude Desktop) connect to this process and
 * call registered tools to interact with the Open Pages database.
 *
 * Usage:
 *   node src/mcp/index.js          (or: npm run mcp)
 *
 * NOTE: stdout is reserved for MCP protocol traffic.
 *       All application logs MUST go to stderr.
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { registerCreatePostTool } from './tools/create_post.js';

// ---------------------------------------------------------------------------
// Server Initialisation
// ---------------------------------------------------------------------------

const server = new McpServer({
  name: 'open-pages',
  version: '2.1.0',
});

// Register tools (modular — each tool lives in its own file under tools/)
registerCreatePostTool(server);

// ---------------------------------------------------------------------------
// Transport — stdio (stdin/stdout JSON-RPC, logs to stderr)
// ---------------------------------------------------------------------------

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('✅ Open Pages MCP server is running on stdio');
}

main().catch((err) => {
  console.error('❌ Failed to start MCP server:', err);
  process.exit(1);
});
