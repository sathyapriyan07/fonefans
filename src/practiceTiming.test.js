import test from 'node:test';
import assert from 'node:assert/strict';
import { applyPracticeDriverControls, createPracticeTimeline, practiceResultsFromTimeline } from './practiceTiming.js';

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

test('live practice controls preserve the active lap and adjust future runs and final results', () => {
  const rows = [{
    driver: { id: 1 },
    lapHistory: Array.from({ length: 5 }, (_, index) => ({
      time: 90, compound: 'soft', tyreAge: index, fuelLoad: 8
    }))
  }];
  const { events: baseEvents } = createPracticeTimeline(rows, () => 0);
  const timeline = applyPracticeDriverControls(baseEvents, {
    elapsed: 40,
    startedLapsByDriver: { 1: [1] },
    runChangesByDriver: { 1: [{ runs: 2, afterTime: 0 }] },
    paceChangesByDriver: { 1: [{ boost: 10, afterTime: 40 }] }
  });
  const completed = timeline.events.filter(event => event.type === 'lapComplete').sort((a, b) => a.lap - b.lap);

  assert.deepEqual(completed.map(event => event.lap), [1, 2]);
  assert.equal(completed[0].lapTime, 90);
  assert.ok(completed[1].lapTime < 90);
  const [result] = practiceResultsFromTimeline(rows, timeline.events);
  assert.equal(result.lapCount, 2);
  assert.equal(result.bestLap, completed[1].lapTime);
});

test('practice GO OUT queues the next run after the current lap returns to the garage', () => {
  const rows = [{
    driver: { id: 1 },
    lapHistory: Array.from({ length: 5 }, () => ({ time: 90, compound: 'soft' }))
  }];
  const { events: baseEvents } = createPracticeTimeline(rows, () => 0);
  const returnToGarage = baseEvents.find(event => event.type === 'pitEntry' && event.lap === 1);
  const afterTime = returnToGarage.t + 1;
  const timeline = applyPracticeDriverControls(baseEvents, {
    elapsed: 40,
    startedLapsByDriver: { 1: [1] },
    goOutRequestsByDriver: { 1: [{ lap: 2, afterTime }] }
  });
  const nextExit = timeline.events.find(event => event.type === 'pitExit' && event.lap === 2);

  assert.equal(nextExit.t, afterTime);
  assert.ok(timeline.duration > afterTime);
});
