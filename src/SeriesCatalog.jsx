import {useEffect,useMemo,useState} from 'react';
import {Link, useLocation} from 'react-router-dom';
import {sb} from './supabase.js';
import {SERIES_CONFIG} from './motorsport.js';

export default function SeriesCatalog({kindOverride}) {
  const location = useLocation();
  const segments = location.pathname.split('/').filter(Boolean);
  const seriesCode = String(segments[0] || 'F1').toUpperCase();
  const kind = String(kindOverride || segments[1] || 'drivers');
  const series = SERIES_CONFIG[seriesCode] || SERIES_CONFIG.F1;
  const [rows,setRows] = useState([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const table = kind === 'entries' ? 'endurance_entries'
      : kind === 'teams' ? 'teams'
      : kind === 'cars' ? 'cars'
      : kind === 'races' ? 'races'
      : kind === 'results' ? 'motorsport_race_results'
      : kind === 'standings' ? 'championship_standings'
      : 'drivers';
    const load = async () => {
      const {data:seriesRow,error:seriesError} = await sb.from('series').select('id').eq('code',seriesCode).maybeSingle();
      if (seriesError) throw seriesError;
      let query = sb.from(table).select('*').order(kind === 'cars' ? 'year' : 'id', {ascending:false}).limit(100);
      if (seriesRow?.id && table !== 'race_results') query = query.eq('series_id',seriesRow.id);
      if (seriesRow?.id && table === 'race_results') query = query.eq('series_id',seriesRow.id);
      const result = await query;
      if (result.error) throw result.error;
      if (active) setRows(result.data || []);
    };
    load().catch(loadError => {
      if (active) setError(loadError instanceof Error ? loadError.message : String(loadError));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => {active=false};
  }, [seriesCode, kind]);

  const title = kind === 'races' ? 'Calendar' : kind === 'results' ? 'Results' : kind[0].toUpperCase()+kind.slice(1);
  const visibleRows = useMemo(() => kind === 'races' ? rows : rows, [rows,kind]);

  return <section style={{'--series-accent':series.accent}}>
    <p className="eyebrow">{series.code} database</p>
    <h1>{title}</h1>
    <div className="series-breadcrumb">
      <Link to={`/${series.code.toLowerCase()}`}>Series overview</Link>
      {series.code === 'WEC' && <>
        <Link to="/wec/hypercar">Hypercar</Link>
        <Link to="/wec/lmgt3">LMGT3</Link>
      </>}
    </div>
    {loading && <p className="query-status" role="status">Loading {title.toLowerCase()}…</p>}
    {error && <p className="query-status query-error" role="alert">Could not load {title.toLowerCase()}: {error}</p>}
    {!loading && !error && visibleRows.length === 0 && <p className="query-status">No {kind} records are assigned to {series.name} yet.</p>}
    {!loading && visibleRows.length > 0 && <div className="series-data-grid">
      {visibleRows.map(row => <article key={row.id || `${row.race_id}-${row.driver_id}-${row.session_type}`} className="series-data-card">
        <span className="series-data-kind">{row.session_type || row.year || row.role || series.code}</span>
        <h2>{row.name || row.model_name || row.model || row.race_name || row.position || 'Record'}</h2>
        {row.nationality && <p>{row.nationality}</p>}
        {row.manufacturer && <p>{row.manufacturer}</p>}
        {row.circuit && <p>{row.circuit}</p>}
        {row.status && <p>{row.status}</p>}
      </article>)}
    </div>}
  </section>;
}
