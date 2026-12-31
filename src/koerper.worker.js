import { job, pack, mapGeo } from './koerper.js';
onmessage = ({ data: n }) => { const move = [], r = mapGeo(job(n), g => pack(g, move)); postMessage([n, r], move); };
