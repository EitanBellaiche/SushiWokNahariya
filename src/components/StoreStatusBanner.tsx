import { useTranslation } from '../i18n/LocaleContext';
import { Alert, Box, Container, Typography } from '@mui/material';
import { useCart } from '../cart/CartContext';
import { formatWeeklyHours, SCHEDULE } from '../data/hours';

/** Site-wide banner shown near the top of the page whenever the store is outside ordering hours. */
export function StoreStatusBanner() {
  const t = useTranslation();
  const { storeOpen, reopensLabel, ordersPaused } = useCart();
  if (storeOpen) return null;

  return (
    <Box sx={{ px: { xs: 2.5, md: 3 }, pt: 1.5 }}>
      <Container maxWidth="lg" disableGutters>
        <Alert severity="warning" sx={{ fontWeight: 700 }}>
          {ordersPaused ? t('קבלת ההזמנות הופסקה זמנית. נסו שוב בעוד מספר דקות.') : t('המקום סגור כרגע ולא ניתן לשלוח הזמנה.')}
          {!ordersPaused && reopensLabel && ` ${t('אפשר להזמין שוב {0}.', reopensLabel)}`}
          {SCHEDULE.closedMessage && <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', mt: 0.5, whiteSpace: 'pre-line' }}>{t(SCHEDULE.closedMessage)}</Typography>}
          <Typography sx={{ fontWeight: 400, fontSize: '0.8rem', mt: 0.5 }}>
            {t('שעות פעילות:')} {formatWeeklyHours(undefined, t)}
          </Typography>
        </Alert>
      </Container>
    </Box>
  );
}
