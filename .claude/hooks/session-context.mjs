#!/usr/bin/env node
// SessionStart hook: tell Claude, in a few lines, which lab tests were red
// the last time scripts/lab-health.mjs ran. Reads lab-health.json only;
// it never runs the tests. Plain stdout from a SessionStart hook is added
// to Claude's context. Any problem prints nothing and exits 0, so a broken
// report can never block a session.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const MAX_CHARS = 1500; // well under Claude Code's 10,000-character cap
const MAX_ROWS = 8;

export function buildContext(report, nowMs, maxAgeHours = 72) {
	if (!report) {
		return 'Lab health: no lab-health.json yet. Run `npm run -s lab:health` before claiming the labs pass.';
	}
	const results = Array.isArray(report.results) ? report.results : [];
	const at = Date.parse(report.generatedAt);
	if (!results.length || Number.isNaN(at)) return '';
	const ageH = Math.max(0, Math.round((nowMs - at) / 3_600_000));
	const age = ageH < 48 ? `${ageH} h ago` : `${Math.round(ageH / 24)} days ago`;
	const red = results.filter((r) => r.status !== 'pass');
	const lines = [
		`Lab health (${report.generatedAt.slice(0, 16).replace('T', ' ')} UTC, ${age}): ` +
			`${results.length - red.length} of ${results.length} test scripts passed.`
	];
	for (const r of red.slice(0, MAX_ROWS)) {
		const last = String(r.last ?? '').replace(/\s+/g, ' ').slice(0, 120);
		lines.push(`- ${r.script}: ${r.status}${last ? ` (${last})` : ''}`);
	}
	if (red.length > MAX_ROWS) lines.push(`- and ${red.length - MAX_ROWS} more`);
	if (ageH > maxAgeHours) {
		lines.push(`This report is older than ${maxAgeHours} h. Rerun \`npm run -s lab:health\` before relying on it.`);
	} else if (red.length) {
		lines.push('Before changing code these scripts cover, say which red rows your change could affect.');
	}
	const text = lines.join('\n');
	return text.length > MAX_CHARS ? text.slice(0, MAX_CHARS - 1) + '…' : text;
}

function readStdin() {
	try {
		return JSON.parse(readFileSync(0, 'utf8') || '{}');
	} catch {
		return {};
	}
}

function main() {
	const input = readStdin();
	const root = resolve(process.env.CLAUDE_PROJECT_DIR || input.cwd || '.');
	const maxAge = Number(process.env.LAB_HEALTH_MAX_AGE_H) || 72;
	let report = null;
	try {
		report = JSON.parse(readFileSync(join(root, 'lab-health.json'), 'utf8'));
	} catch (err) {
		if (err.code !== 'ENOENT') return; // unreadable or malformed: say nothing
	}
	const text = buildContext(report, Date.now(), maxAge);
	if (text) process.stdout.write(text + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
	try {
		main();
	} catch {}
	process.exit(0);
}
