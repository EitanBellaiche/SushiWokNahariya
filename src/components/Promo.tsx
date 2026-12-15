import React from 'react';
import { Box, Button, ButtonBase, Container, IconButton, Stack, Typography, alpha } from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import PauseRoundedIcon from '@mui/icons-material/PauseRounded';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import { PROMO } from '../data/business';
import { COLORS } from '../theme';
import { Reveal } from '../hooks/useReveal';
import { PromoBundleDialog } from './PromoBundleDialog';
import { useAccessibility } from '../accessibility/AccessibilityContext';

// Native size of the supplied promo images — the box is locked to this
// aspect ratio so the artwork is never cropped.
const PROMO_IMAGE_ASPECT = '823 / 760';

const PROMO_IMAGES = ['/promo-1.jpg', '/promo-2.jpg', '/promo-3.jpg'];

const SLIDE_INTERVAL_MS = 4000;

/** Cycles through PROMO_IMAGES on a timer, crossfading between the current and next slide. */
function usePromoSlideshow(count: number, paused: boolean) {
  const [index, setIndex] = React.useState(0);

  React.useEffect(() => {
    if (paused) return undefined;
    const id = setInterval(() => setIndex((current) => (current + 1) % count), SLIDE_INTERVAL_MS);
    return () => clearInterval(id);
  }, [count, paused]);

  return index;
}

export function Promo() {
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const { prefs } = useAccessibility();
  const [userPaused, setUserPaused] = React.useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  const paused = userPaused || prefs.stopMotion;
  const activeIndex = usePromoSlideshow(PROMO_IMAGES.length, paused);

  return (
    <Box component="section" aria-labelledby="promo-heading" sx={{ px: { xs: 2, md: 3 }, py: { xs: 3, md: 4 } }}>
      <Container maxWidth="lg" disableGutters>
        <Reveal>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 1fr) minmax(0, 380px)' },
              alignItems: 'center',
              overflow: 'hidden',
              borderRadius: 2,
              border: `1px solid ${COLORS.surfaceBorder}`,
              maxWidth: 860,
              mx: 'auto',
              bgcolor: COLORS.surface,
            }}
          >
            <Stack spacing={1.5} sx={{ p: { xs: 2.5, md: 4 }, alignItems: 'flex-start' }}>
              <Typography component="h2" id="promo-heading" sx={{ fontSize: '1.4rem', fontWeight: 800 }}>
                מבצעים
              </Typography>
              <Typography sx={{ color: COLORS.white, fontSize: { xs: '1.05rem', md: '1.25rem' }, fontWeight: 700 }}>
                {PROMO.text} · <Box component="span" sx={{ whiteSpace: 'nowrap' }}>{PROMO.price} ₪</Box>
              </Typography>
              <Button
                variant="contained"
                size="large"
                startIcon={<AddRoundedIcon />}
                onClick={() => setDialogOpen(true)}
                aria-haspopup="dialog"
                sx={{ minHeight: 48, '& .MuiButton-startIcon': { ml: 1, mr: 0 } }}
              >
                להזמנת המבצע
              </Button>
            </Stack>
            <Box sx={{ position: 'relative' }}>
              <ButtonBase onClick={() => setDialogOpen(true)} aria-label={`פרטי המבצע: ${PROMO.text}, ${PROMO.price} ${PROMO.priceLabel}`} aria-haspopup="dialog" sx={{ display: 'block', width: '100%', position: 'relative', aspectRatio: PROMO_IMAGE_ASPECT }}>
                {PROMO_IMAGES.map((src, i) => (
                  <Box
                    key={src}
                    component="img"
                    src={src}
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                    sx={{
                      position: 'absolute',
                      inset: 0,
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      display: 'block',
                      opacity: i === activeIndex ? 1 : 0,
                      transition: 'opacity 0.8s ease',
                    }}
                  />
                ))}

                {/* Soft vignette so the artwork dissolves into the page background
                    instead of showing a hard rectangular edge. */}
                <Box
                  aria-hidden="true"
                  className="a11y-keep-background"
                  sx={{
                    position: 'absolute',
                    inset: 0,
                    pointerEvents: 'none',
                    boxShadow: `inset 0 0 18px 0px ${alpha(COLORS.bg, 0.55)}`,
                  }}
                />
              </ButtonBase>

              {!prefs.stopMotion && (
                <IconButton
                  onClick={() => setUserPaused(!userPaused)}
                  aria-label={paused ? 'הפעלת החלפת תמונות המבצע' : 'עצירת החלפת תמונות המבצע'}
                  sx={{ position: 'absolute', top: 8, left: 8, width: 44, height: 44, color: COLORS.white, bgcolor: alpha(COLORS.bg, 0.75), '&:hover': { bgcolor: COLORS.bg } }}
                >
                  {paused ? <PlayArrowRoundedIcon /> : <PauseRoundedIcon />}
                </IconButton>
              )}
            </Box>
          </Box>
        </Reveal>
      </Container>

      <PromoBundleDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />
    </Box>
  );
}
