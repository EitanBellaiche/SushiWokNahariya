import { Box, Typography } from '@mui/material';
import CampaignRoundedIcon from '@mui/icons-material/CampaignRounded';
import { SITE_NOTICE } from '../data/business';
import { COLORS } from '../theme';

/** Special notice set from the admin page, shown at the top of every page. */
export function SiteNotice() {
  if (!SITE_NOTICE.text) return null;
  return (
    <Box role="status" sx={{ bgcolor: COLORS.red, color: '#fff', px: 2, py: 1.1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1 }}>
      <CampaignRoundedIcon fontSize="small" aria-hidden="true" />
      <Typography sx={{ fontWeight: 700, fontSize: { xs: '0.88rem', md: '0.95rem' }, textAlign: 'center', whiteSpace: 'pre-line' }}>{SITE_NOTICE.text}</Typography>
    </Box>
  );
}
