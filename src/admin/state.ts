/**
 * Admin overrides on top of the menu that stays in code.
 *
 * The code (src/data/*) is the default. The admin page saves only an
 * `AdminState` (hours, pause, business settings and per-dish changes), stored
 * in the Durable Object. `applyAdminState` resets the shared menu/business
 * objects to their code defaults and applies the overrides in place, so every
 * existing consumer — the menu UI, cart pricing and the order API — sees the
 * same effective menu. The server calls it synchronously right before pricing
 * an order, so concurrent requests cannot interleave between apply and use.
 */
import { buildYourOwn, combos, IMAGES, partyTrays, simpleCategories, sushiBox } from '../data/menu';
import type { ComboItem, MenuAddon, MenuItem, RollPrice } from '../data/menu';
import { BUSINESS, PROMO, SITE_NOTICE } from '../data/business';
import { DEFAULT_WEEK, SCHEDULE } from '../data/hours';
import type { DayHours } from '../data/hours';
import { DELIVERY_SETTINGS } from '../cart/delivery';
import { rebuildCatalog } from '../dishes/catalog';

export type ItemOverride = { hidden?: boolean; price?: number; name?: string; description?: string; disabledOptions?: string[] };
export type RollOverride = { hidden?: boolean; fish?: number; veggie?: number };
export type BusinessSettings = {
  address: string;
  /** Display format, e.g. "052-8205470". WhatsApp ordering keeps its own fixed number. */
  phone: string;
  deliveryFee: number;
  minOrder: number;
  /** Estimated time in minutes, e.g. "50–70". */
  estimate: string;
  deliveryEnabled: boolean;
  pickupEnabled: boolean;
  /** Notice shown at the top of the site; empty = hidden. */
  announcement: string;
};
export type AdminState = {
  hours: DayHours[];
  ordersPaused: boolean;
  /** Extra message shown to customers while the restaurant is closed or paused. */
  closedMessage: string;
  /** Only dishes the admin changed; keyed by dish id. */
  items: Record<string, ItemOverride>;
  /** Build-your-own roll types, keyed by type (e.g. "I/O"). */
  rolls: Record<string, RollOverride>;
  /** Build-your-own ingredients turned off, as "veg:…", "fish:…", "wrap:…" or "coating:…". */
  disabledRollOptions: string[];
  business: BusinessSettings;
};

// ---------------------------------------------------------------------------
// Code defaults, captured before any override is applied.
// ---------------------------------------------------------------------------
const pristine = {
  categories: simpleCategories.map((category) => structuredClone(category.items)),
  combos: structuredClone(combos.items),
  trays: structuredClone(partyTrays.items),
  sushiBoxPrice: sushiBox.numericPrice,
  promoPrice: PROMO.numericPrice,
  rolls: structuredClone(buildYourOwn.rollPrices),
  vegetables: [...buildYourOwn.vegetables],
  fish: structuredClone(buildYourOwn.fish),
  wraps: structuredClone(buildYourOwn.wraps),
  coatings: structuredClone(buildYourOwn.coatings),
  address: BUSINESS.address,
  phone: BUSINESS.phoneDisplay,
  delivery: { ...DELIVERY_SETTINGS },
};

export function defaultAdminState(): AdminState {
  return {
    hours: DEFAULT_WEEK.map((day) => ({ ...day })),
    ordersPaused: false,
    closedMessage: '',
    items: {},
    rolls: {},
    disabledRollOptions: [],
    business: {
      address: pristine.address,
      phone: pristine.phone,
      deliveryFee: pristine.delivery.nahariyaFee,
      minOrder: pristine.delivery.minOrder,
      estimate: pristine.delivery.estimate,
      deliveryEnabled: pristine.delivery.deliveryEnabled,
      pickupEnabled: pristine.delivery.pickupEnabled,
      announcement: '',
    },
  };
}

// ---------------------------------------------------------------------------
// What the admin can edit (used by validation and by the admin page).
// ---------------------------------------------------------------------------
export type AdminDish = {
  id: string;
  name: string;
  description: string;
  price: number;
  image?: string;
  /** Options that can be switched off (choices, sides, drinks, fillings). */
  options: string[];
  /** Required choices: at least one option must stay on. */
  requiredOptionGroups: string[][];
  hideable: boolean;
  /** Combos keep their description as one line per component. */
  multilineDescription?: boolean;
};
export type AdminGroup = { id: string; title: string; dishes: AdminDish[] };

function itemOptionGroups(item: MenuItem): string[][] {
  return [
    item.addonChoices?.map((a) => a.name),
    item.sideChoices,
    item.drinkChoices,
    item.unitChoices?.options,
  ].filter((group): group is string[] => Boolean(group?.length));
}

function toAdminDish(item: MenuItem | ComboItem, extra: Partial<AdminDish> = {}): AdminDish {
  // Combos share the addonChoices field with regular dishes.
  const groups = itemOptionGroups(item as MenuItem);
  return {
    id: item.id,
    name: item.name,
    description: 'bullets' in item ? item.bullets.join('\n') : item.description ?? '',
    price: item.numericPrice ?? 0,
    image: item.image,
    options: groups.flat(),
    requiredOptionGroups: groups,
    hideable: true,
    ...extra,
  };
}

/** Code-default dishes grouped like the menu, for the admin page. */
export function adminCatalog(): AdminGroup[] {
  return [
    ...simpleCategories.map((category, index) => ({ id: category.id, title: category.title, dishes: pristine.categories[index].map((item) => toAdminDish(item)) })),
    { id: combos.id, title: combos.title, dishes: pristine.combos.map((item) => toAdminDish(item, { multilineDescription: true })) },
    { id: partyTrays.id, title: partyTrays.title, dishes: pristine.trays.map((item) => toAdminDish(item)) },
    { id: 'specials-other', title: 'Sushi Box ומבצע', dishes: [
      { id: sushiBox.id, name: sushiBox.title, description: sushiBox.description, price: pristine.sushiBoxPrice, image: sushiBox.image, options: [], requiredOptionGroups: [], hideable: false },
      { id: PROMO.id, name: PROMO.text, description: '', price: pristine.promoPrice, image: IMAGES.promo, options: [], requiredOptionGroups: [], hideable: false },
    ] },
  ];
}

export function adminRollCatalog() {
  return {
    rolls: pristine.rolls.map((roll) => ({ type: roll.type, image: roll.image, fish: roll.fish, veggie: roll.veggie })),
    options: [
      { title: 'תוספות', prefix: 'veg', names: pristine.vegetables },
      { title: 'דגים', prefix: 'fish', names: pristine.fish.map((f) => f.name) },
      { title: 'מעטפות', prefix: 'wrap', names: pristine.wraps.map((w) => w.name) },
      { title: 'ציפויים', prefix: 'coating', names: pristine.coatings.map((c) => c.name) },
    ],
  };
}

// ---------------------------------------------------------------------------
// Validation (strict for admin saves; lenient for stored state, so a dish
// removed from code later never breaks the live site).
// ---------------------------------------------------------------------------
function fail(message: string): never {
  throw new Error(message);
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === 'object' && !Array.isArray(value);
}
function str(value: unknown, max: number, label: string, required = false): string {
  if (typeof value !== 'string' || value.length > max) fail(`${label} לא תקין`);
  const trimmed = value.trim();
  if (required && !trimmed) fail(`יש למלא ${label}`);
  return trimmed;
}
function money(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 10000) fail(`${label} חייב להיות מספר שלם בין 0 ל-10000`);
  return value;
}
function bool(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') fail(`${label} לא תקין`);
  return value;
}
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAY_NAMES = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];

function validateHours(value: unknown): DayHours[] {
  if (!Array.isArray(value) || value.length !== 7) fail('שעות פעילות לא תקינות');
  return value.map((day, index) => {
    if (!isRecord(day)) fail('שעות פעילות לא תקינות');
    const closed = bool(day.closed, 'סימון יום סגור');
    const open = day.open === 'shabbat' && index === 6 ? 'shabbat' : String(day.open);
    const close = String(day.close);
    if ((open !== 'shabbat' && !TIME.test(open)) || !TIME.test(close)) fail(`שעה לא תקינה ביום ${DAY_NAMES[index]}`);
    if (!closed && open !== 'shabbat' && open >= close) fail(`ביום ${DAY_NAMES[index]} שעת הסגירה חייבת להיות אחרי שעת הפתיחה`);
    return { closed, open, close };
  });
}

export function validateAdminState(input: unknown, lenient = false): AdminState {
  if (!isRecord(input)) fail('נתונים לא תקינים');
  const catalog = new Map(adminCatalog().flatMap((group) => group.dishes).map((dish) => [dish.id, dish]));
  const items: Record<string, ItemOverride> = {};
  if (!isRecord(input.items)) fail('נתוני תפריט לא תקינים');
  for (const [id, raw] of Object.entries(input.items)) {
    const dish = catalog.get(id);
    if (!dish) { if (lenient) continue; fail('מנה לא מוכרת'); }
    if (!isRecord(raw)) fail('נתוני מנה לא תקינים');
    const override: ItemOverride = {};
    if (raw.hidden !== undefined && bool(raw.hidden, 'הסתרה')) {
      if (!dish.hideable) fail(`לא ניתן להסתיר את ${dish.name}`);
      override.hidden = true;
    }
    // An explicit override at the former bundle price must not mask the new default in stored state.
    const obsoletePromoPrice = lenient && id === PROMO.id && raw.price === 69;
    if (!obsoletePromoPrice && raw.price !== undefined && raw.price !== dish.price) override.price = money(raw.price, `מחיר ${dish.name}`);
    if (raw.name !== undefined) {
      const name = str(raw.name, 120, 'שם המנה', true);
      if (name !== dish.name) override.name = name;
    }
    if (raw.description !== undefined) {
      const description = str(raw.description, 800, 'תיאור המנה');
      if (description !== dish.description) override.description = description;
    }
    if (raw.disabledOptions !== undefined) {
      if (!Array.isArray(raw.disabledOptions) || !raw.disabledOptions.every((o) => typeof o === 'string')) fail('אפשרויות לא תקינות');
      const disabled = [...new Set(raw.disabledOptions as string[])].filter((o) => dish.options.includes(o) || (!lenient && fail('אפשרות לא מוכרת')));
      for (const group of dish.requiredOptionGroups) {
        if (group.every((o) => disabled.includes(o))) fail(`ב${dish.name} חייבת להישאר לפחות אפשרות אחת פעילה מכל בחירה`);
      }
      if (disabled.length) override.disabledOptions = disabled.sort();
    }
    if (Object.keys(override).length) items[id] = override;
  }

  const rollCatalog = adminRollCatalog();
  const rolls: Record<string, RollOverride> = {};
  if (!isRecord(input.rolls)) fail('נתוני רולים לא תקינים');
  for (const [type, raw] of Object.entries(input.rolls)) {
    const roll = rollCatalog.rolls.find((r) => r.type === type);
    if (!roll) { if (lenient) continue; fail('סוג רול לא מוכר'); }
    if (!isRecord(raw)) fail('נתוני רול לא תקינים');
    const override: RollOverride = {};
    if (raw.hidden !== undefined && bool(raw.hidden, 'הסתרה')) override.hidden = true;
    if (raw.fish !== undefined && raw.fish !== roll.fish) override.fish = money(raw.fish, `מחיר ${type} דג`);
    if (raw.veggie !== undefined && raw.veggie !== roll.veggie) override.veggie = money(raw.veggie, `מחיר ${type} צמחוני`);
    if (Object.keys(override).length) rolls[type] = override;
  }
  if (rollCatalog.rolls.every((r) => rolls[r.type]?.hidden)) fail('חייב להישאר לפחות סוג רול אחד בהרכבה עצמית');

  if (!Array.isArray(input.disabledRollOptions) || !input.disabledRollOptions.every((o) => typeof o === 'string')) fail('רכיבי רולים לא תקינים');
  const known = rollCatalog.options.flatMap((group) => group.names.map((name) => `${group.prefix}:${name}`));
  const disabledRollOptions = [...new Set(input.disabledRollOptions as string[])].filter((o) => known.includes(o) || (!lenient && fail('רכיב לא מוכר'))).sort();
  for (const group of rollCatalog.options.filter((g) => g.prefix === 'veg' || g.prefix === 'fish')) {
    if (group.names.every((name) => disabledRollOptions.includes(`${group.prefix}:${name}`))) fail(`חייב להישאר לפחות פריט אחד ברשימת ה${group.title}`);
  }

  if (!isRecord(input.business)) fail('הגדרות עסק לא תקינות');
  const b = input.business;
  const phone = str(b.phone, 20, 'מספר הטלפון', true);
  if (!/^0\d{1,2}-?\d{7}$/.test(phone)) fail('מספר הטלפון לא תקין (לדוגמה 052-8205470)');
  const estimate = str(b.estimate, 20, 'זמן ההכנה', true);
  if (!/^\d{1,3}(\s*[–-]\s*\d{1,3})?$/.test(estimate)) fail('זמן ההכנה צריך להיות בדקות, לדוגמה 50–70');
  const business: BusinessSettings = {
    address: str(b.address, 150, 'כתובת', true),
    phone,
    deliveryFee: money(b.deliveryFee, 'מחיר משלוח'),
    minOrder: money(b.minOrder, 'מינימום להזמנה'),
    estimate: estimate.replace(/\s*[–-]\s*/, '–'),
    deliveryEnabled: bool(b.deliveryEnabled, 'משלוחים'),
    pickupEnabled: bool(b.pickupEnabled, 'איסוף עצמי'),
    announcement: str(b.announcement, 300, 'הודעה באתר'),
  };
  if (!business.deliveryEnabled && !business.pickupEnabled) fail('יש להשאיר פעיל לפחות משלוח או איסוף עצמי');

  return {
    hours: validateHours(input.hours),
    ordersPaused: bool(input.ordersPaused, 'עצירת הזמנות'),
    closedMessage: str(input.closedMessage, 300, 'הודעה ללקוחות'),
    items,
    rolls,
    disabledRollOptions,
    business,
  };
}

/** Stored state is re-validated leniently; anything unusable falls back to the code defaults. */
export function resolveStoredState(stored: unknown): AdminState {
  if (stored == null) return defaultAdminState();
  try {
    return validateAdminState({ ...defaultAdminState(), ...(stored as object) }, true);
  } catch {
    return defaultAdminState();
  }
}

// ---------------------------------------------------------------------------
// Apply
// ---------------------------------------------------------------------------
function applyItem<T extends MenuItem | ComboItem>(source: T, override: ItemOverride | undefined): T | null {
  if (override?.hidden) return null;
  const item = structuredClone(source);
  if (!override) return item;
  if (override.name) item.name = override.name;
  if (override.description !== undefined) {
    if ('bullets' in item) item.bullets = override.description.split('\n').map((l) => l.trim()).filter(Boolean);
    else (item as MenuItem).description = override.description || undefined;
  }
  if (override.price !== undefined) {
    item.numericPrice = override.price;
    item.price = `₪${override.price}`;
  }
  const off = override.disabledOptions ?? [];
  if (off.length) {
    const menuItem = item as MenuItem;
    if (menuItem.addonChoices) menuItem.addonChoices = menuItem.addonChoices.filter((a) => !off.includes(a.name));
    if (menuItem.sideChoices) menuItem.sideChoices = menuItem.sideChoices.filter((s) => !off.includes(s));
    if (menuItem.drinkChoices) menuItem.drinkChoices = menuItem.drinkChoices.filter((d) => !off.includes(d));
    if (menuItem.unitChoices) menuItem.unitChoices = { ...menuItem.unitChoices, options: menuItem.unitChoices.options.filter((o) => !off.includes(o)) };
  }
  return item;
}

function replaceAll<T>(target: T[], values: T[]) {
  target.splice(0, target.length, ...values);
}

function phoneToInternational(display: string): string {
  const digits = display.replace(/\D/g, '');
  return `+972${digits.replace(/^0/, '')}`;
}

/** Resets shared menu/business objects to the code defaults, then applies `state`. Synchronous by design. */
export function applyAdminState(state: AdminState) {
  simpleCategories.forEach((category, index) => {
    replaceAll(category.items, pristine.categories[index].map((item) => applyItem(item, state.items[item.id])).filter((i): i is MenuItem => Boolean(i)));
  });
  replaceAll(combos.items, pristine.combos.map((item) => applyItem(item, state.items[item.id])).filter((i): i is ComboItem => Boolean(i)));
  replaceAll(partyTrays.items, pristine.trays.map((item) => applyItem(item, state.items[item.id])).filter((i): i is MenuItem => Boolean(i)));

  const boxPrice = state.items[sushiBox.id]?.price ?? pristine.sushiBoxPrice;
  sushiBox.numericPrice = boxPrice;
  sushiBox.price = `₪${boxPrice}`;
  PROMO.numericPrice = state.items[PROMO.id]?.price ?? pristine.promoPrice;

  replaceAll<RollPrice>(buildYourOwn.rollPrices, pristine.rolls.filter((roll) => !state.rolls[roll.type]?.hidden).map((roll) => ({
    ...roll, fish: state.rolls[roll.type]?.fish ?? roll.fish, veggie: state.rolls[roll.type]?.veggie ?? roll.veggie,
  })));
  const off = new Set(state.disabledRollOptions);
  replaceAll(buildYourOwn.vegetables, pristine.vegetables.filter((name) => !off.has(`veg:${name}`)));
  replaceAll<MenuAddon>(buildYourOwn.fish, pristine.fish.filter((f) => !off.has(`fish:${f.name}`)).map((f) => ({ ...f })));
  replaceAll(buildYourOwn.wraps, pristine.wraps.filter((w) => !off.has(`wrap:${w.name}`)).map((w) => ({ ...w })));
  replaceAll(buildYourOwn.coatings, pristine.coatings.filter((c) => !off.has(`coating:${c.name}`)).map((c) => ({ ...c })));

  BUSINESS.address = state.business.address;
  BUSINESS.phoneDisplay = state.business.phone;
  BUSINESS.phone = phoneToInternational(state.business.phone);
  Object.assign(DELIVERY_SETTINGS, {
    nahariyaFee: state.business.deliveryFee,
    minOrder: state.business.minOrder,
    estimate: state.business.estimate,
    deliveryEnabled: state.business.deliveryEnabled,
    pickupEnabled: state.business.pickupEnabled,
  });
  SITE_NOTICE.text = state.business.announcement;
  applyScheduleState(state);
  rebuildCatalog();
}

/** Hours and pause only — used by the periodic refresh on open pages. */
export function applyScheduleState(state: Pick<AdminState, 'hours' | 'ordersPaused' | 'closedMessage'>) {
  SCHEDULE.week = state.hours.map((day) => ({ ...day }));
  SCHEDULE.ordersPaused = state.ordersPaused;
  SCHEDULE.closedMessage = state.closedMessage;
}
