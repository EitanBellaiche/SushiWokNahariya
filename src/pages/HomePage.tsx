import { Box, Button, Container, Stack, Typography } from '@mui/material';
import { StoreStatusBanner } from '../components/StoreStatusBanner';
import { Promo } from '../components/Promo';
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
import { specials, wok, poke, starters, kids, nigiri, combos, sushiBox, buildYourOwn, partyTrays, sauces, drinks, navCategories } from '../data/menu';
import { COLORS } from '../theme';

const sectionIds = navCategories.map((cat) => cat.id);

// One render function per category id — navCategories (the single source of
// truth for category order) decides which of these run, and in what order,
// so the rendered page can never drift from the nav/shortcuts/drawer order.
const sectionRenderers: Record<string, () => JSX.Element> = {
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
      <StoreStatusBanner />

      <Container component="section" aria-labelledby="home-heading" maxWidth="lg" sx={{ py: { xs: 2.5, md: 4 } }}>
        <Box sx={{
          display: 'grid', alignItems: 'center', gap: { xs: 2.5, md: 5 },
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 2fr) minmax(0, 3fr)' },
        }}>
          <Stack spacing={2} sx={{ textAlign: { xs: 'center', md: 'start' }, alignItems: { xs: 'center', md: 'flex-start' } }}>
            <Typography id="home-heading" component="h1" sx={{ fontSize: { xs: '1.6rem', md: '2.75rem' }, fontWeight: 800, lineHeight: 1.2 }}>
              סושי ווק נהריה
            </Typography>
            <Typography sx={{ color: COLORS.textSecondary, fontSize: { xs: '0.95rem', md: '1.15rem' } }}>
              סושי ואוכל אסייתי · משלוחים ואיסוף עצמי בנהריה
            </Typography>
            <Button variant="contained" size="large" href="#menu-top" sx={{ px: 4, minHeight: 48 }}>
              לתפריט ולהזמנה
            </Button>
          </Stack>
          <Box
            component="img"
            src="/opening-hero.webp"
            alt="Sushi Wok Nahariya – הסושי הטוב בנהריה"
            width={1199}
            height={1312}
            fetchPriority="high"
            sx={{ display: 'block', width: '100%', height: 'auto', maxWidth: 540, mx: 'auto', borderRadius: 2, gridRow: { xs: 1, md: 'auto' } }}
          />
        </Box>
      </Container>

      <Box id="menu-top" sx={{ scrollMarginTop: { xs: '80px', md: '96px' } }}>
        <MenuNav activeId={activeId} />
        <CategoryShortcuts />
        <Promo />

        {navCategories.map((cat) => sectionRenderers[cat.id]?.())}
        <ImageDisclaimer sx={{ textAlign: 'center', px: 2.5, pb: 2 }} />
        <WhyOrderSection />
      </Box>
    </Box>
  );
}
