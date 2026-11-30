import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cumulativeSectorDelta,
  formatTimingDelta,
  qualifyingBenchmarkIndex,
  qualifyingPresentationDuration
} from './qualifyingTiming.js';

test('qualifying benchmark follows the active knockout cutoff', () => {
  assert.equal(qualifyingBenchmarkIndex(14, 'Q1', 15), 0);
  assert.equal(qualifyingBenchmarkIndex(15, 'Q1', 15), 14);
  assert.equal(qualifyingBenchmarkIndex(10, 'Q2', 10), 9);
  assert.equal(qualifyingBenchmarkIndex(14, 'Q3', 10), 0);
});

test('cumulative sector delta compares equal progress points', () => {
  const comparison = cumulativeSectorDelta(
    [30.1, 32.2],
    2,
    35.6,
    [30, 32.4, 35.8]
  );
  assert.ok(Math.abs(comparison.targetTime - 98.2) < 1e-9);
  assert.ok(Math.abs(comparison.delta + 0.3) < 1e-9);
});

test('cumulative sector delta returns a fallback when a reference split is missing', () => {
  assert.deepEqual(cumulativeSectorDelta([30.1], 1, 31, [30]), {
    targetTime: null,
    delta: null
  });
});

test('qualifying deltas format ahead, behind, level, and missing values', () => {
  assert.equal(formatTimingDelta(-0.127), '-0.127');
  assert.equal(formatTimingDelta(0.054), '+0.054');
  assert.equal(formatTimingDelta(0), '+0.000');
  assert.equal(formatTimingDelta(null), '—');
});

test('qualifying presentation keeps the final lap delta visible without extending the session clock', () => {
  assert.equal(qualifyingPresentationDuration({
    duration: 18,
    completionDuration: 20,
    timeline: [{ type: 'lapComplete', t: 20 }]
  }), 22.5);
  assert.equal(qualifyingPresentationDuration({
    duration: 18,
    completionDuration: 20,
    timeline: [{ type: 'lapComplete', t: 17 }]
  }), 20);
  assert.equal(qualifyingPresentationDuration({ duration: 18, timeline: [] }), 18);
});
