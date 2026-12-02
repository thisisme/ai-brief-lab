#!/usr/bin/env node
// Offline checks for scripts/lab-health.mjs, against a throwaway package.json.
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { mergeResults, pickScripts, summarize } from './lab-health.mjs';

let failed = 0;
const check = (name, cond) => {
	console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}`);
	if (!cond) failed++;
};

const scripts = {
	'good:test': `node -e "console.log('ok   one');console.log('ok   two');console.log('good: all passed')"`,
	'bad:test': `node -e "console.log('ok   one');console.log('FAIL two');process.exit(1)"`,
	'slow:test': `node -e "setTimeout(()=>{},60000)"`,
	'good:mock': `node -e "setTimeout(()=>{},60000)"`,
	'lab-health:test': 'node scripts/lab-health-test.mjs'
};
check('picks only :test scripts, sorted, not itself', pickScripts(scripts).join() === 'bad:test,good:test,slow:test');
check('--only narrows to one script', pickScripts(scripts, 'good:test').join() === 'good:test');
const s = summarize('ok   a\nFAIL b\nok   c\n\nx: 1 failed\n');
check('summarize counts ok and FAIL lines', s.ok === 2 && s.fail === 1 && s.last === 'x: 1 failed');

const dir = mkdtempSync(join(tmpdir(), 'lab-health-'));
writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 't', private: true, scripts }));
const cli = resolve('scripts/lab-health.mjs');
const t0 = Date.now();
const run = spawnSync(process.execPath, [cli, '--root', dir, '--timeout', '2'], { encoding: 'utf8' });
const secs = (Date.now() - t0) / 1000;
const report = JSON.parse(readFileSync(join(dir, 'lab-health.json'), 'utf8'));
const by = Object.fromEntries(report.results.map((r) => [r.script, r]));
check('the CLI exits 1 when a script fails', run.status === 1);
check('good:test passes with 2 ok', by['good:test']?.status === 'pass' && by['good:test'].ok === 2);
check('bad:test fails with exit 1 and 1 FAIL', by['bad:test']?.status === 'fail' && by['bad:test'].exit === 1 && by['bad:test'].fail === 1);
check('slow:test is stopped as timeout', by['slow:test']?.status === 'timeout' && secs < 15);
check('lab-health.json counts 2 not passing', report.failing === 2 && report.results.length === 3);

const ok = spawnSync(process.execPath, [cli, '--root', dir, '--only', 'good:test'], { encoding: 'utf8' });
check('--only good:test exits 0', ok.status === 0 && /1 script\(s\), 0 not passing/.test(ok.stdout));
const merged = JSON.parse(readFileSync(join(dir, 'lab-health.json'), 'utf8'));
check(
	'--only keeps the other rows and recounts',
	merged.results.map((r) => r.script).join() === 'bad:test,good:test,slow:test' && merged.failing === 2
);
check(
	'--only keeps the full run date and adds updatedAt',
	merged.generatedAt === report.generatedAt && merged.updatedAt > report.generatedAt
);
check(
	'mergeResults replaces a row and keeps order',
	mergeResults([{ script: 'b', status: 'fail' }, { script: 'c' }], [{ script: 'b', status: 'pass' }, { script: 'a' }])
		.map((r) => `${r.script}${r.status ? `:${r.status}` : ''}`)
		.join() === 'a,b:pass,c'
);
rmSync(dir, { recursive: true });

console.log(failed ? `lab-health-test: ${failed} failed` : 'lab-health-test: all passed');
process.exit(failed ? 1 : 0);
