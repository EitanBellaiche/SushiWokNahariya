import { useTranslation } from '../i18n/LocaleContext';
import { Alert } from '@mui/material';
import { useCart } from '../cart/CartContext';

/** Dropped in right above any "add to cart" / "submit order" action, so the closed message appears exactly where ordering is blocked. */
export function StoreClosedNotice() {
  const t = useTranslation();
  const { storeOpen, reopensLabel, ordersPaused } = useCart();
  if (storeOpen) return null;

  return (
    <Alert severity="warning" icon={false}>
      {ordersPaused ? t('קבלת ההזמנות הופסקה זמנית.') : t('המקום סגור כרגע.')}
      {!ordersPaused && reopensLabel && ` ${t('אפשר להזמין שוב {0}.', reopensLabel)}`}
    </Alert>
  );
}
