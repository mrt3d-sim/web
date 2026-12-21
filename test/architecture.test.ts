import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json';
import id from '../src/i18n/id.json';
import { ARCH_EDGES, ARCH_NODES } from '../src/data/architecture';
import { t } from '../src/i18n/catalog';

const DOC = new URL('../../platform/docs/ARCHITECTURE.md', import.meta.url);

const NAME_MAP: Record<string, string> = { rabbitmq: 'rabbitmq', postgresql: 'postgresql' };

function containerIds(md: string): string[] {
  const start = md.indexOf('| Container | Tech |');
  const rows = md.slice(start).split('\n').slice(2);
  const ids: string[] = [];
  for (const row of rows) {
    if (!row.startsWith('|')) break;
    const cell = row.split('|')[1]!.trim();
    const m = /^`([^`]+)`/.exec(cell);
    const name = m ? m[1]! : cell.toLowerCase();
    if (name.startsWith('assets')) continue;
    ids.push(NAME_MAP[name] ?? name);
  }
  return ids;
}

describe('architecture data', () => {
  const nodeIds = ARCH_NODES.map((n) => n.id);

  it.skipIf(!existsSync(DOC))('matches the ARCHITECTURE.md containers table', () => {
    const fromDoc = containerIds(readFileSync(DOC, 'utf8'));
    const containers = ARCH_NODES.filter((n) => n.kind !== 'entry' && n.kind !== 'external').map((n) => n.id);
    expect(fromDoc.length).toBeGreaterThan(0);
    expect([...containers].sort()).toEqual([...fromDoc].sort());
  });

  it('has unique nodes: ten containers, Caddy and four outside services', () => {
    expect(new Set(nodeIds).size).toBe(nodeIds.length);
    expect(nodeIds).toHaveLength(15);
    expect(ARCH_NODES.filter((n) => n.kind === 'external').map((n) => n.id)).toEqual(['google', 'resend', 'github', 'r2']);
  });

  it('names every node in the alt text, in both languages', () => {
    for (const lang of ['id', 'en'] as const) {
      const alt = t(lang, 'architecture.diagram.label', { nodes: ARCH_NODES.map((n) => t(lang, n.labelKey)).join(', ') });
      expect(alt).not.toContain('{nodes}');
      for (const n of ARCH_NODES) expect(alt, `${lang} ${n.id}`).toContain(t(lang, n.labelKey));
    }
  });

  it('draws Caddy as the band, never as the end of a line', () => {
    expect(ARCH_EDGES.filter((e) => e.from === 'caddy' || e.to === 'caddy')).toEqual([]);
  });

  it('has edges between known nodes', () => {
    for (const e of ARCH_EDGES) {
      expect(nodeIds, `${e.from}->${e.to}`).toContain(e.from);
      expect(nodeIds, `${e.from}->${e.to}`).toContain(e.to);
    }
  });

  it('has label keys in both catalogs', () => {
    const keys = [
      ...ARCH_NODES.flatMap((n) => [n.labelKey, n.techKey, `arch.legend.${n.kind}` as const]),
      ...ARCH_EDGES.map((e) => e.labelKey),
    ];
    for (const k of keys) {
      expect(Object.hasOwn(id, k), `id ${k}`).toBe(true);
      expect(Object.hasOwn(en, k), `en ${k}`).toBe(true);
    }
  });
});
