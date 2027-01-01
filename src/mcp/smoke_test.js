/**
 * Smoke test for the Open Pages MCP server.
 *
 * Spawns the MCP server as a child process, sends an initialize handshake
 * followed by a tools/list request, and verifies that `create_post` is
 * registered. Exits with code 0 on success, 1 on failure.
 *
 * Usage:  node src/mcp/smoke_test.js
 */
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import path from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverPath = path.join(__dirname, 'index.js');

const child = spawn('node', [serverPath], {
  stdio: ['pipe', 'pipe', 'pipe'],
});

let stdout = '';
let stderr = '';

child.stdout.on('data', (data) => {
  stdout += data.toString();
});

child.stderr.on('data', (data) => {
  stderr += data.toString();
});

// Send the MCP initialize request
const initRequest = JSON.stringify({
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'smoke-test', version: '1.0.0' },
  },
});

const listRequest = JSON.stringify({
  jsonrpc: '2.0',
  id: 2,
  method: 'tools/list',
});

// MCP uses newline-delimited JSON on stdio
child.stdin.write(initRequest + '\n');

// Give the server a moment to process, then send tools/list
setTimeout(() => {
  child.stdin.write(listRequest + '\n');
}, 500);

// Wait for responses, then validate
setTimeout(() => {
  child.kill('SIGTERM');

  console.log('--- stderr (server logs) ---');
  console.log(stderr || '(empty)');
  console.log('');
  console.log('--- stdout (MCP responses) ---');
  console.log(stdout || '(empty)');
  console.log('');

  // Parse responses — stdout may contain multiple JSON objects
  const responses = stdout
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    })
    .filter(Boolean);

  // Check initialize response
  const initResp = responses.find((r) => r.id === 1);
  if (initResp && initResp.result) {
    console.log('✅ Initialize handshake succeeded');
    console.log(`   Server: ${initResp.result.serverInfo?.name} v${initResp.result.serverInfo?.version}`);
  } else {
    console.error('❌ Initialize handshake failed');
    process.exit(1);
  }

  // Check tools/list response
  const listResp = responses.find((r) => r.id === 2);
  if (listResp && listResp.result) {
    const tools = listResp.result.tools || [];
    const toolNames = tools.map((t) => t.name);
    console.log(`✅ tools/list returned ${tools.length} tool(s): [${toolNames.join(', ')}]`);

    if (toolNames.includes('create_post')) {
      console.log('✅ create_post tool is registered');
    } else {
      console.error('❌ create_post tool NOT found');
      process.exit(1);
    }
  } else {
    console.error('❌ tools/list failed');
    process.exit(1);
  }

  console.log('\n🎉 Smoke test passed!');
  process.exit(0);
}, 2000);
