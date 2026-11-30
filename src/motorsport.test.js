import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeSeriesCode, SERIES_CONFIG, SERIES_CODES} from './motorsport.js';

test('series codes are normalized and unknown categories fall back to F1', () => {
  assert.equal(normalizeSeriesCode('f2'), 'F2');
  assert.equal(normalizeSeriesCode('unknown'), 'F1');
  assert.equal(normalizeSeriesCode(null), 'F1');
});

test('series configuration keeps WEC classes isolated', () => {
  assert.deepEqual(SERIES_CODES, ['F1', 'F2', 'F3', 'WEC']);
  assert.deepEqual(SERIES_CONFIG.WEC.classes, ['HYPERCAR', 'LMGT3']);
  assert.notDeepEqual(SERIES_CONFIG.F1.classes, SERIES_CONFIG.WEC.classes);
});
