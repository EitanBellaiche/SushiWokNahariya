import React from 'react';
import type { CartLine, CheckoutStep, CustomerDetails, OrderSnapshot } from './types';
import { addCartLine, replaceCartLine, restoreCart } from './state';
import type { AddLineInput } from './state';
import { MAX_QUANTITY } from '../dishes/configuration';
import { useStoreStatus } from '../hooks/useStoreStatus';

const CART_KEY = 'sushiwok:cart:v1';
const LAST_ORDER_KEY = 'sushiwok:lastOrder:v1';
/** Set while the confirmation screen is showing, so a refresh re-displays the same order instead of creating another. */
const CONFIRMATION_KEY = 'sushiwok:confirmationOpen:v1';

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function readStorage(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // storage unavailable (private mode / quota) — feature degrades to in-memory only
  }
}

function removeStorage(key: string) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // storage unavailable
  }
}

function loadCart(): CartLine[] {
  return restoreCart(readStorage(CART_KEY));
}

function loadLastOrder(): OrderSnapshot | null {
  const raw = readStorage(LAST_ORDER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as OrderSnapshot;
  } catch {
    return null;
  }
}

type CartContextValue = {
  items: CartLine[];
  totalItems: number;
  totalPrice: number;
  addLine: (line: AddLineInput) => void;
  replaceLine: (lineId: string, line: AddLineInput) => void;
  updateQuantity: (lineId: string, quantity: number) => void;
  removeLine: (lineId: string) => void;

  isCartOpen: boolean;
  openCart: () => void;
  closeCart: () => void;

  checkoutStep: CheckoutStep;
  goToCheckout: () => void;
  backToCart: () => void;

  lastOrder: OrderSnapshot | null;
  isSubmitting: boolean;
  /** Creates the order (once), clears the cart, and moves to the confirmation step. Safe against double-submits. */
  completeOrder: (customer: CustomerDetails) => Promise<OrderSnapshot>;
  dismissConfirmation: () => void;

  /** Whether the store is currently within ordering hours. */
  storeOpen: boolean;
  /** Human-readable Hebrew "reopens ..." label, set whenever storeOpen is false. */
  reopensLabel: string;
  /** True when the restaurant stopped accepting orders from the admin page. */
  ordersPaused: boolean;
};

const CartContext = React.createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<CartLine[]>(() => loadCart());
  const [lastOrder, setLastOrder] = React.useState<OrderSnapshot | null>(() => loadLastOrder());
  // Re-open the confirmation of the last order after a refresh; it is only re-displayed, never re-submitted.
  const [resumeConfirmation] = React.useState(() => Boolean(lastOrder) && readStorage(CONFIRMATION_KEY) === lastOrder?.orderId);
  const [isCartOpen, setCartOpen] = React.useState(resumeConfirmation);
  const [checkoutStep, setCheckoutStep] = React.useState<CheckoutStep>(resumeConfirmation ? 'confirmation' : 'cart');
  const [isSubmitting, setSubmitting] = React.useState(false);
  const submissionRef = React.useRef<Promise<OrderSnapshot> | null>(null);
  const requestIdRef = React.useRef({ id: makeId(), payload: '' });
  const storeStatus = useStoreStatus();

  React.useEffect(() => {
    writeStorage(CART_KEY, JSON.stringify(items));
  }, [items]);

  const addLine = React.useCallback((line: AddLineInput) => {
    if (!storeStatus.open || isSubmitting) return;
    removeStorage(CONFIRMATION_KEY);
    submissionRef.current = null;
    requestIdRef.current = { id: makeId(), payload: '' };
    setCheckoutStep('cart');
    setItems((prev) => addCartLine(prev, line, makeId()));
  }, [storeStatus.open, isSubmitting]);

  const replaceLine = React.useCallback((lineId: string, line: AddLineInput) => {
    if (!storeStatus.open) return;
    setItems((prev) => replaceCartLine(prev, lineId, line));
  }, [storeStatus.open]);

  const updateQuantity = React.useCallback((lineId: string, quantity: number) => {
    if (!Number.isInteger(quantity) || quantity > MAX_QUANTITY) return;
    if (!storeStatus.open && quantity > (items.find((line) => line.lineId === lineId)?.quantity ?? 0)) return;
    setItems((prev) => {
      if (quantity <= 0) return prev.filter((l) => l.lineId !== lineId);
      return prev.map((l) => (l.lineId === lineId ? { ...l, quantity } : l));
    });
  }, [storeStatus.open, items]);

  const removeLine = React.useCallback((lineId: string) => {
    setItems((prev) => prev.filter((l) => l.lineId !== lineId));
  }, []);

  const totalItems = items.reduce((sum, l) => sum + l.quantity, 0);
  const totalPrice = items.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0);

  const completeOrder = React.useCallback(
    (customer: CustomerDetails): Promise<OrderSnapshot> => {
      if (submissionRef.current) return submissionRef.current;
      if (!storeStatus.open) return Promise.reject(new Error('המסעדה סגורה להזמנות'));
      if (!items.length) return Promise.reject(new Error('הסל ריק'));
      const payload = JSON.stringify({ items, customer, expectedSubtotal: totalPrice });
      if (requestIdRef.current.payload !== payload) requestIdRef.current = { id: makeId(), payload };
      setSubmitting(true);
      const pending = (async () => {
        await Promise.resolve();
        try {
          const response = await fetch('/api/orders', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items, customer, expectedSubtotal: totalPrice, requestId: requestIdRef.current.id }),
            signal: AbortSignal.timeout(15000),
          });
          // A host or proxy failure can return an empty or non-JSON body.
          const result = await response.json().catch(() => null);
          if (!response.ok || !result) throw new Error(result?.error ?? 'לא ניתן לאמת את ההזמנה כרגע');
          const order = result as OrderSnapshot;
          writeStorage(LAST_ORDER_KEY, JSON.stringify(order));
          if (order.orderId) writeStorage(CONFIRMATION_KEY, order.orderId);
          setLastOrder(order);
          setItems([]);
          setCheckoutStep('confirmation');
          return order;
        } catch (error) {
          submissionRef.current = null;
          throw error;
        } finally { setSubmitting(false); }
      })();
      submissionRef.current = pending;
      return pending;
    },
    [items, totalPrice, storeStatus.open],
  );

  const dismissConfirmation = React.useCallback(() => {
    removeStorage(CONFIRMATION_KEY);
    submissionRef.current = null;
    requestIdRef.current = { id: makeId(), payload: '' };
    setCheckoutStep('cart');
    setCartOpen(false);
  }, []);

  const value: CartContextValue = {
    items,
    totalItems,
    totalPrice,
    addLine,
    replaceLine,
    updateQuantity,
    removeLine,
    isCartOpen,
    openCart: () => setCartOpen(true),
    closeCart: () => {
      if (isSubmitting) return;
      if (checkoutStep === 'confirmation') removeStorage(CONFIRMATION_KEY);
      setCartOpen(false);
    },
    checkoutStep,
    goToCheckout: () => setCheckoutStep('checkout'),
    backToCart: () => setCheckoutStep('cart'),
    lastOrder,
    isSubmitting,
    completeOrder,
    dismissConfirmation,
    storeOpen: storeStatus.open,
    reopensLabel: storeStatus.open ? '' : storeStatus.reopensLabel,
    ordersPaused: !storeStatus.open && Boolean(storeStatus.paused),
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = React.useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within a CartProvider');
  return ctx;
}
