#!/usr/bin/env node
// Offline checks for scripts/decision-lint.mjs. No network, no API key.
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { lintRecord, REQUIRED } from './decision-lint.mjs';

const TODAY = '2026-11-12';
const good = readFileSync('docs/decisions/meeting-assistant.md', 'utf8');
let failed = 0;
const check = (name, cond) => {
	console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}`);
	if (!cond) failed++;
};
const has = (text, re) => lintRecord(text, TODAY).problems.some((p) => re.test(p));

check('the meeting-assistant draft passes', lintRecord(good, TODAY).problems.length === 0);
check(`all ${REQUIRED.length} required sections are listed`, REQUIRED.length === 10);
check('a missing section fails', has(good.replace('## Off switch', '## Exit'), /missing section: ## Off switch/));
check('an empty section fails', has(good.replace(/## Retention\n\n[^#]*/, '## Retention\n\n'), /empty section: ## Retention/));
check('a past review date fails', has(good.replace('Review by: 2026-12-10', 'Review by: 2026-11-01'), /not after/));
check('an unknown status fails', has(good.replace('Status: draft', 'Status: maybe'), /Status must be/));
check('decided with TODO fails', has(good.replace('Status: draft', 'Status: decided'), /TODO/));
check('an AI Act section without emotions fails', has(good.replace(/emotion/gi, 'mood'), /emotions are inferred/));

const dir = mkdtempSync(join(tmpdir(), 'decisions-'));
writeFileSync(join(dir, 'a.md'), good);
writeFileSync(join(dir, 'b.md'), good.replace('Owner: Mats Olsberg', 'Owner:'));
const run = spawnSync(process.execPath, ['scripts/decision-lint.mjs', dir, '--today', TODAY], { encoding: 'utf8' });
check('the CLI exits 1 and names the failing file', run.status === 1 && /FAIL b\.md: Owner is empty/.test(run.stdout));
rmSync(dir, { recursive: true });

console.log(failed ? `decision-lint-test: ${failed} failed` : 'decision-lint-test: all passed');
process.exit(failed ? 1 : 0);
