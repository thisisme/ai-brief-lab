#!/usr/bin/env node
// Run every "<name>:test" npm script in the lab, one at a time, and record
// whether it still passes. Writes lab-health.json at the repo root.
// Usage: node scripts/lab-health.mjs [--root dir] [--timeout seconds]
//        [--only name] [--out file]
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export function pickScripts(scripts, only) {
	return Object.keys(scripts ?? {})
		.filter((name) => /:test$/.test(name) && !name.startsWith('lab-health'))
		.filter((name) => !only || name === only)
		.sort();
}

export function summarize(output) {
	const lines = output.split('\n').map((l) => l.trimEnd()).filter(Boolean);
	return {
		ok: lines.filter((l) => /^ok\b/.test(l)).length,
		fail: lines.filter((l) => /^FAIL\b/.test(l)).length,
		last: lines.at(-1)?.slice(0, 160) ?? ''
	};
}

function runOne(root, name, timeoutMs) {
	return new Promise((done) => {
		const start = Date.now();
		const child = spawn('npm', ['run', '-s', name], {
			cwd: root,
			env: { ...process.env, CI: '1', FORCE_COLOR: '0' },
			detached: true
		});
		let out = '';
		child.stdout.on('data', (d) => (out += d));
		child.stderr.on('data', (d) => (out += d));
		let timedOut = false;
		const timer = setTimeout(() => {
			timedOut = true;
			try {
				process.kill(-child.pid, 'SIGKILL'); // the whole group, mocks included
			} catch {}
		}, timeoutMs);
		child.on('close', (code) => {
			clearTimeout(timer);
			const status = timedOut ? 'timeout' : code === 0 ? 'pass' : 'fail';
			done({ script: name, status, exit: timedOut ? null : code, ms: Date.now() - start, ...summarize(out) });
		});
	});
}

async function main() {
	const args = process.argv.slice(2);
	const opt = (flag, fallback) => {
		const i = args.indexOf(flag);
		return i >= 0 ? args[i + 1] : fallback;
	};
	const root = resolve(opt('--root', '.'));
	const timeoutMs = Number(opt('--timeout', '180')) * 1000;
	const out = resolve(root, opt('--out', 'lab-health.json'));
	const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
	const names = pickScripts(pkg.scripts, opt('--only'));
	if (!names.length) {
		console.log('lab-health: no :test scripts found');
		process.exit(1);
	}
	const results = [];
	for (const name of names) {
		const r = await runOne(root, name, timeoutMs);
		results.push(r);
		const secs = (r.ms / 1000).toFixed(1).padStart(5);
		console.log(`${r.status.padEnd(7)} ${name.padEnd(22)} ${secs}s  ${r.ok} ok, ${r.fail} FAIL`);
	}
	const failing = results.filter((r) => r.status !== 'pass').length;
	const report = { generatedAt: new Date().toISOString(), node: process.version, failing, results };
	writeFileSync(out, JSON.stringify(report, null, '\t') + '\n');
	console.log(`lab-health: ${results.length} script(s), ${failing} not passing`);
	process.exit(failing ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
