export function createPracticeTimeline(rows = [], random = Math.random) {
  const events = [];
  let latestEvent = 0;
  const initialWeather = rows[0]?.lapHistory?.[0]?.weather || null;
  let previousWetness = Number(initialWeather?.wetness) || 0;
  const runOrder = [...rows];
  for (let index = runOrder.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [runOrder[index], runOrder[swapIndex]] = [runOrder[swapIndex], runOrder[index]];
  }
  const launchOffsets = new Map();
  const firstLapFinishes = [];
  let initialLaunch = 0;
  for (const [index, entry] of runOrder.entries()) {
    if (index < 5) {
      launchOffsets.set(entry, initialLaunch);
      const firstLapTime = Number(entry.lapHistory?.[0]?.time) || 90;
      firstLapFinishes.push(initialLaunch + 22 + firstLapTime);
      initialLaunch += 4 + random() * 5;
      continue;
    }
    firstLapFinishes.sort((a, b) => a - b);
    const finishedAt = firstLapFinishes.shift();
    const releaseAt = finishedAt + 1 + random() * 4;
    launchOffsets.set(entry, releaseAt);
    const firstLapTime = Number(entry.lapHistory?.[0]?.time) || 90;
    firstLapFinishes.push(releaseAt + 22 + firstLapTime);
  }

  for (const [entryIndex, entry] of runOrder.entries()) {
    let nextRun = launchOffsets.get(entry);
    for (const [lapIndex, lap] of (entry.lapHistory || []).entries()) {
      const lapNumber = lapIndex + 1;
      const lapTime = Number(lap.time) || 90;
      const lapStart = nextRun + 22;
      const sectors = [lapTime * 0.31, lapTime * 0.34, lapTime * 0.35];
      sectors[2] = lapTime - sectors[0] - sectors[1];
      events.push({ t: nextRun, type: 'pitExit', driverId: entry.driver.id, tyreCompound: lap.compound, lap: lapNumber });
      events.push({ t: lapStart, type: 'lapStart', driverId: entry.driver.id, tyreCompound: lap.compound, lap: lapNumber });
      if (entryIndex === 0 && lap.weather && Math.abs(Number(lap.weather.wetness) - previousWetness) >= 0.08) {
        previousWetness = Number(lap.weather.wetness) || 0;
        events.push({ t: lapStart, type: 'weatherChange', weather: lap.weather });
      }
      let sectorTime = 0;
      sectors.forEach((time, index) => {
        sectorTime += time;
        events.push({ t: lapStart + sectorTime, type: 'sectorComplete', driverId: entry.driver.id, sector: index + 1, sectorTime: time, lap: lapNumber });
      });
      const lapEnd = lapStart + lapTime;
      events.push({ t: lapEnd, type: 'lapComplete', driverId: entry.driver.id, lapTime, sectors, lap: lapNumber, tyreCompound: lap.compound });
      events.push({ t: lapEnd + 8, type: 'pitEntry', driverId: entry.driver.id, lap: lapNumber });
      latestEvent = Math.max(latestEvent, lapEnd + 8);
      nextRun = lapEnd + 28;
    }
  }
  events.sort((a, b) => a.t - b.t || (a.type === 'lapComplete' ? 1 : -1));
  return { events, duration: latestEvent + 12, initialWeather };
}

export function applyPracticeDriverControls(baseEvents, {
  elapsed = 0,
  runChangesByDriver = {},
  paceChangesByDriver = {},
  goOutRequestsByDriver = {},
  startedLapsByDriver = {}
} = {}) {
  const lapEventTypes = new Set(['pitExit', 'lapStart', 'sectorComplete', 'lapComplete', 'pitEntry']);
  const driverIds = [...new Set(baseEvents.filter(event => event.driverId != null).map(event => String(event.driverId)))];
  const events = baseEvents.filter(event => event.driverId == null || !lapEventTypes.has(event.type));

  for (const driverId of driverIds) {
    const driverEvents = baseEvents.filter(event => String(event.driverId) === driverId && lapEventTypes.has(event.type));
    const laps = new Map();
    for (const event of driverEvents) {
      if (!laps.has(event.lap)) laps.set(event.lap, []);
      laps.get(event.lap).push(event);
    }

    let previousLapEnd = null;
    for (const [lapNumber, lapEvents] of [...laps.entries()].sort(([a], [b]) => a - b)) {
      const pitExit = lapEvents.find(event => event.type === 'pitExit');
      const lapStart = lapEvents.find(event => event.type === 'lapStart');
      const lapComplete = lapEvents.find(event => event.type === 'lapComplete');
      if (!pitExit || !lapStart || !lapComplete) continue;

      const request = (goOutRequestsByDriver[driverId] || []).find(item => Number(item.lap) === Number(lapNumber));
      const startAt = request
        ? request.afterTime
        : previousLapEnd == null
          ? pitExit.t
          : previousLapEnd + 28;
      const started = (startedLapsByDriver[driverId] || []).includes(Number(lapNumber));
      const runLimit = (runChangesByDriver[driverId] || []).reduce(
        (limit, change) => startAt > change.afterTime ? change.runs : limit,
        laps.size
      );
      if (lapNumber > runLimit && !request && !started) continue;

      const outLapDuration = lapStart.t - pitExit.t;
      const lapStartAt = startAt + outLapDuration;
      const boost = (paceChangesByDriver[driverId] || []).reduce(
        (value, change) => lapStartAt > change.afterTime ? change.boost : value,
        0
      );
      const lapTime = Math.max(35, lapComplete.lapTime - boost * 0.043);
      const ratio = lapTime / lapComplete.lapTime;
      const sectors = lapComplete.sectors.map(time => time * ratio);
      const sectorEvents = lapEvents.filter(event => event.type === 'sectorComplete').sort((a, b) => a.sector - b.sector);
      let sectorElapsed = 0;

      events.push({ ...pitExit, t: startAt });
      events.push({ ...lapStart, t: lapStartAt });
      for (const event of sectorEvents) {
        const index = event.sector - 1;
        sectorElapsed += sectors[index];
        events.push({ ...event, t: lapStartAt + sectorElapsed, sectorTime: sectors[index] });
      }
      const lapEnd = lapStartAt + lapTime;
      events.push({ ...lapComplete, t: lapEnd, lapTime, sectors });
      const pitEntry = lapEvents.find(event => event.type === 'pitEntry');
      if (pitEntry) events.push({ ...pitEntry, t: lapEnd + (pitEntry.t - lapComplete.t) });
      previousLapEnd = lapEnd;
    }
  }

  events.sort((a, b) => a.t - b.t || (a.type === 'lapComplete' ? 1 : -1));
  const latestEvent = Math.max(elapsed, ...events.map(event => event.t));
  return { events, duration: latestEvent + 12 };
}

export function practiceResultsFromTimeline(baseRows, events) {
  return baseRows.map(row => {
    const completedLaps = events
      .filter(event => event.type === 'lapComplete' && String(event.driverId) === String(row.driver?.id))
      .sort((a, b) => a.lap - b.lap);
    const laps = completedLaps
      .map(event => ({
        ...(row.lapHistory?.[event.lap - 1] || {}),
        time: event.lapTime,
        compound: event.tyreCompound,
        sectors: event.sectors
      }));
    const bestLap = Math.min(...laps.map(lap => lap.time));
    const bestIndex = laps.findIndex(lap => lap.time === bestLap);
    const best = laps[bestIndex];
    const bestOriginal = row.lapHistory?.[completedLaps[bestIndex]?.lap - 1];
    const longRun = laps.slice(2).map(lap => lap.time);
    return {
      ...row,
      practiceScore: -bestLap,
      bestLap,
      sectors: best?.sectors || [],
      lapCount: laps.length,
      lapHistory: laps,
      longRunAverage: longRun.length ? longRun.reduce((sum, time) => sum + time, 0) / longRun.length : null,
      tyreCompound: best?.compound || row.tyreCompound,
      tyreAge: (bestOriginal?.tyreAge ?? 0) + 1,
      fuelLoad: bestOriginal?.fuelLoad ?? row.fuelLoad
    };
  }).sort((a, b) => b.practiceScore - a.practiceScore)
    .map((row, index) => ({ ...row, practicePos: index + 1 }));
}
