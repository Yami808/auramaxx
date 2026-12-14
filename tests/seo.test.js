import { describe, expect, it } from 'vitest';
import { renderPage, robotsTxt, sitemapXml, siteUrl } from '../server/seo.js';
import { DICTS } from '../src/i18n.js';
import { SEO, langFromPath } from '../src/seo.js';

const html = '<html lang="fr"><head><title>Auramaxx</title></head></html>';
const site = 'https://exemple.fr';

describe('référencement', () => {
  it('couvre toutes les langues, dans les longueurs affichées par Google', () => {
    expect(Object.keys(SEO).sort()).toEqual(Object.keys(DICTS).sort());
    for (const s of Object.values(SEO)) {
      expect(s.title.length).toBeLessThanOrEqual(60);
      expect(s.description.length).toBeLessThanOrEqual(160);
    }
  });
  it('reconnaît la langue dans l’adresse', () => {
    expect(langFromPath('/de')).toBe('de');
    expect(langFromPath('/de/')).toBe('de');
    for (const p of ['/', '/zz', '/legal', '/r/ABCDE']) expect(langFromPath(p)).toBeNull();
  });
  it('remplit la page dans la langue, avec les liens vers les autres', () => {
    const out = renderPage(html, { path: '/de', site, lang: 'de' });
    expect(out).toContain('<html lang="de">');
    expect(out).toContain(`<title>${SEO.de.title}</title>`);
    expect(out).toContain('rel="canonical" href="https://exemple.fr/de"');
    expect(out.match(/hreflang=/g)).toHaveLength(8);
    expect(out).not.toContain('noindex');
  });
  it('garde les salons hors de Google', () => {
    const out = renderPage(html, { path: '/r/ABCDE', site, lang: 'fr' });
    expect(out).toContain('noindex');
    expect(out).not.toContain('canonical');
    expect(out).not.toContain('ABCDE');
  });
  it('donne robots.txt, le plan du site et l’adresse publique', () => {
    expect(robotsTxt(site)).toContain('Sitemap: https://exemple.fr/sitemap.xml');
    expect(sitemapXml(site).match(/<loc>/g)).toHaveLength(8);
    expect(siteUrl({ SITE_URL: 'https://a.fr/', RENDER_EXTERNAL_URL: 'https://b.fr' })).toBe('https://a.fr');
    expect(siteUrl({ RENDER_EXTERNAL_URL: 'https://b.fr' })).toBe('https://b.fr');
  });
});
