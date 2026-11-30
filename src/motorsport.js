export const SERIES_CODES = ['F1', 'F2', 'F3', 'WEC'];

export const SERIES_CONFIG = {
  F1: { code: 'F1', name: 'Formula 1', accent: '#d3202f', classes: ['F1'], category: 'formula' },
  F2: { code: 'F2', name: 'Formula 2', accent: '#0093d0', classes: ['F2'], category: 'formula' },
  F3: { code: 'F3', name: 'Formula 3', accent: '#8a3ffc', classes: ['F3'], category: 'formula' },
  WEC: {
    code: 'WEC',
    name: 'FIA World Endurance Championship',
    accent: '#d7ad45',
    classes: ['HYPERCAR', 'LMGT3'],
    category: 'endurance'
  }
};

const STORAGE_KEY = 'pitwall-motorsport-selection';

export function normalizeSeriesCode(value) {
  const code = String(value || '').toUpperCase();
  return SERIES_CODES.includes(code) ? code : 'F1';
}

export function getInitialMotorsportSelection() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}');
    const series = normalizeSeriesCode(saved.series);
    const config = SERIES_CONFIG[series];
    const classCode = config.classes.includes(saved.classCode) ? saved.classCode : config.classes[0];
    return { series, classCode };
  } catch (error) {
    console.warn('Could not read the Pitwall category selection:', error);
    return { series: 'F1', classCode: 'F1' };
  }
}

export function saveMotorsportSelection(selection) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(selection));
  } catch (error) {
    console.warn('Could not save the Pitwall category selection:', error);
  }
}
