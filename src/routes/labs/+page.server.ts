import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { PageServerLoad } from './$types';

export type LabResult = {
	script: string;
	status: 'pass' | 'fail' | 'timeout';
	exit: number | null;
	ms: number;
	ok: number;
	fail: number;
	last: string;
};
export type LabHealth = { generatedAt: string; node: string; failing: number; results: LabResult[] };

export const load: PageServerLoad = async () => {
	try {
		const raw = await readFile(resolve('lab-health.json'), 'utf8');
		return { health: JSON.parse(raw) as LabHealth };
	} catch {
		return { health: null };
	}
};
