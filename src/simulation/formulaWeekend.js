import {makeSeededRandom} from './random.js';

export const FORMULA_POINTS = {
  F2: {
    sprint: [10, 7, 5, 3, 2, 1],
    feature: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1],
    qualifyingPole: 2
  },
  F3: {
    sprint: [10, 9, 8, 7, 6, 5, 4, 3, 2, 1],
    feature: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1],
    qualifyingPole: 2
  }
};

const finite = (value, fallback = 50) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

export function reverseGrid(rows, amount = 10) {
  const ordered = [...rows].sort((a, b) => a.position - b.position);
  if (!amount || amount <= 0) return ordered;
  const reverseCount = Math.min(amount, ordered.length);
  return [
    ...ordered.slice(0, reverseCount).reverse(),
    ...ordered.slice(reverseCount)
  ].map((row, index) => ({...row, position: index + 1, gridPosition: index + 1}));
}

export function scoreFormulaEntry(entry, series = 'F2') {
  const driver = entry.driver || {};
  const car = entry.car || {};
  const rating = key => finite(driver[key] ?? car[key]);
  const base = (
    rating('pace') * 0.22 +
    rating('qualifying') * 0.16 +
    rating('racecraft') * 0.14 +
    rating('consistency') * 0.12 +
    rating('overtaking') * 0.10 +
    rating('defence') * 0.08 +
    rating('wet_weather') * 0.06 +
    rating('speed') * 0.06 +
    rating('reliability') * 0.06
  );
  return series === 'F3' ? base * 0.99 : base;
}

export function simulateFormulaQualifying(entries, {series = 'F2', seed = 'formula-qualifying', laps = 3} = {}) {
  const rng = makeSeededRandom(seed);
  return [...entries]
    .map(entry => {
      let best = Infinity;
      const lapTimes = [];
      for (let lap = 0; lap < Math.max(1, laps); lap += 1) {
        const trackEvolution = lap * -0.035;
        const variation = (rng.next() - 0.5) * 0.9;
        const lapTime = 90 - (scoreFormulaEntry(entry, series) - 50) * 0.015 + trackEvolution + variation;
        lapTimes.push(lapTime);
        best = Math.min(best, lapTime);
      }
      return {...entry, bestLap: best, lapTimes, position: 0};
    })
    .sort((a, b) => a.bestLap - b.bestLap)
    .map((entry, index) => ({...entry, position: index + 1, gridPosition: index + 1}));
}

export function simulateFormulaRace(qualifyingRows, {
  series = 'F2',
  sprint = false,
  seed = 'formula-race',
  laps = 24,
  pointsTable
} = {}) {
  const rng = makeSeededRandom(seed);
  const list = sprint ? reverseGrid(qualifyingRows, series === 'F2' ? 10 : 12) : [...qualifyingRows];
  const rows = list.map((entry, index) => {
    const performance = scoreFormulaEntry(entry, series);
    const mechanicalRisk = 1 - finite(entry.car?.reliability, 90) / 100;
    const retired = rng.next() < mechanicalRisk * 0.015;
    const variation = (rng.next() - 0.5) * (sprint ? 1.8 : 2.4);
    const pitTime = sprint ? 0 : 19.5;
    const lapTime = 92 - (performance - 50) * 0.018 + variation + (sprint ? 0 : pitTime / laps);
    return {
      ...entry,
      position: index + 1,
      lapsCompleted: retired ? Math.max(1, Math.floor(laps * (0.25 + rng.next() * 0.65))) : laps,
      retired,
      status: retired ? 'Retired' : 'Finished',
      bestLap: lapTime,
      totalTime: laps * lapTime,
      points: 0
    };
  }).sort((a, b) => {
    if (a.retired !== b.retired) return a.retired ? 1 : -1;
    if (a.retired && b.retired) return b.lapsCompleted - a.lapsCompleted;
    return a.totalTime - b.totalTime;
  }).map((row, index) => ({...row, position: index + 1}));

  const configuredTable = pointsTable || FORMULA_POINTS[series]?.[sprint ? 'sprint' : 'feature'];
  return rows.map(row => {
    const points = row.retired ? 0 : (configuredTable?.[row.position - 1] || 0);
    return {...row, points};
  });
}
