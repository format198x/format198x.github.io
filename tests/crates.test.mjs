import assert from 'node:assert/strict';
import { test } from 'node:test';

import { groupCrates, makerOf, parseLevels, toCrate, withLevels } from '../src/lib/crates.ts';

const api = (name, extra = {}) => ({
  name,
  max_stable_version: '0.1.0',
  newest_version: '0.1.0',
  description: `${name} description`,
  documentation: null,
  ...extra,
});

test('names the maker in full, and groups shared standards together', () => {
  assert.equal(makerOf('format198x-dragon-data-dragon-cas'), 'Dragon Data');
  assert.equal(makerOf('format198x-jupiter-ace-ace'), 'Jupiter Cantab');
  assert.equal(makerOf('format198x-snk-neo-geo-romset'), 'SNK');
  assert.equal(makerOf('format198x-tzx'), 'Shared formats');
  assert.equal(makerOf('format198x-deflate'), 'Shared formats');
  // A maker with no entry yet still gets a readable heading.
  assert.equal(makerOf('format198x-thomson-mo5-k7'), 'Thomson');
});

test('orders makers alphabetically with shared formats last', () => {
  const groups = groupCrates(
    ['format198x-tzx', 'format198x-sinclair-zx81-p', 'format198x-acorn-uef', 'format198x-acorn-adfs']
      .map((name) => toCrate(api(name))),
  );
  assert.deepEqual(
    groups.map((g) => [g.maker, g.crates.map((c) => c.name)]),
    [
      ['Acorn', ['format198x-acorn-adfs', 'format198x-acorn-uef']],
      ['Sinclair', ['format198x-sinclair-zx81-p']],
      ['Shared formats', ['format198x-tzx']],
    ],
  );
});

test('shows the newest stable version and links docs.rs when no docs URL is set', () => {
  const crate = toCrate(api('format198x-tzx', { max_stable_version: null, newest_version: '0.2.0-rc.1' }));
  assert.equal(crate.version, '0.2.0-rc.1');
  assert.equal(crate.docs, 'https://docs.rs/format198x-tzx');
  assert.equal(crate.registry, 'https://crates.io/crates/format198x-tzx');
  assert.equal(toCrate(api('format198x-tzx', { max_stable_version: '0.1.5' })).version, '0.1.5');
});

test('reads levels.json and refuses a malformed one', () => {
  const levels = parseLevels({
    crates: { 'format198x-tzx': { level: 0 }, 'format198x-commodore-amiga-adf': { level: 2 } },
  });
  assert.deepEqual(levels.get('format198x-commodore-amiga-adf'), { level: 2, name: 'grounded' });
  assert.throws(() => parseLevels({}), /no "crates"/);
  assert.throws(() => parseLevels({ crates: {} }), /no crates/);
  assert.throws(() => parseLevels({ crates: { 'format198x-tzx': { level: 4 } } }), /0 to 3/);
  assert.throws(() => parseLevels({ crates: { 'format198x-tzx': {} } }), /0 to 3/);
});

test('a crate newer than levels.json shows no level', () => {
  const levels = parseLevels({ crates: { 'format198x-tzx': { level: 1 } } });
  const [tzx, fresh] = withLevels([toCrate(api('format198x-tzx')), toCrate(api('format198x-new'))], levels);
  assert.deepEqual(tzx.level, { level: 1, name: 'witnessed' });
  assert.equal(fresh.level, undefined);
});
