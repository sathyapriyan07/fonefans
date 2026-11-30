import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FORMULA_POINTS,
  reverseGrid,
  simulateFormulaQualifying,
  simulateFormulaRace
} from './formulaWeekend.js';

const entries = [
  {driver: {id: 1, pace: 72, qualifying: 74, consistency: 70}, car: {id: 11, speed: 70, reliability: 95}},
  {driver: {id: 2, pace: 68, qualifying: 69, consistency: 74}, car: {id: 12, speed: 68, reliability: 91}},
  {driver: {id: 3, pace: 65, qualifying: 66, consistency: 62}, car: {id: 13, speed: 67, reliability: 88}}
];

test('F2 qualifying is deterministic and produces one starting position per entry', () => {
  const first = simulateFormulaQualifying(entries, {series: 'F2', seed: 'f2'});
  const second = simulateFormulaQualifying(entries, {series: 'F2', seed: 'f2'});
  assert.deepEqual(first, second);
  assert.deepEqual(first.map(row => row.position), [1, 2, 3]);
});

test('F2 and F3 sprint points remain configurable and category-specific', () => {
  assert.equal(FORMULA_POINTS.F2.sprint[0], 10);
  assert.equal(FORMULA_POINTS.F3.sprint[0], 10);
  assert.equal(FORMULA_POINTS.F2.feature[0], 25);
  assert.equal(FORMULA_POINTS.F3.feature[0], 25);
});

test('reverse-grid sprint formation reverses the configured top positions', () => {
  const reversed = reverseGrid([
    {id: 1, position: 1},
    {id: 2, position: 2},
    {id: 3, position: 3}
  ], 2);
  assert.deepEqual(reversed.map(row => row.id), [2, 1, 3]);
  assert.deepEqual(reversed.map(row => row.position), [1, 2, 3]);
});

test('Formula sprint and feature races return classifications and points', () => {
  const qualifying = simulateFormulaQualifying(entries, {series: 'F2', seed: 'qualifying'});
  const sprint = simulateFormulaRace(qualifying, {series: 'F2', sprint: true, seed: 'sprint', laps: 12});
  const feature = simulateFormulaRace(qualifying, {series: 'F3', sprint: false, seed: 'feature', laps: 24});
  assert.equal(sprint.length, 3);
  assert.equal(feature.length, 3);
  assert.deepEqual(sprint.map(row => row.position), [1, 2, 3]);
  assert.ok(feature.some(row => row.points === FORMULA_POINTS.F3.feature[0] || row.points === 0));
});
