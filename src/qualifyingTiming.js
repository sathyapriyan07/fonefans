export const QUALIFYING_DELTA_HOLD_SECONDS = 2.5;

export const qualifyingBenchmarkIndex = (position, segment, cutoffIndex) =>
  ['Q1', 'Q2'].includes(segment)
    && Number.isInteger(cutoffIndex)
    && cutoffIndex > 0
    && position >= cutoffIndex
    ? cutoffIndex - 1
    : 0;

export const cumulativeSectorTime = (sectors, lastSectorIndex) => {
  if (lastSectorIndex < 0) return 0;
  let total = 0;
  for (let index = 0; index <= lastSectorIndex; index += 1) {
    if (!Number.isFinite(sectors?.[index])) return null;
    total += sectors[index];
  }
  return total;
};

export const cumulativeSectorDelta = (currentSectors, activeSector, liveTime, benchmarkSectors) => {
  const completedTime = cumulativeSectorTime(currentSectors, activeSector - 1);
  const targetTime = cumulativeSectorTime(benchmarkSectors, activeSector);
  return {
    targetTime,
    delta: Number.isFinite(completedTime) && Number.isFinite(liveTime) && Number.isFinite(targetTime)
      ? completedTime + liveTime - targetTime
      : null
  };
};

export const formatTimingDelta = delta => Number.isFinite(delta)
  ? `${delta > 0 ? '+' : delta < 0 ? '-' : '+'}${Math.abs(delta).toFixed(3)}`
  : '—';

export const qualifyingPresentationDuration = session => {
  if (!session) return 0;
  const latestLapFinish = Math.max(...(session.timeline || [])
    .filter(event => event.type === 'lapComplete' || event.type === 'invalidLap')
    .map(event => event.t));
  const holdEnd = Number.isFinite(latestLapFinish)
    ? latestLapFinish + QUALIFYING_DELTA_HOLD_SECONDS : 0;
  return Math.max(session.completionDuration ?? session.duration ?? 0, holdEnd);
};
