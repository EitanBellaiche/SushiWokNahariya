import { describe, expect, it } from 'vitest';
import { buildYourOwn, combos, kids, poke, specials, starters, wok } from '../data/menu';
import { getDish } from './catalog';
import { configureDish, configuredLine, defaultRoll, legacyCustomization } from './configuration';
import { restoreCart } from '../cart/state';

const price = (id: string) => getDish(id).numericPrice;

describe('December 2026 menu update', () => {
  it('stores the updated prices in the central menu data', () => {
    expect(Object.fromEntries(['kimchi', 'wings', 'edamame', 'tempura-mushrooms', 'gyoza', 'crispy-cucumber-chicken',
      'veggie-combo', 'fried-combo', 'salmon-combo', 'kids-noodles', 'kids-schnitzel', 'salmon-poke', 'tuna-poke',
      'crispy-roll', 'spicy-salmon', 'dragon-roll', 'rainbow-fish', 'sun-roll', 'spicy-tuna', 'futomaki-tempura', 'rolls-royce',
      'pad-thai', 'mushroom-noodles', 'spicy-wok'].map((id) => [id, price(id)]))).toEqual({
      kimchi: 20, wings: 33, edamame: 26, 'tempura-mushrooms': 38, gyoza: 39, 'crispy-cucumber-chicken': 43,
      'veggie-combo': 88, 'fried-combo': 84, 'salmon-combo': 119, 'kids-noodles': 46, 'kids-schnitzel': 46,
      'salmon-poke': 59, 'tuna-poke': 64, 'crispy-roll': 48, 'spicy-salmon': 56, 'dragon-roll': 49, 'rainbow-fish': 54,
      'sun-roll': 57, 'spicy-tuna': 59, 'futomaki-tempura': 52, 'rolls-royce': 62, 'pad-thai': 52, 'mushroom-noodles': 56, 'spicy-wok': 54,
    });
    // Displayed price labels must match the numeric prices used by the cart and the API.
    for (const item of [...starters.items, ...poke.items, ...wok.items, ...specials.items, ...kids.items, ...combos.items]) {
      expect(item.price).toBe(`₪${item.numericPrice}`);
    }
    expect(Object.fromEntries(buildYourOwn.rollPrices.map((r) => [r.type, [r.fish, r.veggie]]))).toEqual({
      'I/O': [44, 39], 'פוטומאקי': [47, 43], 'מאקי': [26, 23], 'סנדוויץ׳ סושי': [47, 42],
    });
  });

  it('assigns the new dishes to the right categories', () => {
    expect(starters.items.map((i) => i.id)).toEqual(expect.arrayContaining(['edamame', 'tempura-mushrooms', 'gyoza', 'crispy-cucumber-chicken']));
    expect(wok.items.map((i) => i.id)).toEqual(expect.arrayContaining(['mushroom-noodles', 'spicy-wok']));
  });

  it('keeps the wok protein choice on the new wok dishes', () => {
    expect(configureDish('mushroom-noodles', { choice: 'בקר' }).unitPrice).toBe(71);
    expect(configureDish('spicy-wok', { choice: 'צמחוני / ללא תוספת' }).unitPrice).toBe(54);
    expect(() => configureDish('spicy-wok', {})).toThrow();
  });

  describe('gyoza fillings', () => {
    it('requires exactly 4 units, allows repeats and mixes, and keeps the price at ₪39', () => {
      const mixed = configureDish('gyoza', { units: ['בקר', 'פטריות', 'בקר', 'עוף'] });
      expect(mixed.unitPrice).toBe(39);
      expect(mixed.options).toEqual(['מילוי: בקר ×2, עוף ×1, פטריות ×1']);
      expect(configureDish('gyoza', { units: ['בטטה', 'בטטה', 'בטטה', 'בטטה'] }).options).toEqual(['מילוי: בטטה ×4']);
      expect(() => configureDish('gyoza', {})).toThrow('יש לבחור מילוי לכל 4 היחידות');
      expect(() => configureDish('gyoza', { units: ['בקר', 'בקר', 'בקר'] })).toThrow();
      expect(() => configureDish('gyoza', { units: ['בקר', 'בקר', 'בקר', 'בקר', 'עוף'] })).toThrow();
      expect(() => configureDish('gyoza', { units: ['בקר', 'בקר', 'בקר', 'שרימפס'] })).toThrow();
      expect(() => configureDish('kimchi', { units: ['בקר'] })).toThrow();
    });
    it('treats the same fillings in any order as the same cart line and survives a reload', () => {
      const a = configuredLine('gyoza', { units: ['עוף', 'בקר', 'בקר', 'בטטה'] }, 1);
      const b = configuredLine('gyoza', { units: ['בקר', 'בטטה', 'עוף', 'בקר'] }, 1);
      expect(a.options).toEqual(b.options);
      const restored = restoreCart(JSON.stringify([{ ...a, lineId: 'g' }]));
      expect(restored[0]).toMatchObject({ unitPrice: 39, options: a.options, customization: { units: ['בטטה', 'בקר', 'בקר', 'עוף'] } });
    });
  });

  it('requires a raw/baked choice for the salmon combo at no extra charge', () => {
    expect(configureDish('salmon-combo', { choice: 'סלמון נא' })).toMatchObject({ unitPrice: 119, options: ['אופן הכנה: סלמון נא'] });
    expect(configureDish('salmon-combo', { choice: 'סלמון אפוי' })).toMatchObject({ unitPrice: 119, options: ['אופן הכנה: סלמון אפוי'] });
    expect(() => configureDish('salmon-combo', {})).toThrow('נא לבחור אופן הכנה');
    expect(() => configureDish('salmon-combo', { choice: 'סלמון צלוי' })).toThrow();
  });

  describe('build-your-own fish and fillings', () => {
    const io = (fish: string) => ({ roll: { ...defaultRoll('I/O'), fish, vegetables: ['אבוקדו'] } });
    it('charges +₪3 for tuna and spicy tuna exactly once', () => {
      expect(configureDish('build-I/O', io('טונה אדומה'))).toMatchObject({ unitPrice: 47, options: ['בסיס: דג', 'דג: טונה אדומה (+₪3)', 'תוספות: אבוקדו'] });
      expect(configureDish('build-I/O', io('ספייסי טונה')).unitPrice).toBe(47);
      expect(configureDish('build-I/O', io('ספייסי סלמון')).unitPrice).toBe(44);
      expect(configureDish('build-I/O', io('סלמון')).unitPrice).toBe(44);
      expect(configureDish('build-פוטומאקי', { roll: { ...defaultRoll('פוטומאקי'), fish: 'טונה אדומה', vegetables: ['אבוקדו'], wrap: 'טונה' } }).unitPrice).toBe(47 + 3 + 12);
      expect(configureDish('build-מאקי', { roll: { ...defaultRoll('מאקי'), fish: 'ספייסי טונה', vegetables: [] } }).unitPrice).toBe(29);
    });
    it('applies the same surcharge inside the promo', () => {
      const c = { wokId: 'pad-thai', protein: 'צמחוני / ללא תוספת' };
      expect(configureDish('promo-wok-roll', { ...c, roll: { ...defaultRoll('I/O'), fish: 'סלמון', vegetables: ['אבוקדו', 'מלפפון'] } }).unitPrice).toBe(69 + 5);
      expect(configureDish('promo-wok-roll', { ...c, roll: { ...defaultRoll('I/O'), fish: 'טונה אדומה', vegetables: ['אבוקדו', 'מלפפון'] } }).unitPrice).toBe(69 + 5 + 3);
    });
    it('offers tamago and shiitake within the existing limits', () => {
      expect(configureDish('build-I/O', { roll: { ...defaultRoll('I/O'), vegetables: ['טמאגו', 'שיטאקי'] } }).options).toContain('תוספות: טמאגו, שיטאקי');
      expect(() => configureDish('build-I/O', { roll: { ...defaultRoll('I/O'), vegetables: ['טמאגו', 'שיטאקי', 'אבוקדו'] } })).toThrow();
      expect(configureDish('build-מאקי', { roll: { ...defaultRoll('מאקי', 'veggie'), vegetables: ['טמאגו'] } })).toMatchObject({ unitPrice: 23, options: ['תוספת: טמאגו'] });
    });
    it('rebuilds lines saved with both the old and new filling labels', () => {
      expect(legacyCustomization({ productId: 'build-I/O', options: ['בסיס: דג', 'דג: טונה אדומה (+₪3)', 'תוספות: אבוקדו, טמאגו'] }).roll)
        .toMatchObject({ base: 'fish', fish: 'טונה אדומה', vegetables: ['אבוקדו', 'טמאגו'] });
      expect(legacyCustomization({ productId: 'build-מאקי', options: ['תוספת: טמאגו'] }).roll).toMatchObject({ base: 'veggie', vegetables: ['טמאגו'] });
      expect(legacyCustomization({ productId: 'build-מאקי', options: ['ירק: אבוקדו'] }).roll).toMatchObject({ base: 'veggie', vegetables: ['אבוקדו'] });
    });
  });
});
