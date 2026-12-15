import { Box, Button, Container, Stack, Typography } from '@mui/material';
import { StoreStatusBanner } from '../components/StoreStatusBanner';
import { MenuNav } from '../components/MenuNav';
import { CategoryShortcuts } from '../components/CategoryShortcuts';
import { MenuSection } from '../components/MenuSection';
import { CombosSection } from '../components/CombosSection';
import { SushiBoxSection } from '../components/SushiBoxSection';
import { BuildYourOwnSection } from '../components/BuildYourOwnSection';
import { PartyTraysSection } from '../components/PartyTraysSection';
import { CompactMenuSection } from '../components/CompactMenuSection';
import { WhyOrderSection } from '../components/WhyOrderSection';
import { ImageDisclaimer } from '../components/MenuImage';
import { useActiveSection } from '../hooks/useActiveSection';
import { specials, wok, poke, starters, kids, nigiri, combos, sushiBox, buildYourOwn, partyTrays, sauces, drinks, promotions, navCategories } from '../data/menu';
import { COLORS } from '../theme';
import { BUSINESS, PROMO } from '../data/business';
import { getDish } from '../dishes/catalog';
import { headerControlsHeight } from '../components/Header';

const sectionIds = navCategories.map((cat) => cat.id);
const openingArtwork = '/opening-hero.webp';

// One render function per category id — navCategories (the single source of
// truth for category order) decides which of these run, and in what order,
// so the rendered page can never drift from the nav/shortcuts/drawer order.
const sectionRenderers: Record<string, () => JSX.Element> = {
  [promotions.id]: () => (
    <MenuSection key={promotions.id} category={{ ...promotions, items: [getDish(PROMO.id)] }} actionLabel="הוספה לסל" />
  ),
  [starters.id]: () => <MenuSection key={starters.id} category={starters} />,
  [specials.id]: () => <MenuSection key={specials.id} category={specials} />,
  [buildYourOwn.id]: () => <BuildYourOwnSection key={buildYourOwn.id} />,
  [wok.id]: () => <MenuSection key={wok.id} category={wok} />,
  [poke.id]: () => <MenuSection key={poke.id} category={poke} />,
  [sushiBox.id]: () => <SushiBoxSection key={sushiBox.id} />,
  [combos.id]: () => <CombosSection key={combos.id} />,
  [nigiri.id]: () => <MenuSection key={nigiri.id} category={nigiri} />,
  [partyTrays.id]: () => <PartyTraysSection key={partyTrays.id} />,
  [kids.id]: () => <MenuSection key={kids.id} category={kids} />,
  [sauces.id]: () => <CompactMenuSection key={sauces.id} category={sauces} />,
  [drinks.id]: () => <CompactMenuSection key={drinks.id} category={drinks} />,
};

export function HomePage() {
  const activeId = useActiveSection(sectionIds);

  return (
    <Box id="top" component="main">
      <Box
        sx={{
          position: 'relative',
          overflow: 'hidden',
          bgcolor: COLORS.bg,
          '&::before': {
            content: { xs: 'none', md: '""' },
            position: 'absolute',
            inset: '-64px',
            background: `linear-gradient(180deg, rgba(10, 9, 8, 0.7), rgba(10, 9, 8, 0.86)), url(${openingArtwork}) center 76% / cover`,
            filter: 'blur(54px)',
          },
        }}
      >
        <Box
          component="img"
          src={openingArtwork}
          alt="Sushi Wok Nahariya – הסושי הטוב בנהריה"
          width={1199}
          height={1312}
          fetchPriority="high"
          sx={{
            position: 'relative',
            display: 'block',
            width: { xs: '100%', md: 'auto' },
            height: { xs: 'auto', md: 'min(62svh, 640px)' },
            mx: 'auto',
          }}
        />
      </Box>

      <StoreStatusBanner />

      <Container component="section" aria-labelledby="home-heading" maxWidth="lg" sx={{ py: { xs: 2.5, md: 4 } }}>
        <Stack spacing={1.5} sx={{ textAlign: 'center', alignItems: 'center' }}>
          <Typography id="home-heading" component="h1" sx={{ fontSize: { xs: '1.6rem', md: '2.25rem' }, fontWeight: 800, lineHeight: 1.2 }}>
            סושי ווק נהריה
          </Typography>
          <Typography sx={{ color: COLORS.textSecondary, fontSize: { xs: '0.9rem', md: '1.1rem' } }}>
            סושי ואוכל אסייתי · משלוחים ואיסוף עצמי בנהריה
          </Typography>
          <Typography sx={{ color: COLORS.textSecondary, fontSize: '0.82rem' }}>{BUSINESS.kosherAuthority}</Typography>
          <Button variant="contained" size="large" href="#menu-top" sx={{ px: 4, minHeight: 48 }}>
            לתפריט ולהזמנה
          </Button>
        </Stack>
      </Container>

      <Box id="menu-top" sx={{ scrollMarginTop: headerControlsHeight }}>
        <MenuNav activeId={activeId} />
        <CategoryShortcuts />

        {navCategories.map((cat) => sectionRenderers[cat.id]?.())}
        <ImageDisclaimer sx={{ textAlign: 'center', px: 2.5, pb: 2 }} />
        <WhyOrderSection />
      </Box>
    </Box>
  );
}
