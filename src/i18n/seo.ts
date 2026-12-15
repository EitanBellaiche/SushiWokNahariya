import { SCHEDULE } from '../data/hours';
import { BUSINESS } from '../data/business';
import { locales, localizedPath, type Locale } from './locale';
import { translate } from './translate';

const homeSeo = {
  he: {
    title: 'סושי ווק נהריה | סושי כשר ומשלוחים בנהריה',
    description: 'סושי כשר, רולים, מגשי סושי ומנות ווק. הזמינו משלוחי סושי בנהריה והסביבה או איסוף עצמי בטלפון או בוואטסאפ.',
    imageAlt: 'מגש סושי של סושי ווק נהריה עם לוגו המסעדה',
    locale: 'he_IL',
  },
  en: {
    title: 'Kosher Sushi Delivery in Nahariya | Sushi Wok',
    description: 'Order kosher sushi rolls, sushi platters, noodles and wok dishes from Sushi Wok Nahariya. Delivery and takeaway in Nahariya. Order by phone or WhatsApp.',
    imageAlt: 'Sushi platter and Sushi Wok Nahariya logo',
    locale: 'en_IL',
  },
  ru: {
    title: 'Доставка суши в Нагарии | Суши Вок',
    description: 'Закажите кошерные суши, роллы, сеты и лапшу вок в Нагарии. Доставка и самовывоз из Sushi Wok Nahariya. Заказ по телефону или через WhatsApp.',
    imageAlt: 'Сет суши и логотип Sushi Wok Nahariya',
    locale: 'ru_IL',
  },
};

const legalSeo = {
  '/privacy': ['מדיניות פרטיות', 'מדיניות הפרטיות של {0} — אילו פרטים נאספים בתהליך ההזמנה, לשם מה, ואיך ליצור קשר בנושא.'],
  '/terms': ['תנאי שימוש והזמנות', 'תנאי השימוש וההזמנות של {0} — איך תהליך ההזמנה דרך WhatsApp עובד ומתי הזמנה נחשבת מאושרת.'],
  '/cancellations': ['מדיניות ביטולים ושינויים', 'מדיניות הביטולים והשינויים של {0} להזמנות שנשלחות דרך האתר.'],
  '/accessibility': ['הצהרת נגישות', 'הצהרת הנגישות של {0} — מה יושם באתר וכיצד לדווח על בעיית נגישות.'],
} as const;

export type LegalPath = keyof typeof legalSeo;
export const publicPaths = ['/', ...Object.keys(legalSeo)];

export function getLegalSeo(locale: Locale, path: LegalPath) {
  const [title, description] = legalSeo[path];
  return { title: translate(locale, title), description: translate(locale, description, BUSINESS.name) };
}

export function getSeo(locale: Locale, path: string) {
  const home = homeSeo[locale];
  const canonical = BUSINESS.siteUrl + localizedPath(locale, path);
  const legal = Object.prototype.hasOwnProperty.call(legalSeo, path) ? getLegalSeo(locale, path as LegalPath) : undefined;
  const alternates = [...locales, 'x-default' as const].map((language) => ({
    language,
    url: BUSINESS.siteUrl + localizedPath(language === 'x-default' ? 'he' : language, path),
  }));

  return {
    ...home,
    ...(legal && { title: `${legal.title} | ${BUSINESS.name}`, description: legal.description }),
    canonical,
    alternates,
    type: path === '/' ? 'restaurant.menu' : 'website',
  };
}

const daysOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]!));

export function renderSeo(locale: Locale, path: string) {
  const seo = getSeo(locale, path);
  const image = BUSINESS.siteUrl + '/og-image.jpg';
  const meta = (attribute: 'name' | 'property', key: string, value: string) =>
    `<meta data-site-seo ${attribute}="${key}" content="${escapeHtml(value)}">`;
  const citySuffix = `, ${BUSINESS.city}`;
  const street = BUSINESS.address.endsWith(citySuffix) ? BUSINESS.address.slice(0, -citySuffix.length) : BUSINESS.address;
  const openingHoursSpecification = SCHEDULE.week.flatMap(({ closed, open, close }, day) => (
    closed || open === 'shabbat' ? [] : [{ '@type': 'OpeningHoursSpecification', dayOfWeek: daysOfWeek[day], opens: open, closes: close }]
  ));
  const restaurant = {
    '@context': 'https://schema.org',
    '@type': 'Restaurant',
    '@id': BUSINESS.siteUrl + '/#restaurant',
    name: translate(locale, BUSINESS.nameHe),
    alternateName: BUSINESS.name,
    url: seo.canonical,
    logo: BUSINESS.siteUrl + '/logo.png',
    image,
    telephone: BUSINESS.phone,
    servesCuisine: ['Sushi', 'Asian', 'Japanese'],
    priceRange: '₪₪',
    address: {
      '@type': 'PostalAddress',
      streetAddress: translate(locale, street),
      addressLocality: translate(locale, BUSINESS.city),
      addressCountry: 'IL',
    },
    openingHoursSpecification,
    menu: seo.canonical + '#menu-top',
    acceptsReservations: false,
  };

  return [
    `<title data-site-seo>${escapeHtml(seo.title)}</title>`,
    meta('name', 'description', seo.description),
    `<link data-site-seo rel="canonical" href="${seo.canonical}">`,
    ...seo.alternates.map(({ language, url }) => `<link data-site-seo rel="alternate" hreflang="${language}" href="${url}">`),
    meta('property', 'og:type', seo.type),
    meta('property', 'og:site_name', BUSINESS.name),
    meta('property', 'og:title', seo.title),
    meta('property', 'og:description', seo.description),
    meta('property', 'og:url', seo.canonical),
    meta('property', 'og:locale', seo.locale),
    meta('property', 'og:image', image),
    meta('property', 'og:image:width', '1200'),
    meta('property', 'og:image:height', '630'),
    meta('property', 'og:image:alt', seo.imageAlt),
    meta('name', 'twitter:card', 'summary_large_image'),
    meta('name', 'twitter:title', seo.title),
    meta('name', 'twitter:description', seo.description),
    meta('name', 'twitter:image', image),
    meta('name', 'twitter:image:alt', seo.imageAlt),
    ...(path === '/' ? [`<script data-site-seo type="application/ld+json">${JSON.stringify(restaurant).replace(/</g, '\\u003c')}</script>`] : []),
  ].join('\n    ');
}
