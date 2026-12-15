import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import { Site } from './App';
import { direction, localeBase, locales, localizedPath } from './i18n/locale';
import { getSeo, publicPaths, renderSeo } from './i18n/seo';

export function prerender(template: string) {
  const pages = locales.flatMap((locale) => publicPaths.map((path) => {
    const url = localizedPath(locale, path);
    const app = locale === 'he' ? '' : renderToString(
      <StaticRouter basename={localeBase(locale) || '/'} location={url}>
        <Site locale={locale} live={false} />
      </StaticRouter>,
    );
    return {
      filename: path === '/' ? url.slice(1) + 'index.html' : url.slice(1) + '.html',
      html: template
        .replace('<html lang="he" dir="rtl">', `<html lang="${locale}" dir="${direction(locale)}">`)
        .replace('<!-- site-seo -->', () => renderSeo(locale, path))
        .replace('<div id="root"></div>', () => `<div id="root">${app}</div>`),
      canonical: getSeo(locale, path).canonical,
    };
  }));
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(({ canonical }) => `  <url><loc>${canonical}</loc></url>`).join('\n')}
</urlset>\n`;
  return {
    pages,
    sitemap,
    admin: template.replace('<!-- site-seo -->', '<title>ניהול | סושי ווק נהריה</title>\n    <meta name="robots" content="noindex, nofollow">'),
  };
}
