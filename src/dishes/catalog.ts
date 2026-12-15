import { buildYourOwn, combos, IMAGES, partyTrays, simpleCategories, sushiBox } from '../data/menu';
import type { MenuItem } from '../data/menu';
import { interpolate, type Translation } from '../i18n/format';
import { PROMO } from '../data/business';

export type Dish = MenuItem & { kind?: 'roll' | 'box' | 'promo'; rollType?: string; descriptionParts?: string[] };

// Only ingredients explicitly named in the existing dish descriptions. Unknown
// compositions stay unspecified; they are never inferred from a photograph.
const ingredients: Record<string, string[]> = {
  'crispy-sweet-potato': ['בטטה', 'טמפורה', 'ספייסי מיונז', 'טריאקי'],
  edamame: ['פולי סויה', 'לימון', 'מלח גס'],
  'tempura-mushrooms': ['פטריות', 'טמפורה', 'טריאקי', 'בצל ירוק', 'שומשום קלוי'],
  'crispy-cucumber-chicken': ['עוף', 'מלפפון', 'בוטנים', 'רוטב חמאת בוטנים'],
  'salmon-poke': ['טרטר סלמון', 'אבוקדו', 'בטטה', 'מלפפון', 'בצל ירוק', 'שומשום'],
  'tuna-poke': ['טרטר טונה אדומה', 'אבוקדו', 'בטטה', 'מלפפון', 'בצל ירוק', 'שומשום'],
  'pad-thai': ['אטריות אורז', 'רוטב פאד תאי', 'ביצה', 'כרוב', 'גזר', 'בצל ירוק', 'נבטים', 'לימון', 'בוטנים'],
  'smoky-noodles': ['אטריות חיטה', 'פטריות', 'כרוב', 'גזר', 'בצל ירוק'],
  'fried-rice': ['אורז אסייתי', 'פטריות', 'ביצה', 'כרוב', 'גזר', 'בצל ירוק'],
  'mushroom-noodles': ['אטריות ביצים', 'פטריות פורטובלו', 'שמפיניון', 'שיטאקי', 'סויה', 'שום', 'ג׳ינג׳ר', 'בצל ירוק'],
  'spicy-wok': ['אטריות חיטה', 'פלפלים צבעוניים', 'כרוב', 'גזר', 'בצל ירוק', 'נבטים', 'צ׳ילי אסייתי'],
  'crispy-roll': ['סלמון', 'אבוקדו', 'בטטה', 'טמפורה', 'פנקו'],
  'spicy-salmon': ['בטטה', 'אבוקדו', 'מלפפון', 'טרטר סלמון', 'עירית'],
  'dragon-roll': ['סלמון נא', 'אבוקדו', 'בטטה', 'ספייסי מיונז'],
  'rainbow-fish': ['אבוקדו', 'מלפפון', 'גזר', 'סלמון', 'טונה אדומה', 'דג לבן'],
  'sun-roll': ['סלמון בטמפורה', 'אבוקדו', 'סלמון', 'קריספי בטטה', 'שבבי טמפורה', 'בצל ירוק'],
  'spicy-tuna': ['בטטה', 'מלפפון', 'קנפיו', 'טונראשי', 'טרטר ספייסי טונה אדומה', 'בצל ירוק', 'שומשום'],
  'veggie-roll': ['בטטה', 'אבוקדו', 'מלפפון', 'קנפיו', 'שבבי טמפורה', 'קריספי בטטה', 'בצל ירוק', 'שומשום'],
  'futomaki-tempura': ['סלמון', 'אבוקדו', 'קנפיו', 'מלפפון', 'בצל ירוק', 'טמפורה'],
  'rolls-royce': ['סלמון', 'טונה אדומה', 'דג לבן', 'אבוקדו', 'עירית', 'שומשום קלוי'],
  'tiger-roll': ['אבוקדו', 'מלפפון', 'בטטה', 'סלמון צרוב', 'טריאקי לימון', 'בצל ירוק'],
};

/** Rebuilt in place by rebuildCatalog() whenever admin changes are applied to the menu data. */
export const dishes: Dish[] = [];

export function promoDescription(t: Translation = interpolate) {
  return t('מוקפץ צמחוני לבחירה ורול {0} בהרכבה עצמית. אפשר להוסיף למוקפץ עוף, בקר או סלמון בתשלום. דג ברול, מעטפות וציפויים בתוספת תשלום.', t(PROMO.rollType));
}

function buildDishes(): Dish[] {
  return [
  ...simpleCategories.flatMap((category) => category.items.map((item) => ({
    ...item,
    descriptionParts: [item.description, category.subtitle].filter((text): text is string => Boolean(text)),
    description: [item.description, category.subtitle].filter(Boolean).join('. ') || undefined,
    ingredients: item.ingredients ?? ingredients[item.id],
    // Coatings, fish and a dish's base aren't offered as removable by default.
    removableIngredients: item.removableIngredients ?? (ingredients[item.id] ?? []).filter((name) =>
      ['אבוקדו', 'בטטה', 'מלפפון', 'בצל ירוק', 'שומשום', 'שומשום קלוי', 'עירית', 'גזר', 'כרוב', 'פטריות', 'לימון', 'קנפיו', 'ביצה', 'נבטים', 'בוטנים'].includes(name)),
  }))),
  ...combos.items.map((item) => ({ ...item, description: item.bullets.join('\n') })),
  ...partyTrays.items.map((item) => ({ ...item, description: `${item.description}. ${partyTrays.intro}`, descriptionParts: [item.description ?? '', partyTrays.intro] })),
  { ...sushiBox, name: sushiBox.title, kind: 'box' },
  ...buildYourOwn.rollPrices.map((roll): Dish => ({
    id: `build-${roll.type}`, name: `${roll.type} (הרכבה אישית)`, kind: 'roll', rollType: roll.type,
    price: `דג ₪${roll.fish} · צמחוני ₪${roll.veggie}`, image: roll.image ?? IMAGES.buildYourOwnHero,
    description: [roll.description, roll.singleChoice ? 'בחרו מרכיב אחד: דג או תוספת' : `דג: 1 דג ועד ${roll.vegCountFish} תוספות. צמחוני: עד ${roll.vegCountVeggie} תוספות.`].filter(Boolean).join('. '),
  })),
  { id: PROMO.id, name: PROMO.text, price: `₪${PROMO.numericPrice}`, numericPrice: PROMO.numericPrice,
    description: promoDescription(),
    image: IMAGES.promo, kind: 'promo' },
  ];
}

export function rebuildCatalog() {
  dishes.splice(0, dishes.length, ...buildDishes());
}
rebuildCatalog();

export function getDish(id: string): Dish {
  const dish = dishes.find((item) => item.id === id);
  if (!dish) throw new Error('המנה אינה קיימת בתפריט');
  return dish;
}
