#!/usr/bin/env node
// Lint AI decision records in docs/decisions/*.md.
// Usage: node scripts/decision-lint.mjs [dir] [--today YYYY-MM-DD]
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const REQUIRED = [
	'Purpose',
	'Tool and plan',
	'Personal data',
	'Legal basis',
	'Who is told',
	'Union (MBL)',
	'AI Act',
	'Retention',
	'External guests',
	'Off switch'
];
const STATUSES = ['draft', 'proposed', 'decided'];

export function lintRecord(text, today) {
	const problems = [];
	const field = (name) => text.match(new RegExp(`^${name}:[ \\t]*(.*)$`, 'mi'))?.[1].trim() ?? '';
	const status = field('Status').toLowerCase();
	if (!STATUSES.includes(status)) problems.push(`Status must be one of ${STATUSES.join(', ')}`);
	if (!field('Owner')) problems.push('Owner is empty');
	const review = field('Review by');
	if (!/^\d{4}-\d{2}-\d{2}$/.test(review)) problems.push('Review by must be YYYY-MM-DD');
	else if (review <= today) problems.push(`Review by ${review} is not after ${today}`);

	const headings = [...text.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim());
	for (const h of REQUIRED) if (!headings.includes(h)) problems.push(`missing section: ## ${h}`);

	const section = (h) => {
		const m = text.match(new RegExp(`^## ${h.replace(/[()]/g, '\\$&')}\\s*$([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm'));
		return m ? m[1].trim() : '';
	};
	for (const h of REQUIRED) if (headings.includes(h) && !section(h)) problems.push(`empty section: ## ${h}`);
	if (headings.includes('AI Act') && !/emotion/i.test(section('AI Act')))
		problems.push('## AI Act must say whether emotions are inferred (Art. 5(1)(f))');
	if (status === 'decided' && /\b(TODO|TBD)\b/.test(text)) problems.push('decided record still has TODO/TBD');
	return { status, problems };
}

function main() {
	const args = process.argv.slice(2);
	const i = args.indexOf('--today');
	const today = i >= 0 ? args.splice(i, 2)[1] : new Date().toISOString().slice(0, 10);
	const dir = args[0] ?? 'docs/decisions';
	if (!existsSync(dir)) {
		console.log(`decision-lint: no ${dir}`);
		process.exit(1);
	}
	const files = readdirSync(dir).filter((f) => f.endsWith('.md')).sort();
	let failed = 0;
	for (const f of files) {
		const { status, problems } = lintRecord(readFileSync(join(dir, f), 'utf8'), today);
		if (problems.length) {
			failed++;
			for (const p of problems) console.log(`FAIL ${f}: ${p}`);
		} else console.log(`ok   ${f} (${status})`);
	}
	console.log(`decision-lint: ${files.length} record(s), ${failed} failing`);
	process.exit(failed || !files.length ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
