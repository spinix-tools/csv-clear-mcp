#!/usr/bin/env node
// CSV Clear MCP (free edition) — a local stdio MCP server with one read-only tool.
// It reads two CSV files on this computer and compares them by an ID column.
// It never writes files and never connects to the network.
'use strict';
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const core = require('../lib/csv-clear-core.js');

const VERSION = '0.1.1';
const FREE_LIMIT = 100; // data records per file, the same limit as the free browser edition
const FULL_EDITION = 'https://spinxix.itch.io/csv-clear';
const MAX_FILE_BYTES = 5000000; // the parser's own limit
const MAX_LISTED = 200; // change lines returned in one reply
const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];

const TOOL = {
  name: 'compare_csv',
  title: 'Compare two CSV versions by ID',
  description:
    'Compare an old and a new CSV file on this computer by one or two ID (key) columns. ' +
    'Returns how many records were updated, added, or exist only in the old file, which cells became blank, ' +
    'which columns were added or removed, and a list of every change (status, key, column, before, after, rows). ' +
    'Read-only: it does not change either file. Files must be UTF-8 text. ' +
    'Free edition: up to ' + FREE_LIMIT + ' data records per file.',
  inputSchema: {
    type: 'object',
    properties: {
      old_path: { type: 'string', description: 'Path to the old (before) CSV file. Absolute, or relative to the folder the server was started in.' },
      new_path: { type: 'string', description: 'Path to the new (after) CSV file.' },
      key_columns: {
        type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 2,
        description: 'Header name(s) of the ID column(s) that identify the same record in both files, e.g. ["SKU"] or ["scene", "id"]. Each key must be unique and not blank in each file.'
      },
      trim_keys: { type: 'boolean', description: 'Ignore spaces at the start and end of key values. Default false.' }
    },
    required: ['old_path', 'new_path', 'key_columns'],
    additionalProperties: false
  },
  annotations: { title: 'Compare two CSV versions by ID', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
};

function readCSVFile(p, label) {
  const full = path.resolve(p);
  let st;
  try { st = fs.statSync(full); } catch (e) { throw Error(label + ' file not found: ' + full); }
  if (!st.isFile()) throw Error(label + ' path is not a file: ' + full);
  if (st.size > MAX_FILE_BYTES) throw Error(label + ' file is larger than 5 MB: ' + full);
  const bytes = fs.readFileSync(full);
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch (e) { throw Error(label + ' file is not UTF-8 text. Save it as UTF-8 CSV and try again: ' + full); }
  return { full, rows: core.parseCSV(text) };
}

function limitMessage(name, count) {
  return [
    'This free MCP edition compares up to ' + FREE_LIMIT + ' records per file; ' + name + ' has ' + count.toLocaleString('en-US') + '. ' +
      'The full CSV Clear is a separate offline HTML app (¥1,480, not an MCP server) that compares files of up to 20,000 rows and 5 MB each: ' + FULL_EDITION + ' . ' +
      'You can also split the file and compare each part here.',
    '無料の MCP 版で比べられるのは 1ファイル ' + FREE_LIMIT + ' 件までです（' + name + ' は ' + count.toLocaleString('ja-JP') + ' 件）。' +
      'CSV Clear 製品版は MCP ではなく、オフラインで動く HTML の別のアプリです（¥1,480、1ファイル 20,000 行・5 MB まで）：' + FULL_EDITION + ' 。' +
      'ファイルを分けて、ここで1つずつ比べることもできます。'
  ].join('\n');
}

function compareTool(args) {
  if (!args || typeof args.old_path !== 'string' || typeof args.new_path !== 'string') throw Error('old_path and new_path are required.');
  const keys = args.key_columns;
  if (!Array.isArray(keys) || keys.some(k => typeof k !== 'string')) throw Error('key_columns must be a list of one or two column names.');
  const oldFile = readCSVFile(args.old_path, 'Old');
  const newFile = readCSVFile(args.new_path, 'New');
  const oldCount = Math.max(0, oldFile.rows.length - 1), newCount = Math.max(0, newFile.rows.length - 1);
  if (oldCount > FREE_LIMIT) return { limit: limitMessage(path.basename(oldFile.full), oldCount) };
  if (newCount > FREE_LIMIT) return { limit: limitMessage(path.basename(newFile.full), newCount) };
  const r = core.compareCSVRecords(oldFile.rows, newFile.rows, keys, { trimKeys: args.trim_keys === true });
  const report = core.parseCSV(core.csvComparisonReport(r).replace(/^﻿/, ''));
  const changeRows = report.slice(1);
  const summary = {
    old_file: oldFile.full, new_file: newFile.full, key_columns: keys,
    records_old: r.inputBefore, records_new: r.inputAfter,
    updated: r.updated, unchanged: r.unchanged, added: r.added.length, old_only: r.removed.length,
    cells_became_blank: r.cleared, columns_added: r.schema.added, columns_removed: r.schema.removed,
    change_lines: changeRows.length
  };
  const lines = [
    'CSV Clear MCP ' + VERSION + ' (free edition)',
    'Compared ' + path.basename(oldFile.full) + ' -> ' + path.basename(newFile.full) + ' by ' + keys.join(' + '),
    'Records: old ' + r.inputBefore + ', new ' + r.inputAfter,
    'Updated: ' + r.updated + ' (unchanged ' + r.unchanged + ')',
    'Added: ' + r.added.length,
    'Only in the old file: ' + r.removed.length,
    'Cells that became blank: ' + r.cleared,
    'Columns added: ' + (r.schema.added.join(', ') || 'none') + ' / removed: ' + (r.schema.removed.join(', ') || 'none'),
    '',
    'Changes (CSV: ' + report[0].join(',') + '):'
  ];
  const listed = changeRows.slice(0, MAX_LISTED).map(row => core.exportCSV([row], { bom: false, safe: false }));
  if (!listed.length) lines.push('(no differences)');
  lines.push(...listed);
  if (changeRows.length > MAX_LISTED) lines.push('... ' + (changeRows.length - MAX_LISTED) + ' more change lines not shown.');
  return { text: lines.join('\n'), summary };
}

function reply(id, result) { process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n'); }
function fail(id, code, message) { process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }) + '\n'); }

function handle(msg) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0') return;
  const { id, method, params } = msg;
  if (id === undefined || id === null) return; // notifications need no answer
  if (method === 'initialize') {
    const asked = params && params.protocolVersion;
    return reply(id, {
      protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0],
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: 'csv-clear-mcp', title: 'CSV Clear MCP (free edition)', version: VERSION },
      instructions: 'Use compare_csv to see what changed between two versions of a CSV, matched by an ID column. It only reads the two files. Free edition: up to ' + FREE_LIMIT + ' records per file.'
    });
  }
  if (method === 'ping') return reply(id, {});
  if (method === 'tools/list') return reply(id, { tools: [TOOL] });
  if (method === 'tools/call') {
    const name = params && params.name;
    if (name !== TOOL.name) return fail(id, -32602, 'Unknown tool: ' + name);
    try {
      const out = compareTool(params.arguments || {});
      if (out.limit) return reply(id, { content: [{ type: 'text', text: out.limit }], isError: true });
      return reply(id, { content: [{ type: 'text', text: out.text }], structuredContent: out.summary, isError: false });
    } catch (e) {
      return reply(id, { content: [{ type: 'text', text: String(e && e.message || e) }], isError: true });
    }
  }
  return fail(id, -32601, 'Method not found: ' + method);
}

if (require.main === module) {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', line => {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); } catch (e) { return fail(null, -32700, 'Parse error'); }
    if (Array.isArray(msg)) msg.forEach(handle); else handle(msg);
  });
}

module.exports = { compareTool, limitMessage, TOOL, VERSION, FREE_LIMIT };
