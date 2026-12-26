import { describe, expect, it } from 'vitest';
import { analyze } from './analyze';
import { excerpt, exercises, steps } from './lessons';
import { SAMPLES } from './samples';

describe('exercices', () => {
	it.each(exercises().map((e) => [e.sample, e] as const))(
		'%s : tous les champs annoncés sont montrés, et l’analyse dit la même chose',
		(id, e) => {
			const text = excerpt(e).toLowerCase();
			for (const f of e.fields) expect(text).toContain(`${f}:`);
			const { level } = analyze(SAMPLES.find((s) => s.id === id)!.raw).verdict;
			expect(['critical', 'high'].includes(level)).toBe(e.answer !== 1);
		}
	);
	it('chaque question montre un passage dans ses deux exemples', () => {
		for (const s of steps())
			for (const x of [s.good, s.bad]) expect(x.code.split('**').length % 2).toBe(1);
	});
});
