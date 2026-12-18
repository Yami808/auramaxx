import { SEO, langFromPath } from '../src/seo.js';

const LANGS = Object.keys(SEO);
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Adresse publique du site, sans « / » final : SITE_URL (nom de domaine), sinon celle que Render fournit tout seul.
export const siteUrl = (env) =>
  (env.SITE_URL || env.RENDER_EXTERNAL_URL || `http://127.0.0.1:${env.PORT || 3010}`).trim().replace(/\/+$/, '');

const alternates = (site) => [...LANGS.map((id) => [id, `${site}/${id}`]), ['x-default', `${site}/`]];

// Remplit index.html pour une adresse. « / » suit la langue du navigateur ; /fr, /en… sont fixes, pour que Google,
// qui n'annonce pas de langue, trouve chaque version. Salons et autres pages : aperçu de lien, mais hors de Google.
export function renderPage(html, { path, site, lang }) {
  const home = path === '/' || langFromPath(path) !== null;
  const { title, description, locale } = SEO[lang];
  const url = path === '/' ? `${site}/` : `${site}/${lang}`;
  const tags = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}" />`,
    ...(home
      ? [
          `<link rel="canonical" href="${esc(url)}" />`,
          ...alternates(site).map(([id, href]) => `<link rel="alternate" hreflang="${id}" href="${esc(href)}" />`),
          `<meta property="og:url" content="${esc(url)}" />`,
        ]
      : ['<meta name="robots" content="noindex" />']),
    '<meta property="og:type" content="website" />',
    '<meta property="og:site_name" content="GuessWho" />',
    `<meta property="og:locale" content="${locale}" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    `<meta property="og:image" content="${esc(site)}/og/${lang}.png" />`,
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    '<meta name="twitter:card" content="summary_large_image" />',
  ];
  return html
    .replace(/<html lang="[^"]*">/, () => `<html lang="${lang}">`)
    .replace(/<title>[^<]*<\/title>/, () => tags.join('\n    '));
}

export const robotsTxt = (site) => `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`;

export function sitemapXml(site) {
  const links = alternates(site);
  const alt = links.map(([id, href]) => `    <xhtml:link rel="alternate" hreflang="${id}" href="${esc(href)}"/>`).join('\n');
  const urls = links.map(([, href]) => `  <url>\n    <loc>${esc(href)}</loc>\n${alt}\n  </url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls}
</urlset>
`;
}

// `site` : adresse publique, ou fonction qui la donne pour une requête (Cloudflare, où elle peut changer sans redémarrage).
export function registerPages(app, html, site) {
  const siteOf = typeof site === 'function' ? site : () => site;
  app.get('/robots.txt', (req, res) => res.type('text/plain').send(robotsTxt(siteOf(req))));
  app.get('/sitemap.xml', (req, res) => res.type('application/xml').send(sitemapXml(siteOf(req))));
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    // Première langue du navigateur que le site connaît, anglais sinon (même règle que detectLang).
    const wanted = req.acceptsLanguages().map((l) => l.slice(0, 2).toLowerCase());
    const lang = langFromPath(req.path) ?? wanted.find((l) => LANGS.includes(l)) ?? 'en';
    res.set({ 'Cache-Control': 'no-cache', 'Content-Language': lang }).vary('Accept-Language');
    res.type('html').send(renderPage(html, { path: req.path, site: siteOf(req), lang }));
  });
}
