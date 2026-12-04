import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PACKS } from '../src/core/index.js';

// The front page names every set of rules FairPromo checks. This keeps that list in step with the rules.
const NAMED: Record<string, string> = {
  'uk-fca': '<b>FCA</b> UK',
  'uk-fca-credit': '<b>FCA credit</b> UK',
  'us-credit': '<b>Regulation Z</b> US credit',
  'us-sec': '<b>SEC</b> US',
  'us-finra': '<b>FINRA</b> US',
  'eu-mica': '<b>MiCA</b> EU',
  'au-asic': '<b>ASIC</b> Australia',
  'sg-mas': '<b>MAS</b> Singapore',
  'hk-sfc': '<b>SFC</b> Hong Kong',
  'ca-ciro': '<b>CIRO and CSA</b> Canada',
  'saudi-cma': '<b>CMA</b> Saudi Arabia',
  uae: '<b>VARA, DFSA, FSRA</b> UAE',
  'ai-and-advertising-claims': '<b>AI and ad claims</b> every market',
};

describe('the rules named on the front page', () => {
  const html = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
  const list = html.slice(html.indexOf('id="covers-list"'), html.indexOf('</ul>', html.indexOf('id="covers-list"')));

  it('names every rule pack, and nothing that is not one', () => {
    expect(Object.keys(NAMED).sort()).toEqual(PACKS.map((p) => p.id).sort());
    for (const id of Object.keys(NAMED)) expect(list, id).toContain(NAMED[id]);
    expect(list.match(/<li/g)?.length).toBe(PACKS.length);
    for (const id of Object.keys(NAMED)) expect(list, id).toContain(`data-pack="${id}"`);
  });

  it('gives the same rule count on the page as the packs hold', () => {
    const total = PACKS.reduce((n, p) => n + p.rules.length, 0);
    expect(html).toContain(`<span id="covers-total">${total}</span> rules`);
    expect(html).toContain('Every market regression-tested against real-style ads the rules were tuned on');
  });
});
