import manifest from './pages.json';

export const site = {
  name: 'STLACCESS',
  url: 'https://stlaccess.com',
  domain: 'stlaccess.com',
  title: 'Local STL Scale Inspector, Viewer & 3D Print Math | STLACCESS',
  description:
    'STLACCESS is a brand-free hub of browser tools, calculators and local utilities for hobby and semi-pro 3D printing. Tools only — no hosted files or downloads.',
  themeColor: '#050505',
  locale: 'en',
} as const;

export type Site = typeof site;

export interface PageFact {
  label: string;
  value: string;
}

export interface PageFormula {
  name: string;
  expression: string;
  note?: string;
}

export interface PageSection {
  heading: string;
  paragraphs: string[];
  items?: string[];
}

export interface PageCta {
  label: string;
  href: string;
}

export type TemplateKind = 'inspector' | 'guide' | 'calculator' | 'hub';
export type PillarKey = 'core' | 'tools' | 'scale' | 'fdm' | 'mesh';

export interface PageEntry {
  path: string;
  template: TemplateKind;
  phase: 1 | 2;
  pillar: PillarKey;
  title: string;
  h1: string;
  description: string;
  lede: string;
  cta: PageCta;
  diagram: string | null;
  related: string[];
  legacy: string[];
  sections: PageSection[];
  facts: PageFact[];
  formulas: PageFormula[];
  calculator: string | null;
  hub: string | null;
}

export interface PillarEntry {
  key: Exclude<PillarKey, 'core'>;
  path: string;
  title: string;
  description: string;
}

interface SiteManifest {
  site: string;
  trailingSlash: boolean;
  constraints: {
    noCopyrightedGameIPs: boolean;
    noPrinterOrSlicerBrands: boolean;
    noProductReviews: boolean;
    colors: { background: string; accent: string; accentText: string };
  };
  templates: Record<TemplateKind, string>;
  pillars: PillarEntry[];
  pages: PageEntry[];
}

export const siteManifest = manifest as unknown as SiteManifest;
export const pages = siteManifest.pages;
export const pillars = siteManifest.pillars;

export function pageByPath(path: string): PageEntry | undefined {
  return pages.find((page) => page.path === path);
}

export function pageTitle(page: PageEntry): string {
  return `${page.title} | ${site.name}`;
}

export function canonicalUrl(path: string): string {
  return new URL(path, site.url).toString();
}

export function pillarByKey(key: PillarKey): PillarEntry | undefined {
  return pillars.find((pillar) => pillar.key === key);
}

export function pillarPath(key: PillarKey): string {
  return key === 'core' ? '/' : (pillarByKey(key)?.path ?? '/');
}

export function pillarTitle(key: PillarKey): string {
  return key === 'core' ? 'Home' : (pillarByKey(key)?.title ?? 'Home');
}

export function relatedPages(page: PageEntry): PageEntry[] {
  const explicit = page.related
    .map((path) => pageByPath(path))
    .filter((entry): entry is PageEntry => Boolean(entry));
  if (explicit.length) return explicit.slice(0, 4);

  const samePillar = pages.filter(
    (candidate) =>
      candidate.pillar === page.pillar &&
      candidate.path !== page.path &&
      candidate.template !== 'hub',
  );

  const extras = pages
    .filter(
      (candidate) =>
        candidate.path !== page.path &&
        candidate.template !== 'hub' &&
        !samePillar.includes(candidate),
    )
    .slice(0, Math.max(0, 4 - samePillar.length));

  return [...samePillar, ...extras].slice(0, 4);
}

export function pillarPages(key: Exclude<PillarKey, 'core'>): PageEntry[] {
  return pages.filter((page) => page.pillar === key && page.template !== 'hub');
}

export function homeQuickLinks(): PageEntry[] {
  return pillars
    .map((pillar) => pageByPath(pillar.path))
    .filter((entry): entry is PageEntry => Boolean(entry));
}
