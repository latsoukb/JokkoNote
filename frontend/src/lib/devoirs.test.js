import { codeFrom, parseMark, schoolYear, toCorrect } from './devoirs';
import { touches } from './ink';
import { fromServer, human } from './errors';

test('année scolaire, note, code de classe', () => {
  expect([schoolYear('2026-08-31T12:00:00Z'), schoolYear('2026-09-01T00:00:00Z')]).toEqual([2025, 2026]);
  expect([parseMark('15,5', 20), parseMark('', 20)]).toEqual([15.5, null]);
  expect(parseMark('21', 20)).toBeNaN();
  expect(codeFrom(' Mathématiques 6ème A ')).toBe('MATHEMATIQUES-6EME-A');
  expect(toCorrect({ submitted: 3, graded: 1 })).toBe(2);
  expect(toCorrect({ submitted: 3, graded: 1, removed: true })).toBe(0);
});

test('gomme : touche le trait, pas à côté', () => {
  const stroke = { points: [[0.1, 0.1], [0.5, 0.1]] };
  expect([touches(stroke, 0.3, 0.11), touches(stroke, 0.3, 0.2)]).toEqual([true, false]);
});

test('messages : jamais le texte technique', () => {
  expect(human(new TypeError('Failed to fetch'))).not.toMatch(/fetch/i);
  expect(human(fromServer('relation "x" does not exist', 500))).not.toMatch(/relation/);
  expect(human(fromServer('P0001: bad_mark', 400))).toBe('La note dépasse le barème.');
});
