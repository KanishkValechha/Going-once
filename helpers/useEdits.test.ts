import { describe, expect, test } from 'vitest';
import { addEdits, changedFields, clashingFields, clashPrompt, dropSent } from './useEdits';

type Team = { name: string; budget: string };
const opened: Team = { name: 'Royals', budget: '10000' };

describe('two people editing the same thing', () => {
  test('a save sends only the field this person changed', () => {
    const edits = addEdits(opened, {}, { name: 'Royals XI' });
    const afterSale = { ...opened, budget: '7500' };
    expect(changedFields(afterSale, edits)).toEqual({ name: 'Royals XI' });
    expect(clashingFields(afterSale, edits)).toEqual([]);
  });

  test('nothing is unsaved when only the other person changed something', () => {
    expect(changedFields({ ...opened, budget: '7500' }, {})).toEqual({});
  });

  test('the same field changed by both is a clash', () => {
    const edits = addEdits(opened, {}, { budget: '12000' });
    expect(clashingFields(opened, edits)).toEqual([]);
    expect(clashingFields({ ...opened, budget: '9500' }, edits)).toEqual(['budget']);
  });

  test('more typing does not hide a clash', () => {
    const sold = { ...opened, budget: '9500' };
    const edits = addEdits(sold, addEdits(opened, {}, { budget: '1200' }), { budget: '12000' });
    expect(clashingFields(sold, edits)).toEqual(['budget']);
  });

  test('a change made after seeing the new value is not a clash', () => {
    const sold = { ...opened, budget: '9500' };
    expect(clashingFields(sold, addEdits(sold, {}, { budget: '12000' }))).toEqual([]);
  });

  test('both making the same change leaves nothing to save', () => {
    const edits = addEdits(opened, {}, { name: 'Royals XI' });
    const saved = { ...opened, name: 'Royals XI' };
    expect(changedFields(saved, edits)).toEqual({});
    expect(clashingFields(saved, edits)).toEqual([]);
  });

  test('putting a value back makes the field follow the live data again', () => {
    const edits = addEdits(opened, addEdits(opened, {}, { name: 'Royal' }), { name: 'Royals' });
    expect(edits).toEqual({});
  });
});

test('values that belong together count as one field', () => {
  const pool = { deal: { teamId: 'none', price: '0' } };
  const edits = addEdits(pool, {}, { deal: { teamId: 'royals', price: '0' } });
  const sold = { deal: { teamId: 'hawks', price: '500' } };
  expect(clashingFields(sold, edits)).toEqual(['deal']);
  expect(changedFields(sold, edits)).toEqual({ deal: { teamId: 'royals', price: '0' } });
});

test('after a save, only what was typed meanwhile is left', () => {
  const sent = { name: 'Royals XI', budget: '12000' };
  const typing = addEdits(opened, addEdits(opened, {}, sent), { name: 'Royals XII' });
  const left = dropSent(typing, sent);
  expect(left).toEqual({ name: { mine: 'Royals XII', was: 'Royals XI' } });
  // Our own save is not somebody else's change.
  expect(clashingFields(sent, left)).toEqual([]);
});

test('the question names the field and both values', () => {
  const { body } = clashPrompt({ ...opened, budget: '9500' }, { ...opened, budget: '12000' }, ['budget'], {
    name: ['Team name', String],
    budget: ['Left to spend', (v) => Number(v).toLocaleString('en-US')],
  });
  expect(body).toContain('Left to spend: now 9,500, yours 12,000.');
  expect(body).not.toContain('Team name');
});
