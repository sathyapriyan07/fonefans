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
