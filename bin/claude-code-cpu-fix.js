#!/usr/bin/env node
'use strict';

// claude-code-cpu-fix
// Removes AVX2-compiled @img/sharp native modules from claude-code installations
// on pre-AVX x86-64 hardware to fix "illegal hardware instruction" crashes.

const fs = require('fs');
const path = require('path');
const os = require('os');

const CHECK_ONLY = process.argv.includes('--check');
const VERBOSE = process.argv.includes('--verbose') || process.argv.includes('-v');

function log(msg) { console.log(msg); }
function verbose(msg) { if (VERBOSE) console.log('  ' + msg); }

// --- CPU detection ---
function hasAVX() {
  try {
    const cpuinfo = fs.readFileSync('/proc/cpuinfo', 'utf8');
    return /\bavx\b/.test(cpuinfo);
  } catch {
    // Non-Linux: assume AVX present (safe default — only remove on confirmed-no-AVX)
    return true;
  }
}

function getCPUModel() {
  try {
    const cpuinfo = fs.readFileSync('/proc/cpuinfo', 'utf8');
    const m = cpuinfo.match(/model name\s*:\s*(.+)/);
    return m ? m[1].trim() : 'unknown';
  } catch {
    return os.cpus()[0]?.model || 'unknown';
  }
}

// --- Find .node files to remove ---
const AVX_PATTERNS = [
  '@img/sharp-linux-x64',
  '@img/sharp-linuxmusl-x64',
];

function findSharpNodes(searchRoot) {
  const found = [];
  if (!fs.existsSync(searchRoot)) return found;

  function walk(dir, depth) {
    if (depth > 8) return;
    let entries;
    try { entries = fs.readdirSync(dir); } catch { return; }
    for (const entry of entries) {
      const full = path.join(dir, entry);
      let stat;
      try { stat = fs.lstatSync(full); } catch { continue; }
      if (stat.isSymbolicLink()) continue;
      if (stat.isDirectory()) {
        walk(full, depth + 1);
      } else if (entry.endsWith('.node') && AVX_PATTERNS.some(p => full.includes(p))) {
        found.push(full);
      }
    }
  }
  walk(searchRoot, 0);
  return found;
}

function getSearchRoots() {
  const home = os.homedir();
  return [
    path.join(home, 'node_modules'),
    path.join(home, '.local', 'lib', 'node_modules'),
    path.join(home, '.npm-packages', 'lib', 'node_modules'),
    '/usr/local/lib/node_modules',
    '/usr/lib/node_modules',
  ];
}

// --- Main ---
log('');
log('claude-code-cpu-fix');
log('===================');

const cpu = getCPUModel();
const avx = hasAVX();

log(`CPU: ${cpu}`);
log(`AVX support: ${avx ? 'YES — no action needed' : 'NO — this CPU cannot run AVX2 code'}`);
log('');

if (avx) {
  log('Your CPU supports AVX. No fix needed.');
  log('If you are still seeing crashes, the cause is something else.');
  process.exit(0);
}

// Find all sharp .node files
const roots = getSearchRoots();
let allFound = [];
for (const root of roots) {
  verbose(`Searching: ${root}`);
  const found = findSharpNodes(root);
  allFound = allFound.concat(found);
}

if (allFound.length === 0) {
  log('No @img/sharp AVX native modules found. Nothing to remove.');
  log('If you are still seeing crashes, check:');
  log('  node -e "require(\'@img/sharp-linux-x64\')"');
  log('  (should print: MODULE_NOT_FOUND, not cause a crash)');
  process.exit(0);
}

log(`Found ${allFound.length} AVX native module(s) to remove:`);
for (const f of allFound) {
  log(`  ${f}`);
}
log('');

if (CHECK_ONLY) {
  log('--check mode: no files removed.');
  log('Run without --check to apply the fix.');
  process.exit(0);
}

let removed = 0, failed = 0;
for (const f of allFound) {
  try {
    fs.unlinkSync(f);
    verbose(`Removed: ${f}`);
    removed++;
  } catch (e) {
    log(`FAILED to remove ${f}: ${e.message}`);
    failed++;
  }
}

log(`Removed ${removed} file(s).${failed > 0 ? ` Failed: ${failed}.` : ''}`);
log('');
log('Fix applied. Claude Code should now start without crashing.');
log('Verify: claude --version');
log('');
if (failed > 0) {
  log('Some files could not be removed. You may need to run with sudo,');
  log('or remove them manually from the paths listed above.');
  process.exit(1);
}
process.exit(0);
