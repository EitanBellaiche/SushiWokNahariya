import { Box, Stack, Typography } from '@mui/material';
import LanguageRoundedIcon from '@mui/icons-material/LanguageRounded';
import { useLocation } from 'react-router-dom';
import { useLocale, useTranslation } from '../i18n/LocaleContext';
import { languageNames, locales, localizedPath } from '../i18n/locale';
import { COLORS } from '../theme';

export function LanguageLinks() {
  const locale = useLocale();
  const t = useTranslation();
  const { pathname, search, hash } = useLocation();

  return (
    <Stack component="nav" aria-label={t('בחרו שפה')} direction="row" alignItems="center"
      justifyContent="center" flexWrap="wrap" useFlexGap spacing={{ xs: 0.75, sm: 1.5 }}
      sx={{ px: 1.25, py: 0.75, bgcolor: COLORS.bgElevated, borderBottom: '1px solid', borderColor: COLORS.surfaceBorder }}>
      <Stack direction="row" alignItems="center" spacing={0.5} useFlexGap>
        <LanguageRoundedIcon aria-hidden="true" sx={{ fontSize: '1.1rem', color: COLORS.textSecondary }} />
        <Typography component="span" sx={{ color: COLORS.white, fontSize: '0.85rem', fontWeight: 700 }}>
          {t('בחרו שפה')}
        </Typography>
      </Stack>
      <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap" justifyContent="center" dir="ltr">
        {locales.map((language) => {
          const selected = language === locale;
          return (
            <Box key={language} component="a" href={localizedPath(language, pathname) + search + hash}
              lang={language} hrefLang={language} aria-current={selected ? 'page' : undefined}
              sx={{
                display: 'grid',
                placeItems: 'center',
                minHeight: 44,
                px: { xs: 1, sm: 1.5 },
                border: '1px solid',
                borderColor: selected ? COLORS.white : 'rgba(245, 240, 233, 0.25)',
                borderRadius: 999,
                bgcolor: selected ? COLORS.white : 'transparent',
                color: selected ? COLORS.bg : COLORS.white,
                fontSize: '0.85rem',
                fontWeight: 700,
                textDecoration: 'none',
                '&:hover': { textDecoration: 'underline', textUnderlineOffset: '3px' },
              }}>
              {languageNames[language]}
            </Box>
          );
        })}
      </Stack>
    </Stack>
  );
}
