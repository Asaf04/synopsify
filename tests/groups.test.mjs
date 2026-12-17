import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moveToGroup, keepGroupsTogether, groupNames, renameGroup, moveGroup, canMoveGroup } from '../src/lib/groups.js';

const ws = [
  { id: 1, group: 'משנה' }, { id: 2, group: 'משנה' }, { id: 3, group: 'משנה' },
  { id: 4, group: 'בבלי' }, { id: 5, group: 'בבלי' },
];
const view = (list) => list.map((w) => `${w.id}${w.group[0]}`).join(' ');

test('moving witnesses into an existing group puts them at its end', () => {
  assert.equal(view(moveToGroup(ws, [2], 'בבלי')), '1מ 3מ 4ב 5ב 2ב');
});

test('moving witnesses into a new group puts the group last', () => {
  const out = moveToGroup(ws, [2, 4], 'ירושלמי');
  assert.equal(view(out), '1מ 3מ 5ב 2י 4י');
  assert.deepEqual(groupNames(out), ['משנה', 'בבלי', 'ירושלמי']);
});

test('the base stays first, and its new group leads', () => {
  assert.equal(view(moveToGroup(ws, [1, 5], 'תוספתא')), '1ת 5ת 2מ 3מ 4ב');
});

test('an empty group name changes nothing', () => {
  assert.equal(moveToGroup(ws, [2], '  '), ws);
});

test('a group typed by hand gathers its witnesses', () => {
  const typed = ws.map((w) => (w.id === 2 ? { ...w, group: 'בבלי' } : w));
  assert.equal(view(keepGroupsTogether(typed)), '1מ 3מ 2ב 4ב 5ב');
  assert.equal(keepGroupsTogether(ws), ws);
});

const three = [...ws, { id: 6, group: 'ירושלמי' }];

test('renaming a group renames it in every witness; a taken name merges', () => {
  assert.equal(view(renameGroup(ws, 'בבלי', 'תלמוד')), '1מ 2מ 3מ 4ת 5ת');
  assert.equal(view(renameGroup(three, 'ירושלמי', 'משנה')), '1מ 2מ 3מ 6מ 4ב 5ב');
  assert.equal(renameGroup(ws, 'בבלי', ' '), ws);
});

test('moving groups up and down; the base group stays first', () => {
  assert.equal(view(moveGroup(three, 'ירושלמי', -1)), '1מ 2מ 3מ 6י 4ב 5ב');
  assert.equal(view(moveGroup(three, 'בבלי', 1)), '1מ 2מ 3מ 6י 4ב 5ב');
  assert.ok(!canMoveGroup(three, 'בבלי', -1)); // would go above the base's group
  assert.ok(!canMoveGroup(three, 'משנה', 1));
  assert.ok(!canMoveGroup(three, 'ירושלמי', 1));
  assert.equal(moveGroup(three, 'משנה', 1), three);
});
