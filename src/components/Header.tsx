import { useLocale, useTranslation } from '../i18n/LocaleContext';
import { localizedPath } from '../i18n/locale';
import React from 'react';
import { Badge, Box, Button, Drawer, IconButton, Stack, Typography, alpha } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import MenuRoundedIcon from '@mui/icons-material/MenuRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import PhoneEnabledIcon from '@mui/icons-material/PhoneEnabled';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import ShoppingCartRoundedIcon from '@mui/icons-material/ShoppingCartRounded';
import { navCategories } from '../data/menu';
import { BUSINESS, buildWhatsAppLink } from '../data/business';
import { useCart } from '../cart/CartContext';
import { COLORS } from '../theme';

// Prefixed with "/" (not a bare "#id") so these still resolve correctly to the
// home page's menu sections when clicked from a legal page — a bare hash link
// would silently do nothing there, since those sections only exist on "/".
const drawerLinks = [
  { href: '/#menu-top', label: 'תפריט' },
  ...navCategories.map((cat) => ({ href: `/#${cat.id}`, label: cat.label })),
  { href: '/#contact', label: 'יצירת קשר' },
];

export const headerControlsHeight = { xs: 64, md: 72 };

const actionSx = {
  pointerEvents: 'auto',
  color: '#fff',
  width: 44,
  height: 44,
  bgcolor: alpha('#000', 0.68),
  border: '1px solid rgba(255, 255, 255, 0.24)',
  '&:hover': { bgcolor: alpha('#000', 0.85) },
} as const;

export function Header({ overlay }: { overlay: boolean }) {
  const t = useTranslation();
  const locale = useLocale();
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [scrolled, setScrolled] = React.useState(false);
  const { totalItems, openCart, storeOpen } = useCart();
  const showBackground = !overlay || scrolled;

  React.useEffect(() => {
    if (!overlay) return;

    const updateScrolled = () => setScrolled(window.scrollY > 0);
    updateScrolled();
    window.addEventListener('scroll', updateScrolled, { passive: true });
    return () => window.removeEventListener('scroll', updateScrolled);
  }, [overlay]);

  return (
    <>
      <Box
        component="header"
        sx={{
          position: 'sticky',
          top: 0,
          zIndex: 25,
          height: overlay ? 0 : headerControlsHeight,
          pointerEvents: 'none',
        }}
      >
        <Stack
          direction={locale === 'he' ? 'row-reverse' : 'row'}
          alignItems="center"
          justifyContent="space-between"
          sx={{
            px: { xs: 1.25, md: 2.5 },
            height: headerControlsHeight,
            bgcolor: showBackground ? COLORS.bg : 'transparent',
            pointerEvents: showBackground ? 'auto' : 'none',
          }}
        >
          <IconButton
            onClick={() => setDrawerOpen(true)}
            aria-label={t("פתיחת תפריט ניווט")}
            aria-expanded={drawerOpen}
            sx={actionSx}
          >
            <MenuRoundedIcon />
          </IconButton>

          {!overlay && (
            <Button component={RouterLink} to="/" sx={{ display: { xs: 'none', sm: 'inline-flex' }, pointerEvents: 'auto', color: COLORS.white, bgcolor: COLORS.bg }}>{t("לדף הבית")}</Button>
          )}

          <Stack direction="row" spacing={1} useFlexGap>
            <IconButton
              onClick={openCart}
              aria-label={t("פתיחת ההזמנה שלי")}
              sx={actionSx}
            >
              <Badge badgeContent={totalItems} color="primary" sx={{ '& .MuiBadge-badge': { fontWeight: 700 } }}>
                <ShoppingCartRoundedIcon fontSize="small" />
              </Badge>
            </IconButton>

            <IconButton
              component="a"
              href={`tel:${BUSINESS.phone}`}
              aria-label={t("התקשרות אל {0}", BUSINESS.phoneDisplay)}
              sx={actionSx}
            >
              <PhoneEnabledIcon fontSize="small" />
            </IconButton>
          </Stack>
        </Stack>
      </Box>

      <Drawer
        anchor="right"
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        PaperProps={{ sx: { width: 280, bgcolor: COLORS.bgElevated, color: COLORS.white } }}
      >
        <Stack sx={{ p: 2.5, height: '100%' }} spacing={2.5}>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography sx={{ fontWeight: 800 }}>{t("תפריט")}</Typography>
            <IconButton onClick={() => setDrawerOpen(false)} aria-label={t("סגירת תפריט")} sx={{ color: COLORS.white }}>
              <CloseRoundedIcon />
            </IconButton>
          </Stack>

          <Stack component="nav" aria-label={t("ניווט נייד")} spacing={0.25} sx={{ overflowY: 'auto', flex: 1 }}>
            {drawerLinks.map((link) => (
              <Button
                key={link.href}
                href={localizedPath(locale, link.href)}
                onClick={() => setDrawerOpen(false)}
                sx={{ color: COLORS.white, justifyContent: 'flex-start', fontSize: '0.98rem', py: 0.9 }}
              >
                {t(link.label)}
              </Button>
            ))}
          </Stack>

          <Stack spacing={1}>
            <Button
              variant="contained"
              color="primary"
              href={buildWhatsAppLink()}
              target="_blank"
              rel="noopener noreferrer"
              disabled={!storeOpen}
              startIcon={<WhatsAppIcon />}
              fullWidth
              sx={{ py: 1.2, '& .MuiButton-startIcon': { ml: 0.8, mr: 0 } }}
            >
              {storeOpen ? t('הזמן עכשיו') : t('המקום סגור כרגע')}
            </Button>
            <Button
              variant="outlined"
              href={`tel:${BUSINESS.phone}`}
              startIcon={<PhoneEnabledIcon />}
              fullWidth
              sx={{ py: 1.1, color: COLORS.white, borderColor: alpha(COLORS.white, 0.24), '& .MuiButton-startIcon': { ml: 0.8, mr: 0 } }}
            >
              {BUSINESS.phoneDisplay}
            </Button>
          </Stack>
        </Stack>
      </Drawer>
    </>
  );
}
