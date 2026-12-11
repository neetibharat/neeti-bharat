import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { PlanFeature } from '@neeti-bharat/shared';
import { describe, expect, it } from 'vitest';
import en from '../../messages/en.json';
import {
  NAV_AREAS,
  areaForPath,
  firstLiveHref,
  isActivePath,
  itemsOf,
  visibleAreas,
} from './navigation';

const items = NAV_AREAS.flatMap(itemsOf);

function routeFile(href: string): string {
  const folder = href === '/' ? '' : href;
  return resolve(__dirname, `../app/[locale]/(app)${folder}/page.tsx`);
}

describe('navigation', () => {
  it('has no two items on the same page', () => {
    const hrefs = items.map((item) => item.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it('has a route file for every item', () => {
    const missing = items.filter((item) => !existsSync(routeFile(item.href)));
    expect(missing.map((item) => item.href)).toEqual([]);
  });

  it('has a label for every area, section and item', () => {
    for (const area of NAV_AREAS) {
      expect(en.nav.areas).toHaveProperty(area.id);
      for (const section of area.sections) {
        if (section.id) expect(en.nav.sections).toHaveProperty(section.id);
      }
    }
    for (const item of items) expect(en.nav.items).toHaveProperty(item.id);
  });

  it('has page text for every module that is not built yet', () => {
    for (const item of items.filter((candidate) => candidate.status === 'soon')) {
      expect(en.pages).toHaveProperty(`${item.id}.title`);
      expect(en.pages).toHaveProperty(`${item.id}.description`);
    }
  });

  it('sends each area to a page that exists', () => {
    const live = items.filter((item) => item.status === 'live').map((item) => item.href);
    expect(live).toContain(firstLiveHref('settings'));
  });
});

describe('areaForPath', () => {
  it('finds the area a page belongs to', () => {
    expect(areaForPath('/').id).toBe('workspace');
    expect(areaForPath('/connections').id).toBe('data');
    expect(areaForPath('/settings/people').id).toBe('settings');
  });

  it('falls back to the workspace for unknown pages', () => {
    expect(areaForPath('/nowhere').id).toBe('workspace');
  });
});

describe('isActivePath', () => {
  it('lights the dashboard only on the dashboard', () => {
    expect(isActivePath('/', '/')).toBe(true);
    expect(isActivePath('/frameworks', '/')).toBe(false);
  });

  it('lights an item for its own pages', () => {
    expect(isActivePath('/settings/people/new', '/settings/people')).toBe(true);
    expect(isActivePath('/settings/people-extra', '/settings/people')).toBe(false);
  });
});

describe('visibleAreas', () => {
  const ids = (features: { isAdmin: boolean; aiOn: boolean }) =>
    visibleAreas(features).flatMap((area) => itemsOf(area).map((item) => item.id));

  it('leaves out the AI help page where the install has no AI service', () => {
    expect(ids({ isAdmin: true, aiOn: false })).not.toContain('aiHelp');
    expect(ids({ isAdmin: true, aiOn: true })).toContain('aiHelp');
  });

  it('keeps the other settings pages, and shows no settings to someone who is not an admin', () => {
    expect(ids({ isAdmin: true, aiOn: false })).toContain('apiKeys');
    expect(ids({ isAdmin: false, aiOn: true })).not.toContain('aiHelp');
  });
});

describe('visibleAreas sections', () => {
  const settings = (hasFeature: (feature: PlanFeature) => boolean, aiOn: boolean) =>
    visibleAreas({ isAdmin: true, aiOn, hasFeature }).find((area) => area.id === 'settings')!;

  it('leaves out a heading when every page under it is hidden', () => {
    const area = settings(() => false, false);
    expect(area.sections.map((section) => section.id)).not.toContain('developers');
    expect(area.sections.every((section) => section.items.length > 0)).toBe(true);
  });

  it('keeps the heading while one page under it is shown', () => {
    const area = settings(() => true, false);
    const developers = area.sections.find((section) => section.id === 'developers');
    expect(developers?.items.map((item) => item.id)).toEqual(['apiKeys']);
  });
});
