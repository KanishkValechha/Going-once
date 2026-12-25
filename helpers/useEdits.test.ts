import { describe, expect, test } from 'vitest';
import {
  addEdits,
  changedFields,
  clashPrompt,
  dropMatching,
  dropSent,
  resolveClashes,
  type Edits,
  type FieldWords,
} from './useEdits';

type Team = { name: string; budget: string };
const opened: Team = { name: 'Royals', budget: '10000' };
const sold: Team = { ...opened, budget: '9500' };
const words: FieldWords<Team> = {
  name: ['Team name', String],
  budget: ['Left to spend', (v) => Number(v).toLocaleString('en-US')],
};
const asks = (saved: Team, edits: Edits<Team>) => clashPrompt(saved, edits, words)?.body ?? null;

describe('two people editing the same thing', () => {
  test('a save sends only the field this person changed', () => {
    const edits = addEdits(opened, {}, { name: 'Royals XI' });
    expect(changedFields(sold, edits)).toEqual({ name: 'Royals XI' });
    expect(asks(sold, edits)).toBeNull();
  });

  test('nothing is unsaved when only the other person changed something', () => {
    expect(changedFields(sold, {})).toEqual({});
  });

  test('the same field changed by both is asked about, with both values', () => {
    const edits = addEdits(opened, {}, { budget: '12000' });
    expect(asks(opened, edits)).toBeNull();
    expect(asks(sold, edits)).toContain('Left to spend: now 9,500, yours 12,000.');
    expect(asks(sold, edits)).not.toContain('Team name');
  });

  test('more typing does not hide a clash', () => {
    const edits = addEdits(sold, addEdits(opened, {}, { budget: '1200' }), { budget: '12000' });
    expect(asks(sold, edits)).not.toBeNull();
  });

  test('a space at the end of a saved name is not a clash', () => {
    const edits = addEdits(opened, {}, { name: 'Royals XI ' });
    expect(asks({ ...opened, name: 'Royals XI' }, edits)).toBeNull();
    // Typing went on while "Royals XI " was being saved.
    const more = dropSent(addEdits(opened, edits, { name: 'Royals XII' }), { name: 'Royals XI ' });
    expect(asks({ ...opened, name: 'Royals XI' }, more)).toBeNull();
  });

  test('a change made after seeing the new value is not a clash', () => {
    expect(asks(sold, addEdits(sold, {}, { budget: '12000' }))).toBeNull();
  });
});

describe('fields that match the live data', () => {
  test('putting a value back makes it follow again', () => {
    const edits = addEdits(opened, addEdits(opened, {}, { name: 'Royal' }), { name: 'Royals' });
    expect(dropMatching(opened, edits)).toEqual({});
  });

  test('so does somebody else making the same change', () => {
    const edits = addEdits(opened, {}, { budget: '12000' });
    const later = dropMatching({ ...opened, budget: '12000' }, edits);
    expect(changedFields({ ...opened, budget: '14000' }, later)).toEqual({});
  });

  test('other edits are kept', () => {
    const edits = addEdits(opened, {}, { name: 'Royals XI', budget: '10000' });
    expect(changedFields(sold, dropMatching(opened, edits))).toEqual({ name: 'Royals XI' });
  });
});

describe('typing while a save is on its way', () => {
  const sent = { name: 'Royals XI', budget: '12000' };
  const sending = addEdits(opened, {}, sent);

  test('only the fields being sent are kept when they match', () => {
    const edits = addEdits(opened, {}, { name: 'Royals', budget: '10000' });
    expect(Object.keys(dropMatching(opened, edits, { name: 'Royals XI' }))).toEqual(['name']);
  });

  test('only what was typed meanwhile is left, and our own save is not a clash', () => {
    const left = dropSent(addEdits(opened, sending, { name: 'Royals XII' }), sent);
    expect(changedFields(sent, left)).toEqual({ name: 'Royals XII' });
    expect(asks(sent, left)).toBeNull();
  });

  test('going back to the old value counts as a change', () => {
    const left = dropSent(addEdits(opened, sending, { name: 'Royals' }), sent);
    expect(changedFields(sent, left)).toEqual({ name: 'Royals' });
    expect(asks(sent, left)).toBeNull();
  });
});

test('values that belong together count as one field', () => {
  const pool = { deal: { teamId: 'none', price: '0' } };
  const edits = addEdits(pool, {}, { deal: { teamId: 'royals', price: '0' } });
  const hawks = { deal: { teamId: 'hawks', price: '500' } };
  const body = clashPrompt(hawks, edits, { deal: ['Team', (v) => `${v.teamId} for ${v.price}`] })?.body;
  expect(body).toContain('Team: now hawks for 500, yours royals for 0.');
  expect(changedFields(hawks, edits)).toEqual({ deal: { teamId: 'royals', price: '0' } });
});

describe('asking before a save', () => {
  /** Answers yes to every question, changing the live data while each one is open. */
  async function answer(start: Team, edits: Edits<Team>, whileOpen: (Team | null)[]) {
    let live: Team | null = start;
    const questions: string[] = [];
    const result = await resolveClashes(
      () => live && { saved: live, edits, words },
      async ({ body }) => {
        questions.push(body);
        if (whileOpen.length > 0) live = whileOpen.shift()!;
        return true;
      },
    );
    return { result, questions };
  }
  const both = addEdits(opened, {}, { name: 'Royals XI', budget: '12000' });
  const renamed = { ...opened, name: 'Kings' };

  test('no clash, no question', async () => {
    const { result, questions } = await answer(opened, both, []);
    expect(questions).toHaveLength(0);
    expect(result?.changed).toEqual({ name: 'Royals XI', budget: '12000' });
  });

  test('a new clash while the question is open is asked about too', async () => {
    const { questions } = await answer(renamed, both, [{ ...renamed, budget: '9500' }]);
    expect(questions).toHaveLength(2);
    expect(questions[0]).not.toContain('Left to spend');
    expect(questions[1]).toContain('Left to spend: now 9,500, yours 12,000.');
  });

  test('untouched fields are the latest ones', async () => {
    const edits = addEdits(opened, {}, { name: 'Royals XI' });
    const { result, questions } = await answer(renamed, edits, [{ ...renamed, budget: '9500' }]);
    expect(questions).toHaveLength(1);
    expect(result?.form).toEqual({ name: 'Royals XI', budget: '9500' });
    expect(result?.changed).toEqual({ name: 'Royals XI' });
  });

  test('a different value that reads the same is asked about again', async () => {
    const vague: FieldWords<Team> = { ...words, name: ['Team name', () => 'Kings'] };
    const named = (name: string) => ({ saved: { ...opened, name }, edits: both, words: vague });
    let live = named('team-1');
    let questions = 0;
    await resolveClashes(
      () => live,
      async () => {
        questions++;
        live = named('team-2');
        return true;
      },
    );
    expect(questions).toBe(2);
  });

  test('each question uses the latest words', async () => {
    const label = (name: string): FieldWords<Team> => ({ ...words, name: [name, String] });
    let live = { saved: renamed, edits: both, words: label('Old label') };
    const questions: string[] = [];
    await resolveClashes(
      () => live,
      async ({ body }) => {
        questions.push(body);
        live = { ...live, saved: { ...opened, name: 'Queens' }, words: label('New label') };
        return true;
      },
    );
    expect(questions[1]).toContain('New label: now Queens');
  });

  test('nothing is saved if the form is gone or the answer is no', async () => {
    expect((await answer(renamed, both, [null])).result).toBeNull();
    const no = resolveClashes(
      () => ({ saved: renamed, edits: both, words }),
      async () => false,
    );
    expect(await no).toBeNull();
  });
});
