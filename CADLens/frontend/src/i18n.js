import terms from './terms.json';
export const tr = value => terms[value] ?? value;
export const original = value => Object.entries(terms).find(([, v]) => v === value)?.[0] ?? value;
