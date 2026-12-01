import type { FulfillmentType } from './types';

/**
 * Single source of truth for delivery pricing. The business only has a fixed
 * rate for deliveries inside Nahariya — everywhere else varies by distance
 * and is confirmed by the business directly, so we deliberately never invent
 * a number for it here.
 */
export type DeliveryZone = 'nahariya' | 'other';

/** Code defaults; the admin page can change them (src/admin/state.ts updates this object in place). */
export const DELIVERY_SETTINGS = {
  nahariyaFee: 20,
  /** Minimum items subtotal (₪) for any order; 0 = no minimum. */
  minOrder: 0,
  deliveryEnabled: true,
  pickupEnabled: true,
  /** Minutes range shown to customers, e.g. "50–70". */
  estimate: '50–70',
};

export const DELIVERY_ZONE_LABELS: Record<DeliveryZone, string> = {
  nahariya: 'נהריה (משלוח בתוך העיר)',
  other: 'עיר אחרת',
};

/** ₪ fee to add to the order total. 0 for pickup, and 0 for a zone whose price isn't fixed yet — see isDeliveryFeePending. */
export function getDeliveryFee(fulfillment: FulfillmentType, zone?: DeliveryZone): number {
  if (fulfillment !== 'delivery') return 0;
  return zone === 'nahariya' ? DELIVERY_SETTINGS.nahariyaFee : 0;
}

/** True when the order is a delivery whose fee is not yet known and must be confirmed with the customer. */
export function isDeliveryFeePending(fulfillment: FulfillmentType, zone?: DeliveryZone): boolean {
  return fulfillment === 'delivery' && zone !== 'nahariya';
}

/** Single source of truth for the estimated delivery time copy — shown on the menu and in the cart, per the client's exact wording. */
export const DELIVERY_TIME_ESTIMATE = {
  get headline() { return `זמן משלוח משוער: ${DELIVERY_SETTINGS.estimate} דקות`; },
  detail: 'הזמן עשוי להשתנות בהתאם לעומס ולמרחק, ולעיתים ההזמנה תגיע מוקדם יותר.',
};
