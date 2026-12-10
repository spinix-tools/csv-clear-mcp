// Runs the server as a child process and talks MCP to it over stdio.
'use strict';
const { spawn } = require('child_process');
const path = require('path');
const assert = require('assert');
const root = path.join(__dirname, '..');
const srv = spawn(process.execPath, [path.join(root, 'bin', 'csv-clear-mcp.js')], { cwd: root });
let buf = '', waiters = {}, nextId = 1, pass = 0;
srv.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); const m = JSON.parse(line); if (waiters[m.id]) { waiters[m.id](m); delete waiters[m.id]; } } });
function call(method, params) { const id = nextId++; return new Promise(r => { waiters[id] = r; srv.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); }); }
function ok(c, msg) { assert.ok(c, msg); pass++; }
(async () => {
  const init = await call('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } });
  ok(init.result.protocolVersion === '2025-06-18', 'protocol');
  ok(init.result.serverInfo.name === 'csv-clear-mcp', 'name');
  srv.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
  const old = await call('initialize', { protocolVersion: '1999-01-01' });
  ok(old.result.protocolVersion === '2025-06-18', 'fallback protocol');
  const list = await call('tools/list', {});
  ok(list.result.tools.length === 1 && list.result.tools[0].name === 'compare_csv', 'one tool');
  ok(list.result.tools[0].annotations.readOnlyHint === true, 'read-only hint');
  const s = await call('tools/call', { name: 'compare_csv', arguments: { old_path: 'examples/old.csv', new_path: 'examples/new.csv', key_columns: ['SKU'] } });
  const sc = s.result.structuredContent;
  ok(!s.result.isError, 'sample ok');
  ok(sc.updated === 2 && sc.added === 1 && sc.old_only === 1 && sc.cells_became_blank === 1 && sc.unchanged === 0, 'sample counts 2/1/1/1');
  ok(/changed,001,Price,1200,1300/.test(s.result.content[0].text), 'price change listed');
  ok(/changed,002,Vendor,Coffee Co,,/.test(s.result.content[0].text), 'blank listed');
  const lim = await call('tools/call', { name: 'compare_csv', arguments: { old_path: 'test/over-limit.csv', new_path: 'examples/new.csv', key_columns: ['id'] } });
  ok(lim.result.isError && lim.result.content[0].text.includes('https://spinxix.itch.io/csv-clear') && lim.result.content[0].text.includes('101'), 'limit message with link');
  const miss = await call('tools/call', { name: 'compare_csv', arguments: { old_path: 'examples/nope.csv', new_path: 'examples/new.csv', key_columns: ['SKU'] } });
  ok(miss.result.isError && /not found/.test(miss.result.content[0].text), 'missing file');
  const badkey = await call('tools/call', { name: 'compare_csv', arguments: { old_path: 'examples/old.csv', new_path: 'examples/new.csv', key_columns: ['Nope'] } });
  ok(badkey.result.isError && /key column missing/.test(badkey.result.content[0].text), 'missing key column');
  const unk = await call('nope/method', {});
  ok(unk.error && unk.error.code === -32601, 'unknown method');
  const ping = await call('ping', {});
  ok(ping.result && Object.keys(ping.result).length === 0, 'ping');
  console.log('PASS', pass);
  srv.kill();
})().catch(e => { console.error('FAIL', e.message); srv.kill(); process.exit(1); });
