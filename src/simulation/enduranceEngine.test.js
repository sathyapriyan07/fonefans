import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceEndurance,
  createLeMansState,
  executeEndurancePit,
  commandEndurancePit,
  getEnduranceClassifications,
  setEnduranceRaceControl
} from './enduranceEngine.js';

const entries = [
  {id: 1, classId: 'HYPERCAR', reliability: 95, fuelCapacity: 100, fuelConsumption: 1.5, baseLapMinutes: 3.6, drivers: [{id: 11}, {id: 12}]},
  {id: 2, classId: 'LMGT3', reliability: 92, fuelCapacity: 80, fuelConsumption: 1.4, baseLapMinutes: 4.1, drivers: [{id: 21}, {id: 22}, {id: 23}]}
];

test('Le Mans state uses a deterministic clock and supports 24-hour duration', () => {
  const state = createLeMansState({entries, durationMinutes: 1440, seed: 'test'});
  assert.equal(state.durationMinutes, 1440);
  assert.equal(state.elapsedMinutes, 0);
  assert.equal(state.done, false);
  assert.equal(state.cars[0].currentDriverId, 11);
});

test('endurance clock advances laps and produces overall and class classifications', () => {
  const initial = createLeMansState({entries, durationMinutes: 1440, seed: 'race'});
  let state = initial;
  for (let minute = 0; minute < 30 && !state.done; minute += 1) state = advanceEndurance(state, 1);
  assert.ok(state.lap > 0);
  const classifications = getEnduranceClassifications(state);
  assert.equal(classifications.overall.length, 2);
  assert.deepEqual(classifications.classes.map(row => row.classId), ['HYPERCAR', 'LMGT3']);
});

test('driver swaps and pit changes update endurance entry state', () => {
  let state = createLeMansState({entries, durationMinutes: 1440, seed: 'pit'});
  state = commandEndurancePit(state, 1, {changeDriver: true, addFuel: true, changeTyres: true, tyreCompound: 'wet', repair: true});
  state = executeEndurancePit(state, 1);
  assert.equal(state.cars[0].currentDriverId, 12);
  assert.equal(state.cars[0].tyreCompound, 'wet');
  assert.equal(state.cars[0].pitStops, 1);
  assert.equal(state.cars[0].stints.length, 1);
});

test('race control and finish boundary are deterministic', () => {
  let state = createLeMansState({entries, durationMinutes: 10, seed: 'finish'});
  state = setEnduranceRaceControl(state, 'safety_car');
  assert.equal(state.phase, 'safety_car');
  state = advanceEndurance(state, 20);
  assert.equal(state.done, true);
  assert.equal(state.elapsedMinutes, 10);
});
