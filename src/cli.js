#!/usr/bin/env node
import { scan } from './core.js';

const escapeData = s => String(s).replace(/%/g,'%25').replace(/\r/g,'%0D').replace(/\n/g,'%0A');
const escapeProperty = s => escapeData(s).replace(/:/g,'%3A').replace(/,/g,'%2C');
const help = 'Usage: docvalueguard [directory] [--format text|json|github]\nChecks annotated Markdown scalars against workspace JSON.\nExit codes: 0 pass, 1 findings, 2 invalid invocation or scan failure.';
let format = 'text', root = '.', positional = false;
const args = process.argv.slice(2);
try {
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--help' || args[i] === '-h') { console.log(help); process.exit(0); }
    if (args[i] === '--format') {
      format = args[++i];
      if (!['text','json','github'].includes(format)) throw Error('format');
    } else if (!args[i].startsWith('-') && !positional) {
      root = args[i]; positional = true;
    } else throw Error('argument');
  }
  const report = await scan(root);
  if (format === 'json') console.log(JSON.stringify(report, null, 2));
  else {
    for (const d of report.diagnostics) {
      if (format === 'github') console.log(`::error file=${escapeProperty(d.file)},line=${d.line},col=${d.column},title=DocValueGuard ${d.code}::${escapeData(d.message)}`);
      else console.log(`${JSON.stringify(d.file)}:${d.line}:${d.column} [${d.code}] ${d.message}`);
    }
    console.log(`DocValueGuard: ${report.passed}/${report.checks} checks passed; ${report.diagnostics.length} findings across ${report.files} Markdown files.`);
  }
  process.exitCode = report.diagnostics.length ? 1 : 0;
} catch {
  console.error('DocValueGuard: invalid invocation or scan failed. Use --help for options. No source data was printed.');
  process.exitCode = 2;
}
