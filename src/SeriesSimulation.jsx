import {useMemo,useState} from 'react';
import {useLocation} from 'react-router-dom';
import {SERIES_CONFIG} from './motorsport.js';
import {sb} from './supabase.js';
import {simulateFormulaQualifying,simulateFormulaRace} from './simulation/formulaWeekend.js';
import {
  advanceEndurance,
  commandEndurancePit,
  createLeMansState,
  executeEndurancePit,
  getEnduranceClassifications,
  setEnduranceRaceControl
} from './simulation/enduranceEngine.js';

function demoFormulaEntries(series) {
  return [1,2,3,4,5,6].map((id,index) => ({
    driver:{id,name:`${series} Driver ${id}`,pace:78-index*2,qualifying:76-index*2,racecraft:73-index,consistency:70-index,overtaking:72-index},
    car:{id:`car-${id}`,model:`${series} ${2026-index}`,reliability:92-index,speed:76-index}
  }));
}

export default function SeriesSimulation() {
  const location = useLocation();
  const code = String(location.pathname.split('/').filter(Boolean)[0] || 'F2').toUpperCase();
  const config = SERIES_CONFIG[code] || SERIES_CONFIG.F2;
  const [seed,setSeed] = useState(`${code}-weekend`);
  const [laps,setLaps] = useState(code === 'F2' ? 24 : 20);
  const [stage,setStage] = useState('qualifying');
  const [qualifying,setQualifying] = useState(null);
  const [sprint,setSprint] = useState(null);
  const [feature,setFeature] = useState(null);
  const [saveState,setSaveState] = useState('');

  const entries = useMemo(() => demoFormulaEntries(code),[code]);
  const runQualifying = () => setQualifying(simulateFormulaQualifying(entries,{series:code,seed,laps:3}));
  const runSprint = () => setSprint(simulateFormulaRace(qualifying || simulateFormulaQualifying(entries,{series:code,seed}),{
    series:code,sprint:true,seed:`${seed}-sprint`,laps:Math.max(10,Math.floor(laps/2))
  }));
  const runFeature = () => setFeature(simulateFormulaRace(qualifying || simulateFormulaQualifying(entries,{series:code,seed}),{
    series:code,sprint:false,seed:`${seed}-feature`,laps
  }));
  const resultRows = stage === 'sprint' ? sprint : stage === 'feature' ? feature : qualifying;
  const saveFormulaResults = async () => {
    if (!resultRows?.length) return setSaveState('Run a session before saving results.');
    try {
      const {data:seriesRow,error:seriesError} = await sb.from('series').select('id').eq('code',code).maybeSingle();
      if (seriesError) throw seriesError;
      if (!seriesRow) throw new Error(`Create the ${code} series in Admin first.`);
      const sessionType = stage === 'feature' ? 'race' : stage;
      const records = resultRows.map(row => ({
        series_id:seriesRow.id,
        session_type:sessionType,
        position:row.position,
        points:row.points || 0,
        laps_completed:row.lapsCompleted || laps,
        fastest_lap:Number.isFinite(row.bestLap) ? row.bestLap : null,
        status:row.status || 'Finished',
        retirement:Boolean(row.retired),
        result_snapshot:{driver:row.driver,car:row.car,seed,stage:sessionType}
      }));
      const {error} = await sb.from('motorsport_race_results').insert(records);
      if (error) throw error;
      setSaveState(`${code} ${sessionType} results saved.`);
    } catch (error) {
      setSaveState(error instanceof Error ? error.message : String(error));
    }
  };

  if (code === 'WEC') return <WecSimulation />;
  return <section style={{'--series-accent':config.accent}}>
    <p className="eyebrow">{code} simulation</p>
    <h1>{config.name} Weekend</h1>
    <p className="muted">The first working F2/F3 engine is seeded, deterministic, and category-isolated. It does not import or alter F1 historical records.</p>
    <div className="series-simulation-controls">
      <label>Seed<input value={seed} onChange={event=>setSeed(event.target.value)}/></label>
      <label>Feature laps<input type="number" min="10" max="100" value={laps} onChange={event=>setLaps(Math.max(10,Number(event.target.value)||10))}/></label>
      <button type="button" className="btn" onClick={runQualifying}>Run qualifying</button>
      <button type="button" onClick={runSprint}>Run sprint</button>
      <button type="button" onClick={runFeature}>Run feature</button>
      <button type="button" onClick={saveFormulaResults}>Save results</button>
    </div>
    {saveState&&<p role="status" className="query-status">{saveState}</p>}
    <div className="motorsport-class-tabs">
      {['qualifying','sprint','feature'].map(item=><button type="button" key={item} className={stage===item?'active':''} onClick={()=>setStage(item)}>{item}</button>)}
    </div>
    {!resultRows ? <p className="query-status">Choose a session to generate a deterministic classification.</p> :
      <div className="scroll">
        <table>
          <thead><tr><th>Pos</th><th>Driver</th><th>Car</th><th>Best lap</th><th>Points</th></tr></thead>
          <tbody>{resultRows.map(row=><tr key={row.driver.id}>
            <td>{row.position}</td><td>{row.driver.name}</td><td>{row.car.model}</td>
            <td>{Number.isFinite(row.bestLap)?row.bestLap.toFixed(3):'—'}</td><td>{row.points||0}</td>
          </tr>)}</tbody>
        </table>
      </div>}
  </section>;
}

function WecSimulation() {
  const [duration,setDuration] = useState(1440);
  const [speed,setSpeed] = useState(100);
  const [phase,setPhase] = useState('green');
  const [saveState,setSaveState] = useState('');
  const snapshotKey='pitwall-wec-endurance-snapshot';
  const [state,setState] = useState(() => createLeMansState({
    durationMinutes:1440,
    seed:'pitwall-le-mans',
    entries:[
      {id:1,classId:'HYPERCAR',reliability:94,fuelCapacity:100,fuelConsumption:1.8,baseLapMinutes:3.7,drivers:[{id:11,name:'Hypercar Driver A'},{id:12,name:'Hypercar Driver B'}]},
      {id:2,classId:'HYPERCAR',reliability:91,fuelCapacity:100,fuelConsumption:1.9,baseLapMinutes:3.8,drivers:[{id:13,name:'Hypercar Driver C'}]},
      {id:3,classId:'LMGT3',reliability:95,fuelCapacity:80,fuelConsumption:1.5,baseLapMinutes:4.2,drivers:[{id:21,name:'LMGT3 Driver A'},{id:22,name:'LMGT3 Driver B'}]},
      {id:4,classId:'LMGT3',reliability:92,fuelCapacity:80,fuelConsumption:1.6,baseLapMinutes:4.3,drivers:[{id:23,name:'LMGT3 Driver C'}]}
    ]
  }));

  const runTenMinutes = () => setState(current=>advanceEndurance({...current,speedPreset:speed},10));
  const setControl = next => setState(current=>setEnduranceRaceControl({...current,speedPreset:speed},next));
  const pit = id => setState(current=>executeEndurancePit(commandEndurancePit(current,id,{changeDriver:true,changeTyres:true,addFuel:true,repair:true}),id));
  const saveSnapshot = async () => {
    const snapshot={durationMinutes:duration,state,phase,phaseIndex:speed};
    try {
      localStorage.setItem(snapshotKey,JSON.stringify(snapshot));
    } catch (error) {
      setSaveState(error instanceof Error ? error.message : String(error));
      return;
    }
    try {
      const {data:seriesRow,error:seriesError}=await sb.from('series').select('id').eq('code','WEC').maybeSingle();
      if (seriesError) throw seriesError;
      if (!seriesRow) throw new Error('Create the WEC series in Admin before cloud snapshot saving.');
      const {error}=await sb.from('motorsport_simulation_snapshots').insert({
        series_id:seriesRow.id,
        name:'24 Hours of Le Mans',
        seed:state.seed,
        state:snapshot
      });
      if (error) throw error;
      setSaveState('Le Mans snapshot saved locally and in Supabase.');
    } catch (error) {
      setSaveState(`Local snapshot saved. Cloud save failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  const restoreSnapshot=()=>{
    try {
      const saved=JSON.parse(localStorage.getItem(snapshotKey)||'null');
      if (!saved?.state) throw new Error('No saved Le Mans snapshot exists.');
      setDuration(saved.durationMinutes||1440);
      setSpeed(saved.phaseIndex||100);
      setPhase(saved.phase||'green');
      setState(saved.state);
      setSaveState('Le Mans snapshot restored.');
    } catch (error) {
      setSaveState(error instanceof Error ? error.message : String(error));
    }
  };
  const classifications = getEnduranceClassifications(state);
  const elapsedHours = state.elapsedMinutes/60;
  const remainingHours = (state.durationMinutes-state.elapsedMinutes)/60;

  return <section className="le-mans-console">
    <p className="eyebrow">Le Mans endurance console</p>
    <h1>24 Hours of Le Mans</h1>
    <div className="endurance-header">
      <div><span>Elapsed</span><strong>{elapsedHours.toFixed(2)} h</strong></div>
      <div><span>Remaining</span><strong>{remainingHours.toFixed(2)} h</strong></div>
      <div><span>Race control</span><strong>{phase.toUpperCase()}</strong></div>
      <label>Preset<select value={duration} onChange={event=>setDuration(Number(event.target.value))}><option value="10">10 minutes</option><option value="30">30 minutes</option><option value="60">1 hour</option><option value="360">6 hours</option><option value="720">12 hours</option><option value="1440">24 hours</option></select></label>
      <label>Speed<select value={speed} onChange={event=>setSpeed(Number(event.target.value))}><option>1</option><option>2</option><option>5</option><option>10</option><option>20</option><option>50</option><option>100</option></select></label>
    </div>
    <div className="series-simulation-controls">
      <button type="button" className="btn" onClick={runTenMinutes}>Advance 10 simulation minutes</button>
      <button type="button" onClick={saveSnapshot}>Save snapshot</button>
      <button type="button" onClick={restoreSnapshot}>Restore snapshot</button>
      {['green','yellow','safety_car','vsc','fcfcy','red'].map(control=><button type="button" key={control} onClick={()=>{setPhase(control);setControl(control)}}>{control.toUpperCase()}</button>)}
    </div>
    {saveState&&<p role="status" className="query-status">{saveState}</p>}
    <div className="endurance-leaderboard scroll">
      <h2>Overall</h2>
      <table><thead><tr><th>Pos</th><th>Class</th><th>Car</th><th>Driver</th><th>Laps</th><th>Fuel</th><th>Status</th></tr></thead><tbody>
        {classifications.overall.map((car,index)=><tr key={car.id}>
          <td>{index+1}</td><td>{car.classId}</td><td>{car.id}</td><td>{car.entry.drivers.find(driver=>driver.id===car.currentDriverId)?.name||'—'}</td><td>{car.lapsCompleted}</td><td>{car.fuelRemaining.toFixed(1)}%</td>
          <td><button type="button" onClick={()=>pit(car.id)} disabled={car.retired}>{car.pitStatus}</button></td>
        </tr>)}
      </tbody></table>
    </div>
  </section>;
}
