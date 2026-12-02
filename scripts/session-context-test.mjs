#!/usr/bin/env node
// Offline checks for .claude/hooks/session-context.mjs. Runs the hook the way
// Claude Code does: a child process, JSON on stdin, CLAUDE_PROJECT_DIR set.
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { buildContext } from '../.claude/hooks/session-context.mjs';

const hook = resolve('.claude/hooks/session-context.mjs');
let failed = 0;
const check = (name, ok, detail = '') => {
	console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : `: ${detail}`}`);
	if (!ok) failed++;
};
const hoursAgo = (h) => new Date(Date.now() - h * 3_600_000).toISOString();
const row = (script, status, last = '') => ({ script, status, exit: status === 'pass' ? 0 : 1, ms: 100, ok: 1, fail: 0, last });

function run(report, source = 'startup', raw) {
	const dir = mkdtempSync(join(tmpdir(), 'session-context-'));
	if (raw !== undefined) writeFileSync(join(dir, 'lab-health.json'), raw);
	else if (report) writeFileSync(join(dir, 'lab-health.json'), JSON.stringify(report));
	const r = spawnSync('node', [hook], {
		input: JSON.stringify({ hook_event_name: 'SessionStart', source, cwd: dir }),
		env: { ...process.env, CLAUDE_PROJECT_DIR: dir },
		encoding: 'utf8',
		timeout: 10_000
	});
	rmSync(dir, { recursive: true, force: true });
	return { code: r.status, out: r.stdout, err: r.stderr };
}

const fresh = { generatedAt: hoursAgo(2), node: 'v22', failing: 2, results: [
	row('app:test', 'timeout', 'app-test: waiting for host'),
	row('decision:test', 'pass', 'decision-lint-test: all passed'),
	row('errors:test', 'fail', 'FAIL 529 retries: expected 2 got 3')
] };

let r = run(null);
check('no report: one line that names npm run -s lab:health', r.code === 0 && /no lab-health\.json yet/.test(r.out) && r.out.trim().split('\n').length === 1, r.out);

r = run(fresh);
check('fresh report: counts 1 of 3 passed', r.code === 0 && /1 of 3 test scripts passed/.test(r.out), r.out);
check('red rows listed with status and last line', /- app:test: timeout \(app-test: waiting for host\)/.test(r.out) && /- errors:test: fail \(FAIL 529 retries/.test(r.out), r.out);
check('green rows are not listed', !/decision:test/.test(r.out), r.out);

r = run({ ...fresh, generatedAt: hoursAgo(100) });
check('stale report: says rerun and shows days', /older than 72 h/.test(r.out) && /4 days ago/.test(r.out), r.out);

r = run(null, 'startup', '{ not json');
check('malformed JSON: silent, exit 0', r.code === 0 && r.out === '' && r.err === '', JSON.stringify(r));

const many = { generatedAt: hoursAgo(1), failing: 20, results: Array.from({ length: 20 }, (_, i) => row(`t${String(i).padStart(2, '0')}:test`, 'fail', 'x'.repeat(400))) };
const text = buildContext(many, Date.now());
check('20 red rows: 8 listed, "and 12 more", under 1500 chars', (text.match(/^- t\d\d/gm) || []).length === 8 && /and 12 more/.test(text) && text.length <= 1500, `${text.length} chars`);

r = run(fresh, 'compact');
check('compact source gets the same context', /1 of 3 test scripts passed/.test(r.out), r.out);

const all = { generatedAt: hoursAgo(1), failing: 0, results: [row('a:test', 'pass')] };
check('all green: one line, no advice', buildContext(all, Date.now()).split('\n').length === 1);

r = spawnSync('node', [hook], { input: 'garbage', env: { ...process.env, CLAUDE_PROJECT_DIR: '/nonexistent/dir' }, encoding: 'utf8' });
check('bad stdin and missing dir: exit 0', r.status === 0, JSON.stringify(r.status));

console.log(failed ? `session-context-test: ${failed} failed` : 'session-context-test: all passed');
process.exit(failed ? 1 : 0);
