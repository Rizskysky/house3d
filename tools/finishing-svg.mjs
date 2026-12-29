// Regenerates the pipe drawings of the finishing guide from house.json. Usage: node tools/finishing-svg.mjs (before finishing-pdf.cjs)
import { readFileSync, writeFileSync } from 'node:fs';
import { rainPlanSVG } from '../src/rainplan.js';
import { servicePlan } from '../src/service.js';
const data = JSON.parse(readFileSync(new URL('../data/house.json', import.meta.url)));
const out = (name, svg) => writeFileSync(new URL(`../docs/img/finishing/${name}.svg`, import.meta.url), svg);
out('denah-air-hujan', rainPlanSVG(data));
out('denah-pipa-service', servicePlan(data).replace(/viewBox="0 0 (\S+) (\S+)" style="[^"]*"/, 'viewBox="0 0 $1 $2" width="$1" height="$2"'));
