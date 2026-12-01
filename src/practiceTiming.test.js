import test from 'node:test';
import assert from 'node:assert/strict';
import { createPracticeTimeline } from './practiceTiming.js';

test('Practice starts five drivers, then releases one when a driver completes a lap', () => {
  const rows = Array.from({ length: 8 }, (_, index) => ({
    driver: { id: index + 1 },
    lapHistory: [{ time: 90, compound: 'soft' }]
  }));
  const { events } = createPracticeTimeline(rows, () => 0);
  const starts = events.filter(event => event.type === 'lapStart');
  const exits = events.filter(event => event.type === 'pitExit');
  const completions = events.filter(event => event.type === 'lapComplete').sort((a, b) => a.t - b.t);

  assert.deepEqual(starts.map(event => event.driverId), [2, 3, 4, 5, 6, 7, 8, 1]);
  assert.deepEqual(exits.map(event => event.t), [0, 4, 8, 12, 16, 113, 117, 121]);
  assert.deepEqual(starts.map(event => event.t), [22, 26, 30, 34, 38, 135, 139, 143]);
  assert.ok(exits.slice(0, 5).every(event => event.t < completions[0].t));
  for (let index = 5; index < exits.length; index += 1) {
    assert.ok(exits[index].t > completions[index - 5].t);
  }
});
