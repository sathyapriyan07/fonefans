import test from 'node:test';
import assert from 'node:assert/strict';
import {activateDriverBoost,advanceRaceIfRunning,advanceRaceLap,applyDriverPerformanceBoosts,applyPracticeSubstitutions,applyTeamPerformanceBoosts,calculateStandings,calculateTeammateHeadToHead,createRaceState,getBestCareerPositions,getCareerChampionships,getCareerRecords,getCareerStats,getClassification,getTeamCareerStats,getTitleContenders,getWeekendAwards,practice,qualify,requiresMandatoryDryTyreCompounds,setDriverRaceAdjustments,setPitInstruction,setTeamRaceAdjustments,simulateQualifyingSession,simulateQualifyingWeekend,simulateRace,TYRES} from './sim.js';

function entry(id,{driver={},team={},car={}}={}){
 return {
  driver:{id,name:`Driver ${id}`,...driver},
  team:{id:`team-${id}`,name:`Team ${id}`,...team},
  d:{speed:70,race:70,qualifying:70,experience:60,consistency:75,overtaking:60,defence:60,...driver},
  c:{speed:70,race:70,performance:70,qualifying:70,reliability:90,...car}
 };
}
const circuit={laps:8,circuit_length_km:5.1,straight_line_importance:0.6,overtaking_difficulty:0.35};

test('individual performance boosts affect only the selected driver and apply idempotently',()=>{
 const entries=[entry(1),entry(2)];
 const boosted=applyDriverPerformanceBoosts(entries,{'1':10});
 assert.equal(boosted[0].c.speed,80);
 assert.equal(boosted[1].c.speed,70);
 assert.equal(applyDriverPerformanceBoosts(boosted,{'1':10})[0].c.speed,80);
 assert.equal(applyDriverPerformanceBoosts(boosted,{'1':0})[0].c.speed,70);
});

test('independent simulations produce random but valid race timing',()=>{
 const entries=[entry(1),entry(2,{driver:{speed:77}}),entry(3,{car:{speed:78}})];
 const a=simulateRace({entries,race:circuit,strategies:{'team-1':{stops:1,tyre:'medium'}}});
 const b=simulateRace({entries,race:circuit,strategies:{'team-1':{stops:1,tyre:'medium'}}});
 assert.notDeepEqual(a.state.cars.map(car=>car.lapHistory.map(lap=>lap.time)),b.state.cars.map(car=>car.lapHistory.map(lap=>lap.time)));
 assert.ok([...a.classification,...b.classification].every(car=>Number.isFinite(car.totalTime)&&car.totalTime>=0));
});

test('season standings aggregate sprint and race points with Grand Prix wins and podiums',()=>{
 const driverA={id:1,name:'Driver A',code:'DRA'},driverB={id:2,name:'Driver B',code:'DRB'};
 const teamA={id:'team-a',name:'Team A'},teamB={id:'team-b',name:'Team B'};
 const standings=calculateStandings([
  {round:2,sprintResults:[{driver:driverB,team:teamB,pos:1,pts:8}],raceResults:[
   {driver:driverA,team:teamA,pos:1,pts:25},
   {driver:driverB,team:teamB,pos:2,pts:18}
  ],qualifyingResults:[{driver:driverB,team:teamB,position:1,polePosition:true}]},
  {round:1,sprintResults:[{driver:driverA,team:teamA,pos:2,pts:7}],raceResults:[
   {driver:driverB,team:teamB,pos:1,pts:25},
   {driver:driverA,team:teamA,pos:3,pts:15}
  ],qualifyingResults:[{driver:driverA,team:teamA,position:1,polePosition:true}]}
 ],[
  {driver:driverA,team:teamA},
  {driver:driverB,team:teamB},
  {driver:{id:3,name:'Driver C'},team:{id:'team-c',name:'Team C'}}
 ]);
 assert.deepEqual(standings.drivers.map(row=>[row.id,row.points,row.wins,row.podiums,row.poles]),[
  [2,51,1,2,1],[1,47,1,2,1],[3,0,0,0,0]
 ]);
 assert.deepEqual(standings.drivers.map(row=>row.code),['DRB','DRA','']);
 assert.deepEqual(standings.teams.map(row=>[row.id,row.points,row.wins,row.podiums,row.poles]),[
  ['team-b',51,1,2,1],['team-a',47,1,2,1],['team-c',0,0,0,0]
 ]);
});

test('title contenders include only drivers who can reach the lead with remaining race and sprint points',()=>{
 const drivers=[
  {id:1,points:100},
  {id:2,points:42},
  {id:3,points:41}
 ];
 const calendar=[
  {id:1,is_sprint:true},
  {id:2,is_sprint:false},
  {id:3,is_sprint:true},
  {id:4,is_sprint:true}
 ];
 const completedRaces=[
  {raceId:2,raceResults:[{}],sprintResults:[]},
  {raceId:3,raceResults:[],sprintResults:[{}]},
  {raceId:4,raceResults:[{}],sprintResults:[{}]}
 ];
 assert.deepEqual(getTitleContenders(drivers,calendar,completedRaces),drivers.slice(0,2));
});

test('season standings preserve team logos when saved race snapshots omit them',()=>{
 const driver={id:1,name:'Driver A',code:'DRA'};
 const team={id:'team-a',name:'Team A',logo_normal:'https://example.test/team-a.png'};
 const standings=calculateStandings([
  {round:1,raceResults:[{driver:{id:1,name:'Driver A'},team:{id:'team-a',name:'Team A'},position:1,points:25}]}
 ],[{driver,team}]);
 assert.equal(standings.drivers[0].team.logo_normal,team.logo_normal);
});

test('season constructor standings preserve team logos',()=>{
 const team={id:'team-a',name:'Team A',logo_normal:'https://example.test/team-a.png'};
 const standings=calculateStandings([], [{driver:{id:1,name:'Driver A'},team}]);
 assert.equal(standings.teams[0].logo_normal,team.logo_normal);
});

test('weekend awards identify poles, fastest laps, and a Grand Slam across every session',()=>{
 const driverA=entry(1).driver,driverB=entry(2).driver;
 const phases=['practice1','practice2','practice3','qualifying','race'];
 const results={
  practice1:[{driver:driverA,practicePos:1},{driver:driverB,practicePos:2}],
  practice2:[{driver:driverA,practicePos:1},{driver:driverB,practicePos:2}],
  practice3:[{driver:driverA,practicePos:1},{driver:driverB,practicePos:2}],
  qualifying:[{driver:driverA,position:2,bestLap:89.9},{driver:driverB,position:1,bestLap:90.1}]
 };
 const raceRows=[
  {driver:driverA,position:1,bestLap:91.2},
  {driver:driverB,position:2,bestLap:90.8}
 ];
 assert.deepEqual(getWeekendAwards(phases,results,raceRows),{
  poleDriverId:1,sprintPoleDriverId:null,fastestLapDriverId:2,
  sprintFastestLapDriverId:null,raceWinnerId:1,sprintWinnerId:null,grandSlamDriverId:1
 });
 results.practice2=[{driver:driverB,practicePos:1},{driver:driverA,practicePos:2}];
 assert.equal(getWeekendAwards(phases,results,raceRows).grandSlamDriverId,null);
});

test('sprint weekend awards capture sprint pole, win, and fastest lap',()=>{
 const driverA=entry(1).driver,driverB=entry(2).driver;
 const phases=['practice1','sprintQualifying','sprint','qualifying','race'];
 const results={
  practice1:[{driver:driverA,practicePos:1}],
  sprintQualifying:[{driver:driverA,position:1,bestLap:89.7},{driver:driverB,position:2,bestLap:90.2}],
  sprint:[{driver:driverB,position:1,bestLap:90.1},{driver:driverA,position:2,bestLap:90.4}],
  qualifying:[{driver:driverA,position:1,bestLap:89.8}]
 };
 assert.deepEqual(getWeekendAwards(phases,results,[]),{
  poleDriverId:1,sprintPoleDriverId:1,fastestLapDriverId:null,
  sprintFastestLapDriverId:2,raceWinnerId:null,sprintWinnerId:2,grandSlamDriverId:null
 });
});

test('teammate head-to-head compares only shared team sessions and aggregates points',()=>{
 const lineups=[{
  team_id:10,year:2025,driver_1_id:1,driver_2_id:2,reserve_driver_id:3,
  teams:{name:'Team A',color:'#123456'}
 }];
 const rows=[
  {grid_id:5,race_id:7,team_id:10,driver_id:1,session_type:'qualifying',position:1,points:0,races:{year:2025}},
  {grid_id:5,race_id:7,team_id:10,driver_id:2,session_type:'qualifying',position:2,points:0,races:{year:2025}},
  {grid_id:5,race_id:7,team_id:10,driver_id:1,session_type:'race',position:2,points:18,races:{year:2025}},
  {grid_id:5,race_id:7,team_id:10,driver_id:2,session_type:'race',position:1,points:25,races:{year:2025}},
  {grid_id:5,race_id:7,team_id:10,driver_id:1,session_type:'sprintQualifying',position:2,points:0,races:{year:2025}},
  {grid_id:5,race_id:7,team_id:10,driver_id:2,session_type:'sprintQualifying',position:1,points:0,races:{year:2025}},
  {grid_id:5,race_id:7,team_id:10,driver_id:1,session_type:'sprint',position:1,points:8,races:{year:2025}},
  {grid_id:5,race_id:7,team_id:10,driver_id:2,session_type:'sprint',position:2,points:7,races:{year:2025}},
  {grid_id:5,race_id:7,team_id:99,driver_id:1,session_type:'race',position:1,points:25,races:{year:2025}}
 ];
 const [record]=calculateTeammateHeadToHead(1,lineups,rows);
 assert.equal(record.teammateId,2);
 assert.equal(record.teamName,'Team A');
 assert.deepEqual(record.qualifying,{wins:1,losses:0,ties:0});
 assert.deepEqual(record.race,{wins:0,losses:1,ties:0});
 assert.deepEqual(record.sprintQualifying,{wins:0,losses:1,ties:0});
 assert.deepEqual(record.sprint,{wins:1,losses:0,ties:0});
 assert.equal(record.driverPoints,26);
 assert.equal(record.teammatePoints,32);
 assert.equal(record.sharedRaces,1);
});

test('practice substitution replaces only the selected driver and keeps their team car',()=>{
 const first=entry(1),second=entry(2);
 const reserve={id:99,name:'Reserve Driver',code:'RSV',number:99,driver_ratings:[{speed:88,race:80}]};
 const entries=[first,second];
 const substituted=applyPracticeSubstitutions(entries,[
  {team_id:'team-1',reserve_driver_id:99}
 ],[reserve],{'team-1':'1'});
 assert.equal(substituted[0].driver.id,99);
 assert.equal(substituted[0].driver.name,'Reserve Driver');
 assert.equal(substituted[0].team.id,first.team.id);
 assert.equal(substituted[0].c,first.c);
 assert.equal(substituted[0].d.speed,88);
 assert.deepEqual(substituted[0].substituteFor,{id:1,name:'Driver 1',code:undefined,number:undefined});
 assert.equal(substituted[1],second);
 assert.equal(entries[0].driver.id,1);
});

test('best career positions use Grand Prix starts, finishes, and qualifying only',()=>{
 assert.deepEqual(getBestCareerPositions([
  {session_type:'race',position:3,result:{gridPosition:6},retired:false,status:'Finished'},
  {session_type:'race',position:1,result:{gridPosition:4},retired:true,status:'Retired'},
  {session_type:'race',position:2,result:{gridPosition:2},retired:false,status:'Finished'},
  {session_type:'sprint',position:1,result:{gridPosition:1},retired:false,status:'Finished'},
  {session_type:'qualifying',position:2},
  {session_type:'qualifying',position:5},
  {session_type:'sprintQualifying',position:1}
 ]),{
  bestStartingPosition:2,bestFinish:2,bestQualifying:2
 });
 assert.deepEqual(getBestCareerPositions([]),{
  bestStartingPosition:null,bestFinish:null,bestQualifying:null
 });
});

test('career stats calculate starts, points, and averages from saved weekend results',()=>{
 assert.deepEqual(getCareerStats([
  {grid_id:1,race_id:1,session_type:'race',position:1,points:25,race_win:true,result:{gridPosition:1}},
  {grid_id:1,race_id:1,session_type:'sprint',position:2,points:7},
  {grid_id:1,race_id:1,session_type:'qualifying',position:1,pole_position:true},
  {grid_id:1,race_id:2,session_type:'qualifying',position:10},
  {grid_id:1,race_id:2,session_type:'race',position:12,points:0,retired:true,status:'Retired'},
  {grid_id:1,race_id:3,session_type:'race',position:7,points:6,result:{gridPosition:3}}
 ]),{
  starts:3,points:38,poleToWinConversion:100,pointsFinishPercentage:2/3*100,podiumPercentage:1/3*100,
  averageStartingPosition:14/3,averageFinishingPosition:4,
  averagePointsPerRace:38/3,frontRowStarts:1,topTenStarts:3,topTenFinishes:2
 });
 assert.equal(getCareerStats([]).averagePointsPerRace,null);
});

test('career records find best season totals and race grid-position records',()=>{
 const results=[
  {session_type:'qualifying',grid_id:1,race_id:1,position:1,pole_position:true,races:{year:2024}},
  {session_type:'race',grid_id:1,race_id:1,position:1,points:25,race_win:true,result:{gridPosition:8},races:{year:2024,name:'Opening GP'}},
  {session_type:'qualifying',grid_id:1,race_id:2,position:1,pole_position:true,races:{year:2024}},
  {session_type:'race',grid_id:1,race_id:2,position:2,points:18,result:{gridPosition:2},races:{year:2024,name:'Second GP'}},
  {session_type:'race',grid_id:1,race_id:3,position:1,points:25,race_win:true,result:{gridPosition:3},races:{year:2024,name:'Third GP'}},
  {session_type:'qualifying',grid_id:2,race_id:4,position:1,pole_position:true,races:{year:2025}},
  {session_type:'race',grid_id:2,race_id:4,position:1,points:25,race_win:true,result:{gridPosition:19},races:{year:2025,name:'Final GP'}},
  {session_type:'race',grid_id:2,race_id:5,position:3,points:15,result:{gridPosition:4},races:{year:2025,name:'Last GP'}},
  {session_type:'race',grid_id:2,race_id:6,position:1,race_win:true,retired:true,result:{gridPosition:22},races:{year:2025,name:'Retirement'}}
 ];
 assert.deepEqual(getCareerRecords(results),{
  mostWinsInSeason:{value:2,year:2024},
  mostPodiumsInSeason:{value:3,year:2024},
  mostPolesInSeason:{value:2,year:2024},
  mostConsecutivePointsFinishes:5,
  mostConsecutivePodiumFinishes:5,
  mostConsecutiveWins:2,
  mostConsecutivePoles:3,
  mostPositionsGained:{value:18,year:2025,raceName:'Final GP'},
  furthestWinningPosition:{position:19,year:2025,raceName:'Final GP'}
 });
 assert.deepEqual(getCareerRecords([]),{
  mostWinsInSeason:null,mostPodiumsInSeason:null,mostPolesInSeason:null,
  mostConsecutivePointsFinishes:0,mostConsecutivePodiumFinishes:0,
  mostConsecutiveWins:0,mostConsecutivePoles:0,
  mostPositionsGained:{value:null,year:null,raceName:null},furthestWinningPosition:null
 });
});

test('career streak records count consecutive Grand Prix results in chronological order',()=>{
 const race=(round,position,points)=>({
  session_type:'race',race_id:round,position,points,race_win:position===1,races:{year:2024,round}
 });
 const qualifying=(round,polePosition)=>({
  session_type:'qualifying',race_id:round,pole_position:polePosition,races:{year:2024,round}
 });
 const results=[
  race(5,1,25),race(4,1,25),race(3,5,10),race(2,2,18),race(1,1,25),
  qualifying(6,true),qualifying(5,true),qualifying(4,false),
  qualifying(3,true),qualifying(2,true),qualifying(1,true)
 ];
 const records=getCareerRecords(results);
 assert.equal(records.mostConsecutivePointsFinishes,5);
 assert.equal(records.mostConsecutivePodiumFinishes,2);
 assert.equal(records.mostConsecutiveWins,2);
 assert.equal(records.mostConsecutivePoles,3);
});

test('career championships count completed seasons where the driver leads the final standings',()=>{
 const driverResults=[
  {grid_id:1,race_id:11,session_type:'race',races:{year:2024}},
  {grid_id:1,race_id:12,session_type:'race',races:{year:2024}}
 ];
 const calendar=[{id:11,year:2024,round:1},{id:12,year:2024,round:2}];
 const seasonResults=[
  {grid_id:1,race_id:11,session_type:'race',position:1,points:25,drivers:{id:1,name:'Driver A'},teams:{id:1,name:'Team A'}},
  {grid_id:1,race_id:11,session_type:'sprint',position:2,points:7,drivers:{id:1,name:'Driver A'},teams:{id:1,name:'Team A'}},
  {grid_id:1,race_id:11,session_type:'race',position:2,points:18,drivers:{id:2,name:'Driver B'},teams:{id:2,name:'Team B'}},
  {grid_id:1,race_id:12,session_type:'race',position:1,points:25,drivers:{id:1,name:'Driver A'},teams:{id:1,name:'Team A'}},
  {grid_id:1,race_id:12,session_type:'race',position:2,points:18,drivers:{id:2,name:'Driver B'},teams:{id:2,name:'Team B'}}
 ];
 assert.equal(getCareerChampionships(1,driverResults,seasonResults,calendar),1);
 assert.equal(getCareerChampionships(2,driverResults,seasonResults,calendar),0);
 assert.equal(getCareerChampionships(1,driverResults,seasonResults.slice(0,3),calendar),0);
});

test('team career stats calculate points and double results by Grand Prix weekend',()=>{
 assert.deepEqual(getTeamCareerStats([
  {grid_id:1,race_id:10,session_type:'race',driver_id:1,position:1,points:25,race_win:true},
  {grid_id:1,race_id:10,session_type:'race',driver_id:2,position:2,points:18},
  {grid_id:1,race_id:11,session_type:'race',driver_id:1,position:2,points:18},
  {grid_id:1,race_id:11,session_type:'race',driver_id:2,position:3,points:15},
  {grid_id:1,race_id:12,session_type:'race',driver_id:1,position:1,points:0,retired:true},
  {grid_id:1,race_id:12,session_type:'race',driver_id:2,position:4,points:12},
  {grid_id:2,race_id:10,session_type:'race',driver_id:3,position:3,points:15},
  {grid_id:1,race_id:10,session_type:'sprint',driver_id:1,position:2,points:7}
 ]),{
  points:110,averagePointsPerRace:110/4,wins:1,podiums:5,oneTwoFinishes:1,doublePodiums:2,doublePoints:2
 });
 assert.equal(getTeamCareerStats([]).averagePointsPerRace,null);
});

test('qualifying sets the starting grid and grid penalties move a driver back',()=>{
 const rows=qualify([entry(1),entry(2,{driver:{qualifying:100,speed:90}}),entry(3)],{race:circuit,gridPenalties:{2:2}});
 assert.deepEqual(rows.map(row=>row.grid),[1,2,3]);
 assert.equal(rows.find(row=>row.driver.id===2).grid,3);
 assert.ok(rows.every(row=>row.invalidLap
  ? row.bestLap===Infinity
  : Number.isFinite(row.bestLap)&&Math.abs(row.sectors.reduce((a,b)=>a+b,0)-row.bestLap)<1e-8));
});

test('qualifying is deterministic for the same seed and produces Q1, Q2, and Q3 fields',()=>{
 const entries=Array.from({length:20},(_,index)=>entry(index+1));
 const options={race:circuit,weather:'variable',seed:'2025-monaco'};
 const first=simulateQualifyingWeekend(entries,options);
 const second=simulateQualifyingWeekend(entries,options);
 assert.deepEqual(first,second);
 assert.deepEqual(first.sessions.map(session=>[session.session,session.fieldSize,session.qualified.length]),[
  ['Q1',20,15],['Q2',15,10],['Q3',10,10]
 ]);
 assert.equal(new Set(first.results.map(row=>String(row.driver.id))).size,entries.length);
 assert.equal(first.results.length,entries.length);
 const sprint=simulateQualifyingWeekend(entries,{...options,sprint:true});
 assert.deepEqual(sprint.sessions.map(session=>[session.session,session.clockDuration]),[
  ['SQ1',12*60],['SQ2',10*60],['SQ3',8*60]
 ]);
 const oddField=simulateQualifyingWeekend([...entries,entry(21)],options);
 assert.deepEqual(oddField.sessions.map(session=>[session.session,session.fieldSize,session.qualified.length]),[
  ['Q1',21,16],['Q2',16,10],['Q3',10,10]
 ]);
});

test('team performance affects qualifying pace alongside driver and car ratings',()=>{
 const run=performance=>simulateQualifyingSession([entry(1,{team:{performance}})],{
  session:'Q3',seed:'team-performance-qualifying',noise:0,redFlag:false,yellowFlag:false,weatherChange:false
 });
 assert.ok(run(100).standings[0].bestLap<run(0).standings[0].bestLap);
});

test('qualifying counts laps started before the flag even when they finish after it',()=>{
 const entries=Array.from({length:20},(_,index)=>entry(index+1));
 const session=simulateQualifyingSession(entries,{session:'Q1',seed:'flag-test'});
 const starts=session.timeline.filter(event=>event.type==='lapStart');
 const completions=session.timeline.filter(event=>event.type==='lapComplete'||event.type==='invalidLap');
 assert.ok(starts.every(event=>event.clock<session.clockDuration));
 assert.ok(completions.some(event=>event.clock>session.clockDuration));
 assert.ok(completions.every(event=>starts.some(start=>String(start.driverId)===String(event.driverId)&&start.clock<session.clockDuration)));
 assert.ok(session.completionDuration>session.duration);
 assert.equal(session.completionDuration,Math.max(session.duration,...completions.map(event=>event.t)));
});

test('all qualifying drivers get an early pit exit and later runs are staggered',()=>{
 const entries=Array.from({length:20},(_,index)=>entry(index+1));
 const session=simulateQualifyingSession(entries,{
  session:'Q1',seed:'pit-exit-stagger',runCounts:Object.fromEntries(entries.map(row=>[row.driver.id,3])),redFlag:false
 });
 const exits=session.timeline.filter(event=>event.type==='pitExit');
 const firstExitByDriver=new Map();
 for(const event of exits){
  if(!firstExitByDriver.has(String(event.driverId)))firstExitByDriver.set(String(event.driverId),event);
 }
 assert.equal(firstExitByDriver.size,entries.length);
 assert.ok([...firstExitByDriver.values()].every(event=>event.clock<3*60));
 const finalFiveMinuteExits=exits.filter(event=>event.clock>=session.clockDuration-5*60);
 assert.ok(finalFiveMinuteExits.length>0);
 assert.ok(new Set(finalFiveMinuteExits.map(event=>event.driverId)).size>1);
 assert.ok(exits.every(event=>event.clock<session.clockDuration));
});

test('qualifying handles red, yellow, and weather-change events deterministically',()=>{
 const entries=Array.from({length:6},(_,index)=>entry(index+1));
 const options={session:'Q1',seed:'control-flags',weather:'variable',redFlag:true,yellowFlag:true,weatherChange:true};
 const first=simulateQualifyingSession(entries,options),second=simulateQualifyingSession(entries,options);
 assert.deepEqual(first,second);
 assert.equal(first.addedSeconds,60);
 assert.ok(first.timeline.some(event=>event.type==='red'));
 assert.ok(first.timeline.some(event=>event.type==='redResume'));
 assert.ok(first.timeline.some(event=>event.type==='weatherChange'));
 assert.ok(first.timeline.some(event=>event.type==='yellow'&&event.sector===2));
 assert.ok(first.timeline.some(event=>event.type==='invalidLap'&&event.reason==='Yellow flag'));
 assert.deepEqual(first.timeline.filter(event=>event.type==='flag').map(event=>[event.t,event.clock]),[[first.clockDuration+60,first.clockDuration]]);
});

test('qualifying run plans respect requested runs and available tyre sets',()=>{
 const driver=entry(1);
 const threeRuns=simulateQualifyingSession([driver],{
  session:'Q3',seed:'run-count',teamStrategies:{'team-1':{qualifyingRuns:3}},tyreSetsAvailable:{1:3},redFlag:false
 });
 const starts=threeRuns.timeline.filter(event=>event.type==='lapStart');
 assert.equal(starts.length,3);
 assert.ok(starts[1].clock-starts[0].clock>threeRuns.standings[0].bestLap);
 const limited=simulateQualifyingSession([driver],{
  session:'Q3',seed:'run-count',teamStrategies:{'team-1':{qualifyingRuns:3}},tyreSetsAvailable:{1:2},redFlag:false
 });
 assert.equal(limited.timeline.filter(event=>event.type==='lapStart').length,2);
});

test('live qualifying controls add only future attempts and apply pace boosts from the next lap',()=>{
 const driver=entry(1);
 const options={session:'Q1',seed:'live-driver-controls',runCounts:{1:1},redFlag:false,weatherChange:false};
 const initial=simulateQualifyingSession([driver],options);
 const threeRunSchedule=simulateQualifyingSession([driver],{...options,runCounts:{1:3}});
 const firstRunStart=threeRunSchedule.timeline.find(event=>event.type==='lapStart'&&event.run===1).t;
 const secondRunStart=threeRunSchedule.timeline.find(event=>event.type==='lapStart'&&event.run===2).t;
 const adjusted=simulateQualifyingSession([driver],{
  ...options,
  baseRunCountsBySession:{Q1:{1:1}},
  runCountChangesBySession:{Q1:{1:[{runs:3,selection:3,afterTime:secondRunStart}]}},
  paceBoostChangesBySession:{Q1:{1:[{boost:10,afterTime:firstRunStart+1}]}}
 });
 const adjustedStarts=adjusted.timeline.filter(event=>event.type==='lapStart');
 assert.deepEqual(adjustedStarts.map(event=>event.run),[1,3]);
 assert.ok(adjustedStarts[1].t>firstRunStart+1);
 const initialLap=initial.timeline.find(event=>event.type==='lapComplete'||event.type==='invalidLap');
 const adjustedFirstLap=adjusted.timeline.find(event=>event.run===1&&(event.type==='lapComplete'||event.type==='invalidLap'));
 assert.equal(adjustedFirstLap.lapTime,initialLap.lapTime);
 const unboostedThirdRun=threeRunSchedule.timeline.find(event=>event.run===3&&(event.type==='lapComplete'||event.type==='invalidLap'));
 const boostedThirdRun=adjusted.timeline.find(event=>event.run===3&&(event.type==='lapComplete'||event.type==='invalidLap'));
 assert.ok(boostedThirdRun.lapTime<unboostedThirdRun.lapTime);
});

test('a live go-out request queues the next run after the active lap returns to the garage',()=>{
 const driver=entry(1);
 const options={session:'Q1',seed:'live-go-out',runCounts:{1:1},redFlag:false,weatherChange:false};
 const initial=simulateQualifyingSession([driver],options);
 const garageReturn=initial.timeline.find(event=>event.type==='pitEntry'&&event.run===1);
 const invalidLap=initial.timeline.find(event=>event.type==='invalidLap'&&event.run===1);
 const afterTime=garageReturn?garageReturn.t+1:invalidLap.t+24;
 const adjusted=simulateQualifyingSession([driver],{
  ...options,
  baseRunCountsBySession:{Q1:{1:1}},
  goOutRequestsBySession:{Q1:{1:[{run:2,afterTime}]}}
 });
 const secondRunExit=adjusted.timeline.find(event=>event.type==='pitExit'&&event.run===2);
 const secondRunStart=adjusted.timeline.find(event=>event.type==='lapStart'&&event.run===2);
 assert.equal(secondRunExit.t,afterTime);
 assert.ok(secondRunStart.t>afterTime);
 assert.equal(adjusted.timeline.filter(event=>event.type==='lapStart').length,2);
});

test('qualifying ranks invalid laps behind valid laps and retains elimination order',()=>{
 const entries=Array.from({length:100},(_,index)=>entry(index+1));
 const simulation=simulateQualifyingWeekend(entries,{race:circuit,seed:'classification-test',knockout:false});
 const valid=simulation.results.filter(row=>Number.isFinite(row.bestLap));
 const invalid=simulation.results.filter(row=>!Number.isFinite(row.bestLap));
 assert.ok(invalid.length>0);
 assert.ok(valid.every(row=>!row.invalidLap));
 assert.ok(invalid.every(row=>row.invalidLap));
 assert.ok(simulation.results.findIndex(row=>row.invalidLap)>=valid.length);
 const knockout=simulateQualifyingWeekend(entries.slice(0,20),{race:circuit,seed:'elimination-order'});
 for(const session of knockout.sessions.slice(0,2)){
  const expected=session.eliminated.map(row=>String(row.driver.id));
  const actual=knockout.results.filter(row=>row.round===session.session).map(row=>String(row.driver.id));
  assert.deepEqual(actual,expected);
 }
});

test('fields of 15 or fewer drivers use one qualifying round',()=>{
 const entries=Array.from({length:15},(_,index)=>entry(index+1));
 const simulation=simulateQualifyingWeekend(entries,{race:circuit,seed:'small-field'});
 assert.equal(simulation.sessions.length,1);
 assert.equal(simulation.sessions[0].session,'Q');
 assert.equal(simulation.sessions[0].fieldSize,15);
 assert.equal(simulation.results.length,15);
 assert.ok(simulation.results.every(row=>row.round==='Q'));
});

test('lap advancement consumes fuel, ages tyres, and records sector timing',()=>{
 const state=createRaceState({entries:[entry(1),entry(2)],race:circuit,laps:8});
 const startFuel=state.cars[0].fuelRemaining;
 const next=advanceRaceLap(state);
 assert.equal(next.lap,1);
 assert.ok(next.cars.every(car=>car.fuelRemaining<startFuel));
 assert.ok(next.cars.every(car=>car.tyre.age===1));
 assert.ok(next.cars.every(car=>Math.abs(car.lastSectors.reduce((a,b)=>a+b,0)-car.lastLap)<1e-8));
 assert.ok(next.cars.every(car=>car.tyre.wear>0&&car.tyre.grip<TYRES[car.tyre.compound].grip));
});

test('fuel starvation retires a car before it completes a lap without enough fuel',()=>{
 const state=createRaceState({entries:[entry(1),entry(2)],race:{...circuit,laps:4},laps:4});
 const lowFuel=state.cars.find(car=>car.driverId===1);
 lowFuel.fuelRemaining=0.1;
 const next=advanceRaceLap(state);
 const retired=next.cars.find(car=>car.driverId===1);
 assert.equal(retired.retired,true);
 assert.equal(retired.retirementReason,'fuel starvation');
 assert.equal(retired.lapsCompleted,0);
 assert.equal(retired.fuelRemaining,0.1);
 assert.ok(next.events.some(event=>event.type==='retirement'&&event.reason==='fuel starvation'));
 assert.equal(next.cars.find(car=>car.driverId===2).lapsCompleted,1);
});

test('planned pit stops add time, change tyres, and are kept in history',()=>{
 const strategies={'team-1':{stops:1,tyre:'soft'},'team-2':{stops:0,tyre:'hard'}};
 let state=createRaceState({entries:[entry(1),entry(2)],race:circuit,laps:4,strategies});
 while(state.lap<3)state=advanceRaceLap(state);
 const pitted=state.cars.find(car=>car.teamId==='team-1');
 const notPitted=state.cars.find(car=>car.teamId==='team-2');
 assert.equal(pitted.pitStops,1);
 assert.equal(pitted.pitHistory[0].from,'soft');
 assert.notEqual(pitted.pitHistory[0].to,'soft');
 assert.ok(pitted.totalTime>notPitted.totalTime||pitted.pitHistory[0].timeLoss>20);
 assert.equal(notPitted.pitStops,0);
 assert.deepEqual(pitted.pitHistory[0].stages.map(stage=>stage.phase),['pit_entry','pit_lane','stationary_service','pit_exit']);
 assert.equal(pitted.pitHistory[0].timeLoss,pitted.pitHistory[0].stages.reduce((sum,stage)=>sum+stage.seconds,0));
});

test('advancing a pre-pit state does not mutate the previous race state',()=>{
 let state=createRaceState({entries:[entry(1),entry(2)],race:{...circuit,laps:7},laps:7,strategies:{'team-1':{stops:0},'team-2':{stops:0}}});
 state=setPitInstruction(state,1,'pit_this_lap',{compound:'hard'});
 const before=structuredClone(state);
 const first=advanceRaceLap(state);
 const repeated=advanceRaceLap(state);
 assert.deepEqual(state,before);
 assert.equal(first.lap,repeated.lap);
 assert.ok(first.cars.every(car=>Number.isFinite(car.totalTime)));
 assert.ok(repeated.cars.every(car=>Number.isFinite(car.totalTime)));
 assert.equal(first.cars.find(car=>car.driverId===1).pitStops,1);
 assert.equal(first.cars.find(car=>car.driverId===1).pitHistory.length,1);
});

test('a significantly faster car generally sets a faster race time',()=>{
 const fast=entry(1,{driver:{speed:92,race:92,consistency:95},car:{speed:94,race:94,performance:94,qualifying:90}});
 const slow=entry(2,{driver:{speed:25,race:25,consistency:95},car:{speed:25,race:25,performance:25,qualifying:25}});
 fast.grid=1;slow.grid=2;
 const result=simulateRace({entries:[fast,slow],race:circuit,laps:15,strategies:{'team-1':{stops:0},'team-2':{stops:0}}});
 assert.ok(result.state.cars.find(car=>car.driverId===1).totalTime<result.state.cars.find(car=>car.driverId===2).totalTime);
});

test('team performance affects race pace alongside driver and car ratings',()=>{
 const originalRandom=Math.random;
 Math.random=()=>0.5;
 try{
  const raceLap=performance=>{
   const state=createRaceState({
    entries:[entry(1,{team:{performance}}),entry(2,{team:{performance:50}})],
    race:{...circuit,laps:1},laps:1
   });
   return advanceRaceLap(state).cars.find(car=>car.driverId===1).lastLap;
  };
  assert.ok(raceLap(100)<raceLap(0));
 }finally{
  Math.random=originalRandom;
 }
});

test('every car completes a full race with finite timing state',()=>{
 const entries=Array.from({length:20},(_,index)=>entry(index+1));
 const {state,classification}=simulateRace({entries,race:{...circuit,laps:12}});
 assert.equal(state.done,true);
 assert.equal(classification.length,20);
 assert.ok(classification.every(car=>Number.isFinite(car.totalTime)&&car.totalTime>=0));
 assert.ok(classification.every(car=>car.lapsCompleted<=state.totalLaps));
});

test('separate race runs vary lap times while keeping them valid',()=>{
 const entries=[entry(1),entry(2)];
 const a=simulateRace({entries,race:circuit,laps:6}).classification;
 const b=simulateRace({entries,race:circuit,laps:6}).classification;
 assert.notDeepEqual(a.map(car=>car.totalTime),b.map(car=>car.totalTime));
 assert.ok([...a,...b].every(car=>Number.isFinite(car.bestLap)));
});

test('race grid order does not depend on input entry order',()=>{
 const entries=[entry(1),entry(2),entry(3)];
 const grid=entries.map((item,index)=>({...item,grid:index+1}));
 const a=createRaceState({entries:grid,race:circuit}).cars.map(car=>[car.driverId,car.gridPosition]);
 const b=createRaceState({entries:[...grid].reverse(),race:circuit}).cars.map(car=>[car.driverId,car.gridPosition]);
 assert.deepEqual(a,b);
});

test('classification reports actual lap progress, retirement status, and points',()=>{
 let state=createRaceState({entries:[entry(1),entry(2)],race:{...circuit,laps:2}});
 while(!state.done)state=advanceRaceLap(state);
 const rows=getClassification(state);
 assert.ok(rows.every(row=>row.lapsCompleted===2||row.retired));
 assert.ok(rows.every(row=>row.retired?row.pts===0:Number.isInteger(row.pts)));
});

test('race classification and awards rank a finisher ahead of a same-lap retirement',()=>{
 const state=createRaceState({entries:[entry(1),entry(2)],race:{...circuit,laps:8},laps:8});
 const retired=state.cars.find(car=>car.driverId===1);
 const finisher=state.cars.find(car=>car.driverId===2);
 Object.assign(retired,{lapsCompleted:8,totalTime:700,retired:true,retirementLap:8,status:'Retired'});
 Object.assign(finisher,{lapsCompleted:8,totalTime:710,completed:true,status:'Finished'});
 state.done=true;
 const rows=getClassification(state);
 assert.deepEqual(rows.map(row=>[row.driver.id,row.position,row.retired,row.pts]),[[2,1,false,25],[1,2,true,0]]);
 const awards=getWeekendAwards(['practice1','qualifying','race'],{},rows);
 assert.equal(awards.raceWinnerId,2);
 assert.equal(awards.grandSlamDriverId,null);
});

test('mandatory dry compounds honor season defaults and explicit race rules',()=>{
 const entries=[entry(1),entry(2)];
 const modern=createRaceState({
  entries,race:{...circuit,year:2022},laps:8,
  strategies:{'team-1':{stops:0,tyre:'soft'}}
 });
 const modernCar=modern.cars.find(car=>car.driverId===1);
 assert.equal(requiresMandatoryDryTyreCompounds({year:2022},'race','dry'),true);
 assert.equal(modernCar.strategy.stops,1);
 assert.equal(new Set(modernCar.strategy.compounds).size,2);
 assert.equal(modernCar.dryTyreCompounds[0],modernCar.tyre.compound);

 const historical=createRaceState({
  entries,race:{...circuit,year:2006},laps:8,
  strategies:{'team-1':{stops:0,tyre:'soft'}}
 });
 assert.equal(historical.rules.mandatoryDryTyreCompounds,false);
 assert.equal(historical.cars.find(car=>car.driverId===1).strategy.stops,0);

 const override=createRaceState({
  entries,race:{...circuit,year:2022,mandatory_dry_tyre_compounds:false},laps:8,
  strategies:{'team-1':{stops:0,tyre:'soft'}}
 });
 assert.equal(override.rules.mandatoryDryTyreCompounds,false);
 assert.equal(override.cars.find(car=>car.driverId===1).strategy.stops,0);
 assert.equal(requiresMandatoryDryTyreCompounds({year:2006},'race','dry',{mandatoryDryTyreCompounds:true}),true);
 assert.equal(requiresMandatoryDryTyreCompounds({year:2022},'race','wet'),false);
 assert.equal(requiresMandatoryDryTyreCompounds({year:2022},'sprint','dry'),false);
});

test('manual pit commands reject a repeated dry compound when the rule applies',()=>{
 const state=createRaceState({
  entries:[entry(1),entry(2)],race:{...circuit,year:2022},laps:8,
  strategies:{'team-1':{stops:0,tyre:'soft'},'team-2':{stops:0,tyre:'medium'}}
 });
 assert.throws(()=>setPitInstruction(state,1,'pit_this_lap',{compound:'soft'}),/different dry compound/);
 const legal=setPitInstruction(state,1,'pit_this_lap',{compound:'hard'});
 assert.equal(legal.cars.find(car=>car.driverId===1).pitInstruction.compound,'hard');
 assert.throws(()=>setPitInstruction(state,1,'pit_this_lap',{compound:'unknown'}),/valid tyre compound/);
});

test('variable practice and qualifying weather is shared across the field and changes by round',()=>{
 const entries=[entry(1),entry(2),entry(3)];
 const practiceRun=practice(entries,{race:circuit,weather:'variable'});
 assert.ok(new Set(practiceRun[0].lapHistory.map(lap=>lap.weather.wetness)).size>1);
 for(let lap=0;lap<5;lap++){
  assert.equal(new Set(practiceRun.map(row=>row.lapHistory[lap].weather.wetness)).size,1);
 }
 const qualifyingEntries=Array.from({length:20},(_,index)=>entry(index+1));
 const qualifyingRun=qualify(qualifyingEntries,{race:circuit,weather:'variable'});
 for(const round of ['Q1','Q2','Q3']){
  assert.equal(new Set(qualifyingRun.filter(row=>row.round===round).map(row=>row.weather.wetness)).size,1);
 }
 assert.ok(new Set(qualifyingRun.map(row=>row.weather.wetness)).size>1);
 assert.ok(qualifyingRun.every(row=>TYRES[row.tyreCompound]));
});

test('qualifying mistake probability uses numeric wetness in wet conditions',()=>{
 const entries=Array.from({length:1000},(_,index)=>entry(index+1,{driver:{error_resistance:0}}));
 const wet=qualify(entries,{race:circuit,weather:'wet',knockout:false});
 const dry=qualify(entries,{race:circuit,weather:'dry',knockout:false});
 assert.ok(wet.filter(row=>row.driverMistake).length>dry.filter(row=>row.driverMistake).length);
});

test('pit commands are per-driver and manual stops execute at their requested lap',()=>{
 let state=createRaceState({entries:[entry(1),entry(2)],race:{...circuit,laps:7},laps:7,strategies:{'team-1':{stops:0},'team-2':{stops:0}}});
 state=setPitInstruction(state,1,'planned_stop',{targetLap:2,compound:'hard'});
 assert.equal(state.cars.find(car=>car.driverId===1).pitStatus,'PIT LAP 2 · HARD');
 assert.equal(state.cars.find(car=>car.driverId===2).pitInstruction,null);
 state=advanceRaceLap(state);
 assert.equal(state.cars.find(car=>car.driverId===1).pitStops,0);
 state=advanceRaceLap(state);
 const pitted=state.cars.find(car=>car.driverId===1);
 assert.equal(pitted.pitStops,1);
 assert.equal(pitted.pitHistory[0].lap,2);
 assert.equal(pitted.tyre.compound,'hard');
 assert.equal(state.cars.find(car=>car.driverId===2).pitStops,0);
});

test('a queued manual stop suppresses automatic stops until its target lap',()=>{
 let state=createRaceState({entries:[entry(1),entry(2)],race:{...circuit,laps:8},laps:8,strategies:{'team-1':{stops:1,tyre:'medium'},'team-2':{stops:0}}});
 const car=state.cars.find(row=>row.driverId===1);
 car.plannedStopLap=2;
 state=setPitInstruction(state,1,'planned_stop',{targetLap:4,compound:'hard'});
 while(state.lap<3)state=advanceRaceLap(state);
 assert.equal(state.cars.find(row=>row.driverId===1).pitStops,0);
 state=advanceRaceLap(state);
 const pitted=state.cars.find(row=>row.driverId===1);
 assert.equal(pitted.pitHistory[0].lap,4);
 assert.equal(pitted.pitHistory[0].to,'hard');
 assert.equal(pitted.manualPitMode,false);
});

test('pit next lap is distinct from pit this lap and pending commands remain visible',()=>{
 let state=createRaceState({entries:[entry(1),entry(2)],race:{...circuit,laps:8},laps:8,strategies:{'team-1':{stops:0},'team-2':{stops:0}}});
 state=setPitInstruction(state,1,'pit_next_lap',{compound:'soft'});
 assert.equal(state.cars.find(row=>row.driverId===1).pitInstruction.targetLap,2);
 assert.match(state.cars.find(row=>row.driverId===1).pitStatus,/PIT LAP 2/);
 state=advanceRaceLap(state);
 assert.equal(state.cars.find(row=>row.driverId===1).pitStops,0);
 state=advanceRaceLap(state);
 assert.equal(state.cars.find(row=>row.driverId===1).pitHistory[0].lap,2);
});

test('stay-out defers the planned stop by one lap and automatic strategy resumes',()=>{
 let state=createRaceState({entries:[entry(1),entry(2)],race:{...circuit,laps:8},laps:8,strategies:{'team-1':{stops:1,tyre:'medium'},'team-2':{stops:0}}});
 while(state.lap<2)state=advanceRaceLap(state);
 state=setPitInstruction(state,1,'planned_stop',{targetLap:6,compound:'hard'});
 state=setPitInstruction(state,1,'stay_out');
 assert.equal(state.cars.find(car=>car.driverId===1).manualPitMode,false);
 assert.equal(state.cars.find(car=>car.driverId===1).pitInstruction.mode,'stay_out');
 assert.equal(state.cars.find(car=>car.driverId===1).pitStatus,'STAY OUT · AUTO RESUMES');
 state=advanceRaceLap(state);
 assert.equal(state.cars.find(car=>car.driverId===1).pitStops,0);
 state=advanceRaceLap(state);
 assert.equal(state.cars.find(car=>car.driverId===1).pitStops,1);
 assert.equal(state.cars.find(car=>car.driverId===1).automaticStrategy,true);
});

test('tyre changes reset tyre-only state while fuel and damage persist',()=>{
 let state=createRaceState({entries:[entry(1),entry(2)],race:{...circuit,laps:7},laps:7,strategies:{'team-1':{stops:0},'team-2':{stops:0}}});
 const car=state.cars.find(row=>row.driverId===1);
 car.damage=0.2;
 state=setPitInstruction(state,1,'planned_stop',{targetLap:2,compound:'soft'});
 state=advanceRaceLap(state);
 const fuelBeforeStop=state.cars.find(row=>row.driverId===1).fuelRemaining;
 state=advanceRaceLap(state);
 const afterStop=state.cars.find(row=>row.driverId===1);
 assert.equal(afterStop.tyre.age,0);
 assert.equal(afterStop.tyre.wear,0);
 assert.equal(afterStop.tyre.compound,'soft');
 assert.ok(afterStop.fuelRemaining<fuelBeforeStop);
 assert.ok(afterStop.damage>=0.2);
 assert.equal(afterStop.pitHistory[0].damageAtStop,afterStop.damage);
});

test('tyre telemetry includes wear, grip, condition and competitive life',()=>{
 let state=createRaceState({entries:[entry(1),entry(2)],race:{...circuit,laps:6},laps:6,strategies:{'team-1':{stops:0},'team-2':{stops:0}},tyreConfig:{wearMultiplier:2}});
 state=advanceRaceLap(state);
 const tyre=state.cars[0].tyre;
 assert.ok(tyre.wear>0&&tyre.wear<=100);
 assert.ok(tyre.grip>0&&tyre.grip<TYRES[tyre.compound].grip);
 assert.ok(tyre.condition>=0&&tyre.condition<1);
 assert.ok(tyre.remainingCompetitiveLaps>0);
 assert.ok(['fresh','used','worn','critical','danger'].includes(tyre.state));
});

test('punctures force a stop and record the worn tyre state',()=>{
 let state=createRaceState({entries:[entry(1),entry(2)],race:{...circuit,laps:7},laps:7,strategies:{'team-1':{stops:0},'team-2':{stops:0}},tyreConfig:{punctureBasePerLap:1}});
 state=advanceRaceLap(state);
 const car=state.cars.find(row=>row.driverId===1);
 assert.ok(car.events.some(event=>event.type==='puncture'));
 assert.equal(car.pitStops,1);
 assert.equal(car.tyre.age,0);
});

test('double-stacked teammates incur a second-car delay and preserve tyre service phases',()=>{
 const first=entry(1),second=entry(2);
 first.team={id:'shared-team',name:'Shared Team'};second.team={id:'shared-team',name:'Shared Team'};
 let state=createRaceState({entries:[first,second],race:{...circuit,laps:7},laps:7,strategies:{'shared-team':{stops:0}}});
 state=setPitInstruction(state,1,'pit_this_lap',{compound:'medium'});
 state=setPitInstruction(state,2,'pit_this_lap',{compound:'medium'});
 state=advanceRaceLap(state);
 const stops=state.cars.map(car=>car.pitHistory[0]);
 assert.ok(stops.every(Boolean));
 assert.deepEqual(stops.map(stop=>stop.teamStackDelay).sort(),[0,2.5]);
 assert.ok(stops.every(stop=>stop.stages.some(stage=>stage.phase==='stationary_service')));
});

test('all five compounds differ and tyre wear measurably slows repeated laps',()=>{
 assert.equal(new Set(Object.values(TYRES).map(tyre=>`${tyre.pace}:${tyre.degradation}:${tyre.warmup}:${tyre.grip}`)).size,5);
 const entries=[entry(1),entry(2)];
 let state=createRaceState({entries,race:{...circuit,laps:20},laps:20,strategies:{'team-1':{stops:0,tyre:'soft'},'team-2':{stops:0,tyre:'hard'}}});
 const first=advanceRaceLap(state);
 for(let lap=0;lap<8;lap++)state=advanceRaceLap(state);
 const soft=state.cars.find(car=>car.driverId===1),hard=state.cars.find(car=>car.driverId===2);
 assert.ok(soft.tyre.wear>first.cars.find(car=>car.driverId===1).tyre.wear);
 assert.ok(soft.tyre.grip<first.cars.find(car=>car.driverId===1).tyre.grip);
 assert.ok(soft.tyre.degradationRate>first.cars.find(car=>car.driverId===1).tyre.degradationRate);
 assert.ok(soft.lastLap>first.cars.find(car=>car.driverId===1).lastLap,'soft tyre lap time should worsen as the same set wears');
 assert.notEqual(soft.tyre.compound,hard.tyre.compound);
});

test('driver pit controls reject retired cars and classification preserves retirement data',()=>{
 const state=createRaceState({entries:[entry(1),entry(2)],race:circuit});
 const retired={...state,cars:state.cars.map(car=>car.driverId===1?{...car,retired:true,retirementLap:3,retirementReason:'engine failure'}:car)};
 assert.throws(()=>setPitInstruction(retired,1,'pit_this_lap'),/retired or finished/);
 const classified=getClassification(retired).find(car=>car.driver.id===1);
 assert.equal(classified.retirementLap,3);
 assert.equal(classified.retirementReason,'engine failure');
 const afterRetirement=advanceRaceLap(retired);
 assert.equal(afterRetirement.cars.find(car=>car.driverId===1).lapsCompleted,retired.cars.find(car=>car.driverId===1).lapsCompleted);
 assert.ok(afterRetirement.events.every(event=>event.driverId!==1));
});

test('low reliability can cause a mechanical retirement with lap and reason',()=>{
 const entries=[entry(1,{car:{reliability:0}}),entry(2,{car:{reliability:100}})];
 let retiredCar=null,retirementState=null;
 for(let attempt=0;attempt<30&&!retiredCar;attempt++){
  let state=createRaceState({entries,race:{...circuit,laps:100},laps:100});
  const unreliable=state.cars.find(car=>car.driverId===1);
  unreliable.vehicleStress=1;
  while(!state.done&&!retiredCar){
   state=advanceRaceLap(state);
   retiredCar=getClassification(state).find(car=>car.driver.id===1&&car.retired);
   if(retiredCar)retirementState=state;
  }
 }
 assert.ok(retiredCar,'expected a low-reliability run to retire mechanically');
 assert.ok(retiredCar.retirementLap>0);
 assert.ok(['engine failure','gearbox failure','electrical failure','hydraulic failure','brake failure','cooling failure','terminal damage'].includes(retiredCar.retirementReason));
 assert.ok(retiredCar.events.some(event=>event.type==='retirement'));
 const afterRetirement=advanceRaceLap(retirementState);
 assert.equal(afterRetirement.cars.find(car=>car.driverId===1).lapsCompleted,retiredCar.lapsCompleted);
 assert.equal(afterRetirement.cars.find(car=>car.driverId===1).retiredProgress,retirementState.cars.find(car=>car.driverId===1).retiredProgress);
});

test('track progress stays normalized and custom circuit geometry is retained',()=>{
 const customCircuit={...circuit,circuit_path:'M 10 10 L 90 90'};
 let state=createRaceState({entries:[entry(1),entry(2,{driver:{speed:10,race:10}})],race:customCircuit,laps:8});
 state=advanceRaceLap(state);
 assert.equal(state.circuit.trackPath,customCircuit.circuit_path);
 assert.ok(state.cars.every(car=>car.trackProgress>=0&&car.trackProgress<1));
 assert.notEqual(state.cars[0].trackProgress,state.cars[1].trackProgress);
});

test('overtaking can change the running order and records a real pass event',()=>{
 const entries=[entry(1,{driver:{speed:10,race:10,overtaking:10,consistency:90}}),entry(2,{driver:{speed:100,race:100,overtaking:100,consistency:90},car:{speed:100,race:100,performance:100}})];
 let passed=false;
 for(let attempt=0;attempt<25&&!passed;attempt++){
  let state=createRaceState({entries,race:{...circuit,laps:5,overtaking_difficulty:0},laps:5,strategies:{'team-1':{stops:0},'team-2':{stops:0}}});
  const leader=state.cars.find(car=>car.driverId===1),follower=state.cars.find(car=>car.driverId===2);
  leader.lapsCompleted=1;follower.lapsCompleted=1;leader.position=1;follower.position=2;
  leader.totalTime=100;follower.totalTime=100.2;leader.lastLap=100;follower.lastLap=85;
  state=advanceRaceLap(state);
  passed=state.events.some(event=>event.type==='overtake'&&event.driverId===2);
  if(passed){
   assert.ok(state.cars.find(car=>car.driverId===2).position<state.cars.find(car=>car.driverId===1).position);
   assert.ok(state.events.find(event=>event.type==='overtake').timeGain>0);
  }
 }
 assert.ok(passed,'a faster following car should eventually complete a pass');
});

test('pause blocks lap advancement and resume advances once',()=>{
 const options={entries:[entry(1),entry(2)],race:{...circuit,laps:5},laps:5};
 const initial=createRaceState(options);
 assert.equal(advanceRaceIfRunning(initial,false),initial);
 const resumed=advanceRaceIfRunning(initial,true);
 assert.equal(resumed.lap,1);
 assert.equal(Object.hasOwn(initial,'randomStreams'),false);
 assert.equal(advanceRaceIfRunning(resumed,false),resumed);
});

test('driver boost improves exactly one lap and reports its cooldown',()=>{
 const options={entries:[entry(1),entry(2,{driver:{speed:10,race:10},car:{speed:10,race:10,performance:10}})],race:{...circuit,laps:8},laps:8,strategies:{'team-1':{stops:0},'team-2':{stops:0}}};
 const originalRandom=Math.random;
 let regular,armed,boosted;
 try{
  Math.random=()=>0.5;
  regular=advanceRaceLap(createRaceState(options));
  armed=activateDriverBoost(createRaceState(options),1);
  assert.equal(getClassification(armed).find(row=>row.driver.id===1).boostLap,1);
  boosted=advanceRaceLap(armed);
 }finally{Math.random=originalRandom}
 const boostedCar=boosted.cars.find(car=>car.driverId===1);
 const regularCar=regular.cars.find(car=>car.driverId===1);
 assert.ok(Math.abs((regularCar.lastLap-boostedCar.lastLap)-1)<1e-8);
 assert.equal(boostedCar.lapHistory[0].boosted,true);
 const classification=getClassification(boosted).find(row=>row.driver.id===1);
 assert.equal(classification.boostLap,null);
 assert.equal(classification.boostCooldownLaps,1);
 assert.throws(()=>activateDriverBoost(boosted,1),/cooling down for 1 more lap/);
 let recovered=advanceRaceLap(boosted);
 assert.equal(getClassification(recovered).find(row=>row.driver.id===1).boostCooldownLaps,0);
 recovered=activateDriverBoost(recovered,1);
 assert.equal(getClassification(recovered).find(row=>row.driver.id===1).boostLap,3);
});

test('driver boost rejects unknown, retired, finished, and completed-race targets',()=>{
 const state=createRaceState({entries:[entry(1),entry(2)],race:circuit,laps:1});
 assert.throws(()=>activateDriverBoost(state,99),/not in this race/);
 const retired={...state,cars:state.cars.map(car=>car.driverId===1?{...car,retired:true}:car)};
 assert.throws(()=>activateDriverBoost(retired,1),/retired or finished/);
 const completed={...state,cars:state.cars.map(car=>car.driverId===1?{...car,completed:true}:car)};
 assert.throws(()=>activateDriverBoost(completed,1),/retired or finished/);
 assert.throws(()=>activateDriverBoost({...state,done:true},1),/after the chequered flag/);
});

test('team performance boosts improve every team car once and respect the rating cap',()=>{
 const entries=[
  {...entry(1),c:{speed:70,performance:72,qualifying:74,race:76}},
  {...entry(2),team:{id:'team-1',name:'Team 1'},c:{speed:65,performance:67,qualifying:69,race:71}},
  {...entry(3),team:{id:'team-3',name:'Team 3'},c:{speed:60,performance:62,qualifying:64,race:66}}
 ];
 const boosted=applyTeamPerformanceBoosts(entries,{'team-1':10});
 assert.equal(boosted[0].c.speed,80);
 assert.equal(boosted[1].c.speed,75);
 assert.equal(boosted[2].c.speed,60);
 assert.equal(boosted[0].c.teamPerformanceBoost,10);
 assert.equal(applyTeamPerformanceBoosts(boosted,{'team-1':10})[0].c.speed,80);
 assert.equal(applyTeamPerformanceBoosts(boosted,{'team-1':15})[0].c.speed,85);
 assert.equal(applyTeamPerformanceBoosts([{...entry(4),c:{speed:97,performance:98}}],{'team-4':20})[0].c.speed,100);
 const raceOptions={race:{...circuit,laps:4}};
 const regularRace=simulateRace({...raceOptions,entries}).classification;
 const boostedRace=simulateRace({...raceOptions,entries:boosted}).classification;
 assert.ok(boostedRace.find(row=>row.driver.id===1).totalTime<regularRace.find(row=>row.driver.id===1).totalTime);
});

test('live team adjustments affect both teammates and can boost or reduce race pace',()=>{
 const entries=[entry(1),{...entry(2),team:{id:'team-1',name:'Team 1'}},entry(3)];
 const initial=createRaceState({entries,race:{...circuit,laps:5},laps:5,strategies:{'team-1':{stops:0},'team-3':{stops:0}}});
 const adjusted=setTeamRaceAdjustments(initial,'team-1',{performance:8,pace:6,overtake:12,defense:-5});
 const firstCar=adjusted.cars.find(car=>car.driverId===1),secondCar=adjusted.cars.find(car=>car.driverId===2),otherCar=adjusted.cars.find(car=>car.driverId===3);
 assert.deepEqual(firstCar.teamRaceAdjustments,{performance:8,pace:6,overtake:12,defense:-5});
 assert.equal(firstCar.ratings.overtaking,firstCar.baseRatings.overtaking+12);
 assert.equal(secondCar.ratings.defence,secondCar.baseRatings.defence-5);
 assert.deepEqual(otherCar.teamRaceAdjustments,{performance:0,pace:0,overtake:0,defense:0});
 const normalLap=advanceRaceLap(initial).cars.find(car=>car.driverId===1).lastLap;
 const boostedLap=advanceRaceLap(adjusted).cars.find(car=>car.driverId===1).lastLap;
 assert.ok(boostedLap<normalLap);
 const repeated=setTeamRaceAdjustments(adjusted,'team-1',{performance:-8,pace:-6,overtake:-12,defense:5});
 assert.equal(repeated.cars.find(car=>car.driverId===1).ratings.carRace,Math.max(0,firstCar.baseRatings.carRace-14));
 assert.equal(repeated.cars.find(car=>car.driverId===1).ratings.overtaking,Math.max(0,firstCar.baseRatings.overtaking-12));
 assert.equal(getClassification(repeated).find(car=>car.driver.id===1).teamRaceAdjustments.pace,-6);
 assert.throws(()=>setTeamRaceAdjustments(initial,'missing',{}),/not in this race/);
 assert.throws(()=>setTeamRaceAdjustments({...initial,done:true},'team-1',{}),/after the chequered flag/);
});

test('live driver pace and performance boosts affect only the selected driver and compose with team adjustments',()=>{
 const entries=[entry(1),{...entry(2),team:{id:'team-1',name:'Team 1'}},entry(3)];
 const initial=createRaceState({entries,race:{...circuit,laps:5},laps:5});
 const firstCar=initial.cars.find(car=>car.driverId===1);
 const adjusted=setDriverRaceAdjustments(initial,1,{pace:1,performance:1});
 const boostedCar=adjusted.cars.find(car=>car.driverId===1);
 const teammate=adjusted.cars.find(car=>car.driverId===2);
 const otherCar=adjusted.cars.find(car=>car.driverId===3);
 assert.equal(boostedCar.ratings.driverPace,firstCar.baseRatings.driverPace+1);
 assert.equal(boostedCar.ratings.carPerformance,firstCar.baseRatings.carPerformance+1);
 assert.equal(boostedCar.ratings.carRace,firstCar.baseRatings.carRace+1);
 assert.deepEqual(teammate.ratings,teammate.baseRatings);
 assert.deepEqual(otherCar.ratings,otherCar.baseRatings);
 const teamAdjusted=setTeamRaceAdjustments(adjusted,'team-1',{performance:2,pace:3});
 const combined=teamAdjusted.cars.find(car=>car.driverId===1);
 assert.equal(combined.ratings.driverPace,boostedCar.ratings.driverPace);
 assert.equal(combined.ratings.carPerformance,firstCar.baseRatings.carPerformance+3);
 assert.equal(combined.ratings.carRace,firstCar.baseRatings.carRace+6);
 const capped=setDriverRaceAdjustments(initial,1,{pace:99,performance:99});
 assert.equal(capped.cars.find(car=>car.driverId===1).driverRaceAdjustments.pace,20);
 assert.equal(capped.cars.find(car=>car.driverId===1).driverRaceAdjustments.performance,20);
 assert.throws(()=>setDriverRaceAdjustments(initial,99,{pace:1}),/not in this race/);
 assert.throws(()=>setDriverRaceAdjustments({...initial,done:true},1,{pace:1}),/after the chequered flag/);
});
