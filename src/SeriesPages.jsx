import {Link} from 'react-router-dom';
import {SERIES_CONFIG} from './motorsport.js';

const SERIES_ROUTES = {
  F1: '/f1',
  F2: '/f2',
  F3: '/f3',
  WEC: '/wec'
};

export function MotorsportOverview() {
  return <section>
    <p className="eyebrow">One platform. Multiple series.</p>
    <h1>Motorsport</h1>
    <div className="motorsport-series-grid">
      {Object.values(SERIES_CONFIG).map(series => <Link
        key={series.code}
        to={SERIES_ROUTES[series.code]}
        className="motorsport-series-card"
        style={{'--series-accent': series.accent}}
      >
        <span>{series.category === 'endurance' ? 'Endurance' : 'Formula racing'}</span>
        <h2>{series.name}</h2>
        <strong>{series.classes.join(' · ')}</strong>
        <small>Open series</small>
      </Link>)}
    </div>
  </section>;
}

export function SeriesHome({seriesCode}) {
  const routeCode = seriesCode || 'F1';
  const series = SERIES_CONFIG[routeCode] || SERIES_CONFIG.F1;
  return <section className="motorsport-series-page" style={{'--series-accent': series.accent}}>
    <p className="eyebrow">{series.category === 'endurance' ? 'Endurance championship' : 'Formula championship'}</p>
    <h1>{series.name}</h1>
    <div className="motorsport-class-tabs">
      {series.classes.map(classCode => <Link
        key={classCode}
        to={series.code === 'WEC' ? `/wec/${classCode.toLowerCase()}` : `/${series.code.toLowerCase()}/simulate`}
      >{classCode}</Link>)}
    </div>
    <div className="motorsport-coming-grid">
      {[
        ['Drivers', 'drivers'],
        ['Teams', 'teams'],
        ['Cars', 'cars'],
        ['Calendar', 'races'],
        ['Results', 'results'],
        ['Standings', 'standings'],
        ['Simulation', 'simulate']
      ].map(([label, slug]) => <Link key={slug} to={`/${series.code.toLowerCase()}/${slug}`}>
        <span>{label}</span>
        <strong>{series.name}</strong>
      </Link>)}
    </div>
  </section>;
}

export function SeriesDirectory({seriesCode}) {
  const series = SERIES_CONFIG[seriesCode] || SERIES_CONFIG.F1;
  const base = `/${series.code.toLowerCase()}`;
  const sections = [
    ['Drivers', `${base}/drivers`, 'Category-specific driver profiles and ratings'],
    ['Teams', `${base}/teams`, 'Independent teams and manufacturers'],
    ['Cars', `${base}/cars`, 'Series-specific vehicles and specifications'],
    ['Calendar', `${base}/races`, 'Championship rounds and race weekends'],
    ['Standings', `${base}/standings`, 'Driver and team championship positions'],
    ['Results', `${base}/results`, 'Historical and simulated classifications'],
    ['Simulation', `${base}/simulate`, 'Configured race-weekend simulation']
  ];
  return <section style={{'--series-accent': series.accent}}>
    <p className="eyebrow">{series.code} database</p>
    <h1>{series.name}</h1>
    <div className="motorsport-coming-grid">
      {sections.map(([label, path, description]) => <Link key={label} to={path}>
        <span>{label}</span>
        <strong>{description}</strong>
      </Link>)}
    </div>
  </section>;
}

export function WecClassPage({classCode}) {
  const name = classCode === 'LMGT3' ? 'LMGT3' : 'Hypercar';
  return <section className="motorsport-series-page" style={{'--series-accent': name === 'LMGT3' ? '#32a852' : '#d7ad45'}}>
    <p className="eyebrow">FIA World Endurance Championship</p>
    <h1>{name}</h1>
    <p>Independent class entries share one race environment while maintaining separate classifications and championship standings.</p>
    <div className="motorsport-coming-grid">
      <Link to="/wec/drivers"><span>Drivers</span><strong>{name} roster</strong></Link>
      <Link to="/wec/teams"><span>Teams</span><strong>{name} manufacturers</strong></Link>
      <Link to="/wec/cars"><span>Cars</span><strong>{name} specifications</strong></Link>
      <Link to="/wec/simulate"><span>Race control</span><strong>Multi-class simulation</strong></Link>
    </div>
  </section>;
}

export function LeMansPage() {
  return <section className="motorsport-series-page" style={{'--series-accent':'#d7ad45'}}>
    <p className="eyebrow">24 Hours of Le Mans</p>
    <h1>Endurance race center</h1>
    <div className="motorsport-coming-grid">
      <Link to="/wec/le-mans/entries"><span>Entries</span><strong>Hypercar and LMGT3 entries</strong></Link>
      <Link to="/wec/le-mans/qualifying"><span>Qualifying</span><strong>Class qualifying and Hyperpole</strong></Link>
      <Link to="/wec/le-mans/live"><span>Live</span><strong>Race clock and race control</strong></Link>
      <Link to="/wec/le-mans/results"><span>Results</span><strong>Overall and class classifications</strong></Link>
    </div>
  </section>;
}
