// The published format198x-* crates, read from crates.io when the site builds.
// A failed or empty fetch throws, so the build fails and the deployed list
// stays as it was rather than being replaced by an empty one.

export interface Level {
  level: number;
  name: string;
}

export interface Crate {
  name: string;
  version: string;
  description: string;
  docs: string;
  registry: string;
  level?: Level;
}

export interface Group {
  maker: string;
  crates: Crate[];
}

interface ApiCrate {
  name: string;
  max_stable_version: string | null;
  newest_version: string;
  description: string | null;
  documentation: string | null;
}

interface ApiPage {
  crates: ApiCrate[];
  meta: { next_page: string | null };
}

const PREFIX = 'format198x-';
const LEVELS = 'https://raw.githubusercontent.com/format198x/format198x/main/levels.json';
const LEVEL_NAMES = ['graduated', 'witnessed', 'grounded', 'stable'];
const API = 'https://crates.io/api/v1/crates';
const USER_AGENT = 'format198x.github.io site build (https://github.com/format198x/format198x.github.io)';

// The first name segment after the prefix, as the maker reads in full.
// Crate names hold only a short form, so the long one lives here.
const MAKERS: Record<string, string> = {
  acorn: 'Acorn',
  amstrad: 'Amstrad',
  apple: 'Apple',
  atari: 'Atari',
  commodore: 'Commodore',
  dragon: 'Dragon Data',
  jupiter: 'Jupiter Cantab',
  memotech: 'Memotech',
  nintendo: 'Nintendo',
  sinclair: 'Sinclair',
  snk: 'SNK',
  spectravideo: 'Spectravideo',
  tangerine: 'Tangerine',
};

// Formats shared by more than one maker's machines, named `format198x-{standard}`.
const SHARED = 'Shared formats';
const STANDARDS = new Set(['deflate', 'tzx']);

export function makerOf(name: string): string {
  const segment = name.slice(PREFIX.length).split('-')[0] ?? '';
  if (STANDARDS.has(segment)) return SHARED;
  return MAKERS[segment] ?? segment.charAt(0).toUpperCase() + segment.slice(1);
}

export function toCrate(api: ApiCrate): Crate {
  return {
    name: api.name,
    version: api.max_stable_version ?? api.newest_version,
    description: (api.description ?? '').trim(),
    docs: api.documentation ?? `https://docs.rs/${api.name}`,
    registry: `https://crates.io/crates/${api.name}`,
  };
}

// Makers alphabetically, then the shared formats; crates by name within each.
export function groupCrates(crates: Crate[]): Group[] {
  const groups = new Map<string, Crate[]>();
  for (const crate of crates) {
    const maker = makerOf(crate.name);
    groups.set(maker, [...(groups.get(maker) ?? []), crate]);
  }
  return [...groups.entries()]
    .map(([maker, list]) => ({
      maker,
      crates: list.sort((a, b) => a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => {
      if (a.maker === SHARED) return 1;
      if (b.maker === SHARED) return -1;
      return a.maker.localeCompare(b.maker);
    });
}

export async function fetchCrates(): Promise<Crate[]> {
  const found: Crate[] = [];
  let query: string | null = `?q=${encodeURIComponent(PREFIX)}&per_page=100`;
  while (query) {
    const response = await fetch(`${API}${query}`, { headers: { 'User-Agent': USER_AGENT } });
    if (!response.ok) {
      throw new Error(`crates.io answered ${response.status} for ${API}${query}`);
    }
    const page = (await response.json()) as ApiPage;
    found.push(...page.crates.filter((c) => c.name.startsWith(PREFIX)).map(toCrate));
    query = page.meta.next_page;
  }
  if (found.length === 0) {
    throw new Error('crates.io returned no format198x- crates; refusing to publish an empty list');
  }
  return found;
}

// Each crate's evidence level, from the workspace's levels.json
// (decisions/format-maturity-levels.md). A missing or malformed file throws,
// as a failed crates.io fetch does, so the deployed page keeps its last good
// levels rather than showing none.
export function parseLevels(json: unknown): Map<string, Level> {
  const crates = (json as { crates?: unknown })?.crates;
  if (typeof crates !== 'object' || crates === null) {
    throw new Error('levels.json has no "crates" object');
  }
  const levels = new Map<string, Level>();
  for (const [name, entry] of Object.entries(crates)) {
    const level = (entry as { level?: unknown })?.level;
    if (typeof level !== 'number' || !Number.isInteger(level) || level < 0 || level >= LEVEL_NAMES.length) {
      throw new Error(`levels.json: ${name} has no level from 0 to 3`);
    }
    levels.set(name, { level, name: LEVEL_NAMES[level] });
  }
  if (levels.size === 0) {
    throw new Error('levels.json lists no crates');
  }
  return levels;
}

export async function fetchLevels(): Promise<Map<string, Level>> {
  const response = await fetch(LEVELS, { headers: { 'User-Agent': USER_AGENT } });
  if (!response.ok) {
    throw new Error(`levels.json answered ${response.status}`);
  }
  return parseLevels(await response.json());
}

// A crate newer than levels.json has no level yet; it shows none.
export function withLevels(crates: Crate[], levels: Map<string, Level>): Crate[] {
  return crates.map((crate) => ({ ...crate, level: levels.get(crate.name) }));
}
