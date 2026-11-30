import {makeSeededRandom} from './random.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function createLeMansState({
  entries = [],
  durationMinutes = 24 * 60,
  seed = 'lemans',
  weather = 'dry',
  speedPreset = 100
} = {}) {
  if (!Array.isArray(entries) || !entries.length) throw new Error('Le Mans requires at least one endurance entry.');
  const rng = makeSeededRandom(seed);
  const cars = entries.map((entry, index) => ({
    entry,
    id: entry.id,
    classId: String(entry.classId || entry.classCode || ''),
    position: index + 1,
    lapsCompleted: 0,
    totalTimeMinutes: 0,
    fuelRemaining: finite(entry.fuelCapacity, 100),
    tyreWear: 0,
    brakeWear: 0,
    damage: 0,
    tyreCompound: weather === 'wet' ? 'wet' : 'slick',
    currentDriverId: entry.drivers?.[0]?.id || null,
    currentStintMinutes: 0,
    fatigue: 0,
    retired: false,
    pitStatus: 'ON TRACK',
    pitStops: 0,
    lapProgress: 0,
    stints: [],
    raceControl: 'green',
    lapHistory: []
  }));
  return {
    seed,
    durationMinutes,
    elapsedMinutes: 0,
    lap: 0,
    done: false,
    weather,
    phase: 'green',
    speedPreset,
    cars,
    events: [],
    rng
  };
}

const finite = (value, fallback) => Number.isFinite(Number(value)) ? Number(value) : fallback;

export function advanceEndurance(state, minutes = 1) {
  if (!state || state.done) return state;
  const rng = state.rng || makeSeededRandom(state.seed);
  const step = Math.max(0, Number(minutes) || 0);
  const next = {
    ...state,
    elapsedMinutes: state.elapsedMinutes + step,
    cars: state.cars.map(car => ({...car, entry: {...car.entry}, stints: [...car.stints], lapHistory: [...car.lapHistory]})),
    events: [...state.events],
    rng
  };
  if (step === 0) return next;

  const raceControl = next.phase === 'safety_car' ? 1.18 : next.phase === 'vsc' ? 1.10 : next.phase === 'fcfcy' ? 1.14 : 1;
  const weatherModifier = next.weather === 'heavy_rain' ? 1.22 : next.weather === 'light_rain' ? 1.10 : 1;

  for (const car of next.cars) {
    if (car.retired) continue;
    const baseLapMinutes = finite(car.entry.baseLapMinutes, 3.8);
    const reliability = clamp(finite(car.entry.reliability, 88), 1, 100);
    const fatigueModifier = car.fatigue / 100 * 0.012;
    const fuelCapacity = finite(car.entry.fuelCapacity, 100);
    const fuelConsumption = finite(car.entry.fuelConsumption, 2.2);
    car.lapProgress = (car.lapProgress || 0) + step / (baseLapMinutes * raceControl * weatherModifier);
    const lapsAdvanced = Math.floor(car.lapProgress);
    if (!lapsAdvanced) continue;
    car.lapProgress -= lapsAdvanced;

    const lapVariation = (rng.next() - 0.5) * baseLapMinutes * 0.05;
    const lapMinutes = baseLapMinutes * raceControl * weatherModifier + lapVariation + fatigueModifier;
    const fuelUsed = lapsAdvanced * fuelConsumption;
    car.fuelRemaining = Math.max(0, car.fuelRemaining - fuelUsed);
    car.tyreWear = clamp(car.tyreWear + lapsAdvanced * finite(car.entry.tyreWear, 0.8), 0, 100);
    car.brakeWear = clamp(car.brakeWear + lapsAdvanced * finite(car.entry.brakeWear, 0.45), 0, 100);
    car.currentStintMinutes += lapMinutes * lapsAdvanced;
    car.fatigue = clamp(car.fatigue + lapsAdvanced * 0.18, 0, 100);
    car.lapsCompleted += lapsAdvanced;
    car.totalTimeMinutes += lapMinutes * lapsAdvanced;
    car.lapHistory.push({lap: car.lapsCompleted, lapMinutes, fuelUsed, weather: next.weather});

    if (car.fuelRemaining <= 0) {
      car.retired = true;
      car.pitStatus = 'RETIRED · FUEL';
      next.events.push({lap: car.lapsCompleted, eventType: 'retirement', entryId: car.id, description: 'Fuel exhaustion'});
    } else if (rng.next() < (100 - reliability) / 100 * lapsAdvanced * 0.0008) {
      car.retired = true;
      car.pitStatus = 'RETIRED · MECHANICAL';
      next.events.push({lap: car.lapsCompleted, eventType: 'mechanical_failure', entryId: car.id, description: 'Mechanical failure'});
    } else if (car.tyreWear >= 92) {
      car.pitStatus = 'PIT REQUIRED';
    }
  }

  next.cars.sort((a, b) => {
    if (a.retired !== b.retired) return a.retired ? 1 : -1;
    return b.lapsCompleted - a.lapsCompleted || a.totalTimeMinutes - b.totalTimeMinutes;
  }).forEach((car, index) => {car.position = index + 1});

  next.lap = Math.max(0, ...next.cars.map(car => car.lapsCompleted));
  if (next.elapsedMinutes >= next.durationMinutes) {
    next.done = true;
    next.elapsedMinutes = next.durationMinutes;
  }
  return next;
}

export function setEnduranceRaceControl(state, phase) {
  if (!['green', 'yellow', 'safety_car', 'vsc', 'fcfcy', 'red'].includes(phase)) throw new Error('Unknown race-control phase.');
  return {...state, phase};
}

export function commandEndurancePit(state, entryId, command = {}) {
  const car = state.cars.find(candidate => String(candidate.id) === String(entryId));
  if (!car) throw new Error('Unknown endurance entry.');
  if (car.retired) throw new Error('A retired endurance entry cannot enter the pit.');
  const next = {
    ...state,
    cars: state.cars.map(candidate => candidate.id === car.id ? {
      ...candidate,
      pitStatus: command.changeDriver ? 'PIT · DRIVER CHANGE' :
        command.repair ? 'PIT · REPAIR' :
        command.tyreCompound ? `PIT · ${String(command.tyreCompound).toUpperCase()}` :
        'PIT NOW',
      pendingPit: {...command}
    } : candidate)
  };
  return next;
}

export function executeEndurancePit(state, entryId) {
  const car = state.cars.find(candidate => String(candidate.id) === String(entryId));
  if (!car?.pendingPit) return state;
  const command = car.pendingPit;
  const driverCount = car.entry.drivers?.length || 0;
  const currentIndex = car.entry.drivers?.findIndex(driver => String(driver.id) === String(car.currentDriverId)) ?? -1;
  const nextDriver = command.changeDriver && driverCount
    ? car.entry.drivers[(currentIndex + 1 + driverCount) % driverCount]
    : car.entry.drivers?.[currentIndex] || car.entry.drivers?.[0];
  const fuelCapacity = finite(car.entry.fuelCapacity, 100);
  const tyreCompound = command.tyreCompound || car.tyreCompound;
  return {
    ...state,
    cars: state.cars.map(candidate => candidate.id === car.id ? {
      ...candidate,
      fuelRemaining: command.addFuel === false ? candidate.fuelRemaining : fuelCapacity,
      tyreCompound,
      tyreWear: command.changeTyres === false ? candidate.tyreWear : 0,
      brakeWear: command.repair ? 0 : candidate.brakeWear,
      damage: command.repair ? 0 : candidate.damage,
      pitStops: candidate.pitStops + 1,
      pitStatus: 'ON TRACK',
      pendingPit: null,
      currentDriverId: nextDriver?.id || candidate.currentDriverId,
      currentStintMinutes: 0,
      fatigue: command.changeDriver ? 0 : candidate.fatigue,
      stints: [...candidate.stints, {
        stintNumber: candidate.stints.length + 1,
        startLap: candidate.lapsCompleted,
        elapsedMinutes: candidate.currentStintMinutes,
        driverId: nextDriver?.id || candidate.currentDriverId
      }]
    } : candidate),
    events: [...state.events, {
      lap: car.lapsCompleted,
      eventType: 'pit_stop',
      entryId: car.id,
      description: `Pit stop ${car.pitStops + 1}`
    }]
  };
}

export function getEnduranceClassifications(state) {
  const entries = [...state.cars].sort((a, b) => a.position - b.position);
  const classes = [...new Set(entries.map(car => car.classId).filter(Boolean))]
    .map(classId => ({
      classId,
      entries: entries.filter(car => car.classId === classId).map((car, index) => ({...car, classPosition: index + 1}))
    }));
  return {overall: entries.map((car, index) => ({...car, overallPosition: index + 1})), classes};
}
