import { useTranslation } from '../i18n/LocaleContext';
import { useEffect, useState } from 'react';
import { Box, Typography } from '@mui/material';
import CampaignRoundedIcon from '@mui/icons-material/CampaignRounded';
import { SITE_NOTICE } from '../data/business';
import { COLORS } from '../theme';

const OPENING_NOTICE = 'מתחדשים בשבילכם! ב־01.01.2027 עוברים לסניף החדש שלנו – הרצל 65, נהריה.';
const OPENING_NOTICE_END = Date.parse('2027-01-02T00:00:00+02:00');

export function SiteNotice() {
  const t = useTranslation();
  const [showOpeningNotice, setShowOpeningNotice] = useState(() => Date.now() < OPENING_NOTICE_END);

  useEffect(() => {
    if (!showOpeningNotice) return;
    const timer = window.setInterval(() => {
      if (Date.now() >= OPENING_NOTICE_END) setShowOpeningNotice(false);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [showOpeningNotice]);

  const notices = [showOpeningNotice ? OPENING_NOTICE : '', SITE_NOTICE.text].filter(Boolean);
  if (!notices.length) return null;

  return (
    <Box role="status" sx={{ bgcolor: COLORS.redDark, color: COLORS.white, px: 2, py: 0.75, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1 }}>
      <CampaignRoundedIcon fontSize="small" aria-hidden="true" sx={{ flexShrink: 0 }} />
      <Box>
        {[...new Set(notices)].map((notice) => (
          <Typography key={notice} sx={{ fontWeight: 700, fontSize: { xs: '0.8rem', md: '0.875rem' }, textAlign: 'center', whiteSpace: 'pre-line' }}>{t(notice)}</Typography>
        ))}
      </Box>
    </Box>
  );
}
