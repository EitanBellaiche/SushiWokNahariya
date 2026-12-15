import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { configuredLine, defaultRoll } from '../src/dishes/configuration';
import { buildOrderWhatsAppLink } from '../src/cart/whatsapp';
import { sauces } from '../src/data/menu';
import { prepareOrder } from './orders';
import { handleRequest } from './handler';

const openTime = new Date('2026-11-08T10:00:00Z');
function payload() {
  return {
    requestId: crypto.randomUUID(),
    items: [{ ...configuredLine('pad-thai', { choice: 'עוף', removedIngredients: ['בצל ירוק'] }, 2, 'בלי חריף, לחתוך ל-10 יחידות'), lineId: 'line-1' }],
    customer: { name: 'לקוח בדיקה', phone: '0501234567', fulfillment: 'delivery', address: 'הרצל 65', deliveryZone: 'nahariya', paymentMethod: 'credit' },
    expectedSubtotal: 124,
  };
}
function request(body: unknown, extra: Record<string, string> = {}) {
  return new Request('http://localhost/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json', ...extra }, body: JSON.stringify(body) });
}

describe('server price validation and the restaurant order', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(openTime); });
  afterEach(() => vi.useRealTimers());
  it('recalculates untrusted names, options, prices and delivery totals and keeps kitchen notes', () => {
    const input = payload();
    input.items[0].unitPrice = 1;
    input.items[0].name = 'שם מזויף';
    input.items[0].options = ['מחיר מזויף'];
    const order = prepareOrder(input, openTime, 'SW-test');
    expect(order.subtotal).toBe(124);
    expect(order.deliveryFee).toBe(20);
    expect(order.total).toBe(144);
    expect(order.items[0]).toMatchObject({ name: 'פאד תאי', unitPrice: 62, options: ['תוספת: עוף (+₪10)', 'ללא בצל ירוק'], notes: 'בלי חריף, לחתוך ל-10 יחידות' });
    const stored = JSON.parse(JSON.stringify(order));
    const message = new URL(buildOrderWhatsAppLink(stored)).searchParams.get('text');
    expect(message).toContain('ללא בצל ירוק');
    expect(message).toContain('בקשות מיוחדות למנה: בלי חריף, לחתוך ל-10 יחידות');
    expect(message).toContain('₪62 × 2 = ₪124');
    expect(message).toContain('סה״כ לתשלום: ₪144');
    expect(message).toContain('*אמצעי תשלום:* אשראי');
  });
  it('requires a known payment method', () => {
    const input = payload();
    expect(() => prepareOrder({ ...input, customer: { ...input.customer, paymentMethod: undefined } }, openTime)).toThrow('נא לבחור אמצעי תשלום');
    expect(() => prepareOrder({ ...input, customer: { ...input.customer, paymentMethod: 'toString' } }, openTime)).toThrow('נא לבחור אמצעי תשלום');
  });
  it('rejects a forged subtotal, unknown product, invalid extras and missing required choices', async () => {
    const inputs: unknown[] = [
      { ...payload(), expectedSubtotal: 1 },
      { ...payload(), items: [{ ...payload().items[0], productId: 'missing' }] },
      { ...payload(), items: [{ ...payload().items[0], customization: { choice: 'עוף', addons: ['fake'] } }] },
      { ...payload(), items: [{ ...payload().items[0], customization: {} }] },
      { ...payload(), items: [{ ...payload().items[0], quantity: -1 }] },
    ];
    for (const input of inputs) expect((await handleRequest(request(input))).status).toBe(400);
  });
  it('does not trust missing structured choices or unknown fields even when option text looks valid', () => {
    const input = payload();
    const bad = { ...input.items[0], customization: undefined };
    expect(() => prepareOrder({ ...input, items: [bad] }, openTime)).toThrow();
    expect(() => prepareOrder({ ...input, items: [{ ...bad, customization: { choice: 'עוף', unitPrice: 0 } }] }, openTime)).toThrow();
  });
  it('rejects ordering outside opening hours and does not clear/rewrite submitted inputs', async () => {
    vi.setSystemTime(new Date('2026-11-06T10:00:00Z'));
    const input = payload();
    const before = JSON.stringify(input);
    expect((await handleRequest(request(input))).status).toBe(400);
    expect(JSON.stringify(input)).toBe(before);
  });
  it('does not create a duplicate order on retries', async () => {
    const input = payload();
    const first = await (await handleRequest(request(input))).json();
    const second = await (await handleRequest(request(input))).json();
    expect(first.orderNumber).toMatch(/^\d{3,}$/);
    expect(first.orderId).toMatch(/^[0-9a-f-]{36}$/);
    expect(second).toEqual(first);
    expect((await handleRequest(request({ ...input, expectedSubtotal: 1 }))).status).toBe(400);
  });
  it('ignores former roll sauce selections when pricing and summarizing an order', async () => {
    const input = {
      ...payload(), expectedSubtotal: 96,
      items: [{ productId: 'crispy-roll', lineId: 'line-1', quantity: 2,
        customization: { rollSauces: [sauces.items.slice(0, 4).map((sauce) => sauce.id)] },
        unitPrice: 50, options: ['רטבים: סויה'] }],
    };
    const response = await handleRequest(request(input));
    expect(response.status).toBe(200);
    const order = await response.json();
    expect(order.subtotal).toBe(96);
    expect(order.items[0]).toMatchObject({ unitPrice: 48, options: [], customization: {} });
    expect(order.items[0].customization).not.toHaveProperty('rollSauces');
    expect(new URL(buildOrderWhatsAppLink(order)).searchParams.get('text')).not.toContain('רטבים');
    expect(() => prepareOrder({ ...input, expectedSubtotal: 100 }, openTime)).toThrow('מחיר ההזמנה השתנה');
  });
  it('accepts rolls, combos and separate sauce items in the same order', async () => {
    const input = {
      ...payload(), expectedSubtotal: 150,
      items: [
        { productId: 'tiger-roll', lineId: 'tiger', quantity: 1, customization: {} },
        { productId: 'classic-combo', lineId: 'classic', quantity: 1, customization: {} },
        { productId: 'sauce-soy', lineId: 'soy', quantity: 1, customization: {} },
      ],
    };
    const response = await handleRequest(request(input));
    expect(response.status).toBe(200);
    const order = await response.json();
    expect(order.items).toMatchObject([
      { productId: 'tiger-roll', unitPrice: 52, options: [] },
      { productId: 'classic-combo', unitPrice: 96, options: [] },
      { productId: 'sauce-soy', unitPrice: 2, options: [] },
    ]);
    expect(order.subtotal).toBe(150);
    const message = new URL(buildOrderWhatsAppLink(order)).searchParams.get('text');
    expect(message).toContain('טייגר רול');
    expect(message).toContain('קומבנציית הקלאסית (24 יח׳)');
    expect(message).toContain('סויה');
  });
  it('validates all existing special flows together without losing selections', () => {
    const lines = [
      configuredLine('build-I/O', { roll: { ...defaultRoll('I/O'), vegetables: ['אבוקדו'], wrap: 'סלמון נא' } }, 1, 'רול ראשון'),
      configuredLine('sushibox', { rollIds: ['crispy-roll', 'spicy-salmon', 'dragon-roll', 'rainbow-fish', 'sun-roll'] }, 1),
      configuredLine('promo-wok-roll', { wokId: 'fried-rice', protein: 'עוף', roll: { ...defaultRoll('I/O', 'veggie'), vegetables: ['אבוקדו', 'מלפפון', 'בטטה'] } }, 1, 'מבצע'),
      configuredLine('kids-schnitzel', { drink: 'ענבים', side: 'צ׳יפס' }, 1),
    ].map((item, index) => ({ ...item, lineId: `l-${index}` }));
    const order = prepareOrder({ ...payload(), items: lines, expectedSubtotal: 438 }, openTime);
    expect(order.items.map((item) => item.unitPrice)).toEqual([54, 249, 89, 46]);
    expect(order.items[0].customization?.roll?.wrap).toBe('סלמון נא');
    expect(order.items[2].notes).toBe('מבצע');
  });
  it('validates the updated bundle subtotal and WhatsApp amount for pickup', () => {
    const requested = {
      ...payload(),
      customer: { ...payload().customer, fulfillment: 'pickup' },
      items: [{ productId: 'promo-wok-roll', lineId: 'promo', quantity: 1, unitPrice: 69, customization: {
        wokId: 'pad-thai', protein: 'צמחוני / ללא תוספת',
        roll: { ...defaultRoll('I/O', 'veggie'), vegetables: ['אבוקדו', 'מלפפון', 'בטטה'] },
      } }],
    };
    expect(() => prepareOrder({ ...requested, expectedSubtotal: 69 }, openTime)).toThrow('מחיר ההזמנה השתנה');
    const order = prepareOrder({ ...requested, expectedSubtotal: 79 }, openTime);
    expect(order.total).toBe(79);
    const message = new URL(buildOrderWhatsAppLink(order)).searchParams.get('text');
    expect(message).toContain('*מחיר: ₪79*');
    expect(message).toContain('*סה״כ לתשלום: ₪79*');
  });
  it('prices the new menu options on the server from the catalog, ignoring client prices', () => {
    const lines = [
      configuredLine('gyoza', { units: ['בקר', 'עוף', 'עוף', 'פטריות'] }, 2, 'רוטב בצד'),
      configuredLine('salmon-combo', { choice: 'סלמון אפוי' }, 1),
      configuredLine('build-I/O', { roll: { ...defaultRoll('I/O'), fish: 'ספייסי טונה', vegetables: ['טמאגו', 'שיטאקי'] } }, 1),
    ].map((item, index) => ({ ...item, lineId: `n-${index}`, unitPrice: 1 }));
    const order = prepareOrder({ ...payload(), items: lines, expectedSubtotal: 39 * 2 + 119 + 47 }, openTime);
    expect(order.items.map((item) => item.unitPrice)).toEqual([39, 119, 47]);
    expect(order.items[0].options).toEqual(['מילוי: בקר ×1, עוף ×2, פטריות ×1']);
    expect(order.items[1].options).toEqual(['אופן הכנה: סלמון אפוי']);
    expect(order.items[2].options).toEqual(['בסיס: דג', 'דג: ספייסי טונה (+₪3)', 'תוספות: טמאגו, שיטאקי']);
    const message = new URL(buildOrderWhatsAppLink(order)).searchParams.get('text')!;
    expect(message).toContain('• מילוי: בקר ×1, עוף ×2, פטריות ×1');
    expect(message).toContain('• אופן הכנה: סלמון אפוי');
    expect(message).toContain('*מחיר: ₪47*');
    // A gyoza line with only 3 fillings and a combo without a preparation choice are rejected.
    expect(() => prepareOrder({ ...payload(), items: [{ ...lines[0], customization: { units: ['בקר', 'עוף', 'עוף'] } }], expectedSubtotal: 78 }, openTime)).toThrow();
    expect(() => prepareOrder({ ...payload(), items: [{ ...lines[1], customization: {} }], expectedSubtotal: 119 }, openTime)).toThrow();
  });
  it('issues a unique order number per order, including concurrent submissions', async () => {
    const responses = await Promise.all(Array.from({ length: 50 }, () => handleRequest(request(payload()))));
    const numbers = await Promise.all(responses.map(async (response) => (await response.json()).orderNumber as string));
    expect(new Set(numbers).size).toBe(50);
    const sorted = numbers.map(Number).sort((a, b) => a - b);
    expect(sorted[sorted.length - 1] - sorted[0]).toBe(49);
  });
  it('shows the restaurant the same order number the customer received, unchanged after storage', async () => {
    const order = await (await handleRequest(request(payload()))).json();
    // The browser keeps the order snapshot in localStorage; a reload parses that same JSON.
    const reloaded = JSON.parse(JSON.stringify(order));
    const message = new URL(buildOrderWhatsAppLink(reloaded)).searchParams.get('text')!;
    expect(message).toContain(`*הזמנה #${order.orderNumber}*`);
    expect(message).toContain(`*מספר הזמנה: ${order.orderNumber}*`);
  });
  it('keeps unknown delivery fees pending and requires an explicit delivery zone', () => {
    const input = payload();
    expect(prepareOrder({ ...input, customer: { ...input.customer, deliveryZone: 'other' } }, openTime).total).toBe(124);
    expect(() => prepareOrder({ ...input, customer: { ...input.customer, deliveryZone: undefined } }, openTime)).toThrow();
  });
  it('rejects malformed requests, wrong methods, cross-origin calls and oversized bodies', async () => {
    expect((await handleRequest(new Request('http://localhost/api/orders'))).status).toBe(405);
    expect((await handleRequest(request(payload(), { origin: 'https://other.example' }))).status).toBe(403);
    expect((await handleRequest(new Request('http://localhost/api/orders', { method: 'POST', body: '{}' }))).status).toBe(415);
    expect((await handleRequest(new Request('http://localhost/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' }))).status).toBe(400);
    expect((await handleRequest(request({ huge: 'x'.repeat(100_000) }))).status).toBe(413);
  });
});
