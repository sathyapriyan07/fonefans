import {useEffect,useState} from 'react';import {sb} from './supabase.js';import TrackPathEditor from './TrackPathEditor.jsx';import {stringifyCircuitTrackPath} from './trackPath.js';
const RAT=['race','overtaking','speed','experience','qualifying','defence','overall','consistency','tyre_management','wet_weather','starts','braking','error_resistance','adaptability','racecraft'],CAR=['speed','race','overtaking','defence','performance','qualifying','reliability','straight_line_speed','aerodynamic_efficiency','high_speed_cornering','medium_speed_cornering','low_speed_cornering','downforce','mechanical_grip','traction','braking','tyre_preservation','fuel_efficiency','wet_performance','drs_effectiveness'];
const n=k=>({k,t:'number'}),t=k=>({k,t:'text'}),img=k=>({k,t:'image'}),select=(k,options)=>({k,t:'select',options}),ref=(k,table,label='name')=>({k,t:'ref',table,label}),optionalBool=k=>({k,t:'optionalBool'});
const T={
 series:[t('name'),t('code'),{k:'description',t:'area'},t('logo_url'),t('banner_url'),t('category_type'),{k:'active',t:'bool'}],
 championships:[ref('series_id','series'),t('name'),n('season_year'),t('championship_type'),{k:'regulations',t:'area'},t('status'),{k:'start_date',t:'date'},{k:'end_date',t:'date'}],
 motorsport_classes:[ref('series_id','series'),t('name'),t('code'),{k:'description',t:'area'},{k:'active',t:'bool'}],
 circuits:[t('name'),t('country'),t('location'),img('circuit_image_url'),n('length_km'),{k:'specifications',t:'area'},{k:'active',t:'bool'}],
 race_entries:[ref('race_id','races'),ref('team_id','teams'),ref('car_id','cars','model'),t('entry_number'),ref('class_id','motorsport_classes','name'),n('grid_position'),{k:'driver_configuration',t:'area'},{k:'active',t:'bool'}],
 motorsport_driver_lineups:[ref('championship_id','championships'),ref('team_id','teams'),ref('driver_id','drivers'),ref('car_id','cars','model'),n('season_year'),t('car_number'),t('role'),{k:'valid_from',t:'date'},{k:'valid_until',t:'date'}],
 endurance_entries:[ref('race_id','races'),ref('team_id','teams'),ref('car_id','cars','model'),t('car_number'),ref('class_id','motorsport_classes','name'),t('manufacturer'),t('entry_name'),{k:'active',t:'bool'}],
 endurance_entry_drivers:[ref('endurance_entry_id','endurance_entries','entry_name'),ref('driver_id','drivers'),select('driver_category',['bronze','silver','gold','platinum']),n('driver_order'),n('maximum_stint_duration_minutes')],
 championship_standings:[ref('championship_id','championships'),ref('driver_id','drivers'),ref('team_id','teams'),ref('class_id','motorsport_classes','name'),n('points'),n('wins'),n('podiums'),n('poles'),n('position')],
 motorsport_race_results:[ref('series_id','series'),ref('championship_id','championships'),ref('race_id','races'),t('session_type'),ref('class_id','motorsport_classes','name'),ref('driver_id','drivers'),ref('team_id','teams'),ref('car_id','cars','model'),n('position'),n('class_position'),n('points'),n('laps_completed'),n('total_time'),n('fastest_lap'),t('status'),{k:'retirement',t:'bool'}, {k:'result_snapshot',t:'area'}],
 motorsport_simulation_snapshots:[ref('series_id','series'),ref('championship_id','championships'),ref('race_id','races'),t('name'),t('seed'),{k:'state',t:'area'}],
 drivers:[t('name'),t('code'),n('number'),{k:'bio',t:'area'},t('nationality'),img('nationality_logo'),t('jolpica_id')],
 driver_images:[ref('driver_id','drivers'),n('year'),img('pole_url'),img('grid_url'),img('card_url')],
 driver_ratings:[ref('driver_id','drivers'),...RAT.map(n)],
 teams:[t('name'),img('logo_detailed'),img('logo_normal'),t('color'),n('performance'),n('pit_crew_execution'),n('strategy_quality'),n('reliability_management'),n('operational_consistency'),n('damage_repair_efficiency'),t('jolpica_id')],
 cars:[ref('team_id','teams'),n('year'),t('model'),img('image_url'),t('engine'),...CAR.map(n)],
 tyre_images:[select('compound',['soft','medium','hard','intermediate','wet']),img('image_url')],
 grids:[t('name'),n('year')],
 grid_entries:[ref('grid_id','grids'),ref('team_id','teams'),ref('car_id','cars','model'),ref('driver_id','drivers')],
 races:[n('year'),n('round'),t('name'),t('circuit'),t('country'),img('circuit_image_url'),{k:'date',t:'date'},{k:'is_sprint',t:'bool'},optionalBool('mandatory_dry_tyre_compounds'),n('laps'),n('circuit_length_km'),n('straight_line_importance'),n('high_speed_corner_share'),n('medium_speed_corner_share'),n('low_speed_corner_share'),n('braking_demand'),n('traction_demand'),n('downforce_requirement'),n('tyre_energy'),n('overtaking_difficulty'),n('pit_lane_loss_seconds'),n('baseline_lap_seconds'),n('drs_zones'),n('tyre_wear_multiplier'),n('puncture_risk_multiplier'),n('tyre_overheating_threshold'),{k:'circuit_path',t:'area'},t('weekend_format'),{k:'sprint_affects_grand_prix_grid',t:'bool'}]};
const IMAGE_TYPES=['image/png','image/jpeg','image/webp','image/gif','image/svg+xml','image/avif','image/x-icon'];
const MAX_IMAGE_SIZE=10*1024*1024;
const RACE_NUMBER_DEFAULTS={
 laps:'57',circuit_length_km:'5.2',straight_line_importance:'0.5',
 high_speed_corner_share:'0.33',medium_speed_corner_share:'0.34',low_speed_corner_share:'0.33',
 braking_demand:'0.5',traction_demand:'0.5',downforce_requirement:'0.5',tyre_energy:'0.5',
 overtaking_difficulty:'0.5',pit_lane_loss_seconds:'19.5',tyre_wear_multiplier:'1',
 puncture_risk_multiplier:'1',tyre_overheating_threshold:'105'
};
function raceNumberPlaceholder(key,form){
 if(key==='baseline_lap_seconds'){
  const length=Number(form.circuit_length_km)||5.2;
  return `${(90*length/5.2).toFixed(2)} s · calculated from circuit length`;
 }
 if(key==='drs_zones'){
  const year=Number(form.year);
  return Number.isFinite(year)&&year<2011?'0':'2';
 }
 return RACE_NUMBER_DEFAULTS[key]||'';
}
function Crud({table}){const F=T[table];const PAGE_SIZE=25;const [rows,setRows]=useState([]);const [opts,setOpts]=useState({});const [form,setForm]=useState({});const [saving,setSaving]=useState(false);const [page,setPage]=useState(0);const [count,setCount]=useState(0);const [loading,setLoading]=useState(true);const [loadError,setLoadError]=useState('');const [refresh,setRefresh]=useState(0);
 useEffect(()=>{setForm({});setPage(0)},[table]);
 useEffect(()=>{let active=true;
  const loadPage=async()=>{setLoading(true);setLoadError('');
   const {data,count:total,error}=await sb.from(table).select('*',{count:'exact'}).order('id',{ascending:false}).range(page*PAGE_SIZE,(page+1)*PAGE_SIZE-1);
   if(error){if(active)setLoadError(error.message);if(active)setLoading(false);return}
   const o={};for(const f of F.filter(f=>f.t==='ref')){const {data:options,error:optionsError}=await sb.from(f.table).select('*');if(optionsError){if(active)setLoadError(optionsError.message);if(active)setLoading(false);return}o[f.k]=options||[]}
   if(active){setRows(data||[]);setCount(total||0);setOpts(o);setLoading(false)}
  };
  loadPage();return()=>{active=false};
 },[table,page,refresh]);
 const set=(k,v)=>setForm({...form,[k]:v});
 const save=async()=>{setSaving(true);try{const p={...form};
  if(table==='races'&&typeof p.circuit_path==='string'&&p.circuit_path.trim()){
   let parsed;
   try{parsed=JSON.parse(p.circuit_path)}catch(error){
    if(!/^\s*M(?:\s|[-+.\d])/i.test(p.circuit_path))throw new Error(`circuit_path must be valid track-path JSON: ${error.message}`);
   }
   if(parsed!==undefined){
    if(!parsed||typeof parsed!=='object'||!Array.isArray(parsed.points)||typeof parsed.closed!=='boolean')
     throw new Error('circuit_path must be valid track-path JSON with points and closed fields.');
    p.circuit_path=stringifyCircuitTrackPath(parsed);
   }
  }
  for(const f of F.filter(f=>f.t==='image'))if(p[f.k] instanceof File){const file=p[f.k];
   if(!IMAGE_TYPES.includes(file.type))return alert('Choose a supported image file.');
   if(file.size>MAX_IMAGE_SIZE)return alert('Images must be 10 MB or smaller.');
   const name=file.name.replace(/[^a-zA-Z0-9._-]/g,'_');
   const path=`${table}/${f.k}/${crypto.randomUUID()}-${name}`;
   const {error}=await sb.storage.from('f1-assets').upload(path,file,{cacheControl:'3600',contentType:file.type,upsert:false});
   if(error)return alert(`Image upload failed: ${error.message}`);
   p[f.k]=sb.storage.from('f1-assets').getPublicUrl(path).data.publicUrl;
  }
  Object.keys(p).forEach(k=>{if(p[k]==='')delete p[k]});
  const {error}=p.id?await sb.from(table).update(p).eq('id',p.id):await sb.from(table).insert(p);
  if(error)return alert(error.message);setForm({});setRefresh(value=>value+1);
 }catch(error){alert(`Save failed: ${error instanceof Error?error.message:String(error)}`)}finally{setSaving(false)}};
 const del=async id=>{if(confirm('Delete this row?')){const {error}=await sb.from(table).delete().eq('id',id);if(error)alert(error.message);else if(rows.length===1&&page>0)setPage(value=>value-1);else setRefresh(value=>value+1)}};
 const show=(r,f)=>f.t==='ref'?(opts[f.k]?.find(o=>o.id===r[f.k])?.[f.label]??r[f.k]):f.t==='optionalBool'?r[f.k]===true?'Required':r[f.k]===false?'Not required':'Season default':String(r[f.k]??'');
 return <><div className="form admin-crud-form">{F.filter(f=>!(table==='races'&&f.k==='circuit_path')).map(f=><label key={f.k}>{f.k}{f.t==='ref'?<select value={form[f.k]||''} onChange={e=>set(f.k,e.target.value)}><option value="">none</option>{opts[f.k]?.map(o=><option key={o.id} value={o.id}>{o[f.label]}</option>)}</select>
  :f.t==='area'?<textarea value={form[f.k]||''} onChange={e=>set(f.k,e.target.value)}/>
  :f.t==='bool'?<input type="checkbox" checked={!!form[f.k]} onChange={e=>set(f.k,e.target.checked)}/>
  :f.t==='optionalBool'?<select value={form[f.k]===true?'true':form[f.k]===false?'false':''} onChange={e=>set(f.k,e.target.value===''?null:e.target.value==='true')}><option value="">Season default</option><option value="true">Required</option><option value="false">Not required</option></select>
  :f.t==='select'?<select value={form[f.k]||''} onChange={e=>set(f.k,e.target.value)}><option value="">Choose…</option>{f.options.map(option=><option key={option} value={option}>{option}</option>)}</select>
  :f.t==='image'?<><input type="text" placeholder="Image URL or upload a file" value={typeof form[f.k]==='string'?form[f.k]:''} onChange={e=>set(f.k,e.target.value)}/>
   <input type="file" accept={IMAGE_TYPES.join(',')} onChange={e=>{const file=e.target.files?.[0];if(!file)return;
   if(!IMAGE_TYPES.includes(file.type)){alert('Choose a supported image file.');e.target.value='';return}
   if(file.size>MAX_IMAGE_SIZE){alert('Images must be 10 MB or smaller.');e.target.value='';return}
   set(f.k,file)}}/>
   {typeof form[f.k]==='string'&&form[f.k]&&<img className="image-preview" src={form[f.k]} alt={`${f.k} preview`}/>}
   {form[f.k] instanceof File&&<span className="muted">{form[f.k].name}</span>}
   {form[f.k]&&<button type="button" onClick={()=>set(f.k,null)}>Remove image</button>}</>
  :<input type={f.t==='number'?'number':f.t==='date'?'date':'text'} value={form[f.k]??''} placeholder={table==='races'&&f.t==='number'?raceNumberPlaceholder(f.k,form):undefined} onChange={e=>set(f.k,e.target.value)}/>}</label>)}
  {table==='races'&&<TrackPathEditor key={form.id||'new-race'} race={form} value={form.circuit_path||''} image={form.circuit_image_url} onChange={value=>set('circuit_path',value)}/>}
  <div className="row"><button className="btn" onClick={save} disabled={saving}>{saving?'Saving…':form.id?'Update':'Create'}</button>{form.id&&<button onClick={()=>setForm({})}>Cancel</button>}</div></div>
  <div className="admin-crud-toolbar"><span>{count.toLocaleString()} records · page {count? page+1:0} of {Math.max(1,Math.ceil(count/PAGE_SIZE))}</span><div><button type="button" disabled={page===0||loading} onClick={()=>setPage(value=>Math.max(0,value-1))}>Previous</button><button type="button" disabled={(page+1)*PAGE_SIZE>=count||loading} onClick={()=>setPage(value=>value+1)}>Next</button></div></div>
  {loadError&&<p className="query-status query-error" role="alert">Could not load {table}: {loadError}</p>}{loading&&<p className="query-status" role="status">Loading records…</p>}
  <div className="scroll"><table className={table==='teams'?'admin-crud-table admin-teams-table':'admin-crud-table'}><thead><tr>{F.map(f=><th key={f.k} data-column={table==='teams'?f.k:undefined}>{f.k}</th>)}<th data-column={table==='teams'?'actions':undefined}/></tr></thead><tbody>{rows.map(r=><tr key={r.id}>{F.map(f=><td key={f.k} data-column={table==='teams'?f.k:undefined}>{table==='teams'&&f.t==='image'?(r[f.k]?<img className="admin-team-logo-preview" src={r[f.k]} alt="" loading="lazy"/>:'—'):show(r,f)}</td>)}<td data-column={table==='teams'?'actions':undefined}><button onClick={()=>setForm(r)}>edit</button> <button onClick={()=>del(r.id)}>delete</button></td></tr>)}</tbody></table></div></>}
const J='https://api.jolpi.ca/ergast/f1/';
function Import(){const [year,setY]=useState(new Date().getFullYear());const [log,setLog]=useState([]);const L=m=>setLog(l=>[...l,m]);
 const get=async p=>(await fetch(J+year+p+'.json?limit=100')).json();
 const drivers=async()=>{const ds=(await get('/drivers')).MRData.DriverTable.Drivers;
  const {data,error}=await sb.from('drivers').upsert(ds.map(d=>({jolpica_id:d.driverId,name:d.givenName+' '+d.familyName,code:d.code,number:d.permanentNumber?+d.permanentNumber:null,nationality:d.nationality})),{onConflict:'jolpica_id'}).select('id');
  if(error)return L(error.message);await sb.from('driver_ratings').upsert(data.map(d=>({driver_id:d.id})),{onConflict:'driver_id',ignoreDuplicates:true});L(`Drivers: ${data.length} imported, default ratings of 50 added`)};
 const teams=async()=>{const cs=(await get('/constructors')).MRData.ConstructorTable.Constructors;
  const {error}=await sb.from('teams').upsert(cs.map(c=>({jolpica_id:c.constructorId,name:c.name})),{onConflict:'jolpica_id'});L(error?error.message:`Teams: ${cs.length} imported`)};
 const races=async()=>{const rs=(await get('')).MRData.RaceTable.Races;
  const {error}=await sb.from('races').upsert(rs.map(r=>({year:+r.season,round:+r.round,name:r.raceName,circuit:r.Circuit.circuitName,country:r.Circuit.Location.country,date:r.date,is_sprint:!!r.Sprint})),{onConflict:'year,round'});L(error?error.message:`Races: ${rs.length} imported`)};
 return <div className="form"><label>season<input type="number" value={year} onChange={e=>setY(e.target.value)}/></label>
 <div className="row"><button className="btn" onClick={drivers}>Import drivers</button><button className="btn" onClick={teams}>Import teams</button><button className="btn" onClick={races}>Import races</button></div><pre>{log.join('\n')}</pre>
 <p className="muted">Data comes from the Jolpica F1 API. Images, logos, ratings and cars are added by hand in the other tabs.</p></div>}
function Lineups(){const [year,setYear]=useState(new Date().getFullYear());const [teams,setTeams]=useState([]);const [drivers,setDrivers]=useState([]);const [lineups,setLineups]=useState({});
 const [loading,setLoading]=useState(true);const [error,setError]=useState('');const [message,setMessage]=useState('');const [savingTeam,setSavingTeam]=useState(null);
 useEffect(()=>{let active=true;setError('');setMessage('');
  if(!Number.isInteger(Number(year))||Number(year)<1950||Number(year)>2200){setLoading(false);setError('Enter a season from 1950 through 2200.');return()=>{active=false}}
  setLoading(true);
  Promise.all([sb.from('teams').select('id,name').order('name'),sb.from('drivers').select('id,name').order('name'),sb.from('team_driver_lineups').select('*').eq('year',year)])
   .then(([teamResult,driverResult,lineupResult])=>{for(const result of [teamResult,driverResult,lineupResult])if(result.error)throw result.error;
    if(!active)return;setTeams(teamResult.data||[]);setDrivers(driverResult.data||[]);
    const saved=Object.fromEntries((lineupResult.data||[]).map(row=>[String(row.team_id),row]));
    setLineups(Object.fromEntries((teamResult.data||[]).map(team=>{const row=saved[String(team.id)]||{};return [String(team.id),{driver_1_id:row.driver_1_id?String(row.driver_1_id):'',driver_2_id:row.driver_2_id?String(row.driver_2_id):'',reserve_driver_id:row.reserve_driver_id?String(row.reserve_driver_id):''}]})));
   }).catch(loadError=>{console.error('Could not load team lineups:',loadError);if(active)setError(loadError instanceof Error?loadError.message:String(loadError))})
   .finally(()=>{if(active)setLoading(false)});
  return()=>{active=false};
 },[year]);
 const setSlot=(teamId,key,value)=>setLineups(current=>({...current,[String(teamId)]:{...current[String(teamId)],[key]:value}}));
 const save=async team=>{if(!Number.isInteger(Number(year))||Number(year)<1950||Number(year)>2200){setMessage('Enter a valid season from 1950 through 2200.');return}
  const lineup=lineups[String(team.id)]||{};const selected=[lineup.driver_1_id,lineup.driver_2_id,lineup.reserve_driver_id].filter(Boolean);
  if(new Set(selected).size!==selected.length){setMessage(`${team.name}: choose a different driver for each slot.`);return}
  setSavingTeam(team.id);setMessage('');
  try{const {error:saveError}=await sb.from('team_driver_lineups').upsert({team_id:team.id,year:Number(year),driver_1_id:lineup.driver_1_id?Number(lineup.driver_1_id):null,driver_2_id:lineup.driver_2_id?Number(lineup.driver_2_id):null,reserve_driver_id:lineup.reserve_driver_id?Number(lineup.reserve_driver_id):null},{onConflict:'team_id,year'});
   if(saveError)throw saveError;setMessage(`${team.name} lineup saved for ${year}.`);
  }catch(saveError){console.error('Could not save team lineup:',saveError);setMessage(`Could not save ${team.name}: ${saveError instanceof Error?saveError.message:String(saveError)}`)}
  finally{setSavingTeam(null)}
 };
 const slots=[['driver_1_id','Race driver 1'],['driver_2_id','Race driver 2'],['reserve_driver_id','Reserve driver']];
 return <section className="lineup-manager"><div className="lineup-season"><label>Season<input type="number" min="1950" max="2200" value={year} onChange={event=>setYear(event.target.value)}/></label><p className="muted">Set two race drivers and one reserve per team. Choose a past year to manage historical lineups.</p></div>
  {loading&&<p className="query-status" role="status">Loading teams and drivers…</p>}{error&&<p className="query-status query-error" role="alert">Could not load lineups: {error}</p>}
  {!loading&&!error&&teams.length===0&&<p className="query-status">Add teams before assigning lineups.</p>}
  {teams.map(team=><article className="lineup-team" key={team.id}><h3>{team.name} <small>{year}</small></h3><div className="lineup-slots">{slots.map(([key,label])=><label key={key}>{label}<select disabled={Boolean(error)||savingTeam!==null} value={lineups[String(team.id)]?.[key]||''} onChange={event=>setSlot(team.id,key,event.target.value)}><option value="">Not assigned</option>{drivers.map(driver=><option key={driver.id} value={driver.id}>{driver.name}</option>)}</select></label>)}</div><div className="row"><button className="btn" disabled={loading||Boolean(error)||savingTeam!==null} onClick={()=>save(team)}>{savingTeam===team.id?'Saving…':'Save lineup'}</button></div></article>)}
  {message&&<p role="status" className={message.startsWith('Could not')||message.includes('choose a different')||message.startsWith('Enter a valid')?'query-status query-error':'query-status'}>{message}</p>}
 </section>}
const ADMIN_GROUPS=[
 {label:'Overview',items:['dashboard']},
 {label:'Operations',items:['import','lineups']},
 {label:'Multi-series',items:['series','championships','motorsport_classes','circuits','race_entries','motorsport_driver_lineups']},
 {label:'Endurance',items:['endurance_entries','endurance_entry_drivers','championship_standings']},
 {label:'Drivers & teams',items:['drivers','driver_ratings','driver_images','teams','team_driver_lineups']},
 {label:'Cars & grids',items:['cars','grids','grid_entries']},
 {label:'Race data',items:['races','race_results','motorsport_race_results','motorsport_simulation_snapshots']},
 {label:'Media',items:['tyre_images']}
];
const ADMIN_LABELS={dashboard:'Dashboard',import:'Data imports',lineups:'Driver lineups',series:'Series',championships:'Championships',motorsport_classes:'Classes',circuits:'Multi-series circuits',race_entries:'Race entries',motorsport_driver_lineups:'Series lineups',endurance_entries:'Endurance entries',endurance_entry_drivers:'Endurance drivers',championship_standings:'Championship standings',motorsport_race_results:'Series race results',motorsport_simulation_snapshots:'Simulation snapshots',driver_ratings:'Driver ratings',driver_images:'Driver images',team_driver_lineups:'Team lineups',grid_entries:'Grid entries',race_results:'Race results',tyre_images:'Tyre images'};
function AdminDashboard({onSelect}){
 const [counts,setCounts]=useState(null);const [error,setError]=useState('');
 useEffect(()=>{let active=true;
  Promise.all(Object.keys(T).map(async table=>{const {count,error:queryError}=await sb.from(table).select('*',{count:'exact',head:true});if(queryError)throw queryError;return [table,count||0]}))
   .then(entries=>{if(active)setCounts(Object.fromEntries(entries))})
   .catch(queryError=>{if(active)setError(queryError instanceof Error?queryError.message:String(queryError))});
  return()=>{active=false};
 },[]);
 const totalRecords=counts?Object.values(counts).reduce((sum,count)=>sum+count,0):0;
 return <section className="admin-dashboard"><header><p className="eyebrow">Pitwall management</p><h3>Database overview</h3><p>Live record counts from the connected Supabase project.</p></header>
  {error&&<p className="query-status query-error" role="alert">Could not load database totals: {error}</p>}
  <div className="admin-dashboard-summary"><div><span>Tables</span><strong>{Object.keys(T).length}</strong></div><div><span>Records</span><strong>{counts?totalRecords.toLocaleString():'—'}</strong></div><button type="button" className="btn" onClick={()=>onSelect('import')}>Open imports</button></div>
  <div className="admin-module-cards">{Object.entries(T).map(([table])=><button type="button" className="admin-module-card" key={table} onClick={()=>onSelect(table)}><span>{ADMIN_LABELS[table]||table.replaceAll('_',' ')}</span><strong>{counts?counts[table].toLocaleString():'—'}</strong><small>Manage records</small></button>)}</div>
 </section>;
}
export default function Admin(){const [s,setS]=useState(null);const [tab,setTab]=useState('dashboard');const [e,setE]=useState({});
 useEffect(()=>{sb.auth.getSession().then(r=>setS(r.data.session));const {data}=sb.auth.onAuthStateChange((_,x)=>setS(x));return()=>data.subscription.unsubscribe()},[]);
 if(!s)return <div className="form admin-login"><h2>Admin sign in</h2><label>email<input onChange={x=>setE({...e,email:x.target.value})}/></label><label>password<input type="password" onChange={x=>setE({...e,password:x.target.value})}/></label>
  <button className="btn" onClick={async()=>{const {error}=await sb.auth.signInWithPassword(e);if(error)alert(error.message)}}>Sign in</button></div>;
 return <section className="admin-page"><div className="admin-page-heading"><div><p className="eyebrow">Management</p><h2>Admin</h2><span>{s.user?.email}</span></div><button type="button" onClick={()=>sb.auth.signOut()}>Sign out</button></div>
  <nav className="admin-module-nav" aria-label="Admin modules">{ADMIN_GROUPS.map(group=><section key={group.label}><h3>{group.label}</h3><div>{group.items.map(key=><button type="button" key={key} className={tab===key?'active':''} aria-current={tab===key?'page':undefined} onClick={()=>setTab(key)}>{ADMIN_LABELS[key]||key.replaceAll('_',' ')}</button>)}</div></section>)}</nav>
  {tab==='dashboard'?<AdminDashboard onSelect={setTab}/>:tab==='import'?<Import/>:tab==='lineups'?<Lineups/>:<Crud table={tab}/>}
 </section>}
