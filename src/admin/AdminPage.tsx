import React from 'react';
import {
  Alert, Box, Button, Chip, CircularProgress, Collapse, Container, Divider, FormControlLabel, InputAdornment, Paper,
  Snackbar, Stack, Switch, Tab, Tabs, TextField, Typography, alpha,
} from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';
import PauseCircleFilledRoundedIcon from '@mui/icons-material/PauseCircleFilledRounded';
import PlayCircleFilledRoundedIcon from '@mui/icons-material/PlayCircleFilledRounded';
import RestartAltRoundedIcon from '@mui/icons-material/RestartAltRounded';
import { COLORS } from '../theme';
import { IMAGES } from '../data/menu';
import { MenuImage } from '../components/MenuImage';
import { adminCatalog, adminRollCatalog, resolveStoredState } from './state';
import type { AdminDish, AdminState, ItemOverride, RollOverride } from './state';

type Saved = { version: number; state: AdminState };
type Toast = { severity: 'success' | 'error'; message: string };

const DAY_NAMES = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const BIG = { minHeight: 52, fontSize: '1rem' };

async function api(path: string, init: RequestInit = {}): Promise<{ status: number; body: Record<string, unknown> }> {
  try {
    const response = await fetch(path, { ...init, credentials: 'same-origin', headers: init.body ? { 'Content-Type': 'application/json' } : undefined });
    return { status: response.status, body: await response.json().catch(() => ({})) };
  } catch {
    return { status: 0, body: { error: 'אין חיבור לשרת. בדקו את החיבור לאינטרנט ונסו שוב.' } };
  }
}

const errorText = (body: Record<string, unknown>, fallback: string) => (typeof body.error === 'string' ? body.error : fallback);
/** Key-order independent comparison, so re-ordered but equal data is not reported as unsaved. */
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().filter((k) => (value as Record<string, unknown>)[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stable((value as Record<string, unknown>)[k])}`).join(',')}}`;
  return JSON.stringify(value);
}
const normalize = (text: string) => text.replace(/[׳'"״]/g, '').toLowerCase();

export default function AdminPage() {
  const [auth, setAuth] = React.useState<'loading' | 'out' | 'in'>('loading');
  const [saved, setSaved] = React.useState<Saved | null>(null);
  const [draft, setDraft] = React.useState<AdminState | null>(null);
  const [toast, setToast] = React.useState<Toast | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [tab, setTab] = React.useState(0);

  React.useEffect(() => {
    document.title = 'ניהול | סושי ווק נהריה';
    if (document.head.querySelector('meta[name="robots"]')) return;
    const robots = document.createElement('meta');
    robots.name = 'robots';
    robots.content = 'noindex, nofollow';
    document.head.appendChild(robots);
    return () => robots.remove();
  }, []);

  const load = React.useCallback(async () => {
    const { status, body } = await api('/api/state');
    if (status !== 200) { setToast({ severity: 'error', message: errorText(body, 'לא ניתן לטעון את הנתונים') }); return; }
    const next = { version: Number(body.version), state: resolveStoredState(body.state) };
    setSaved(next);
    setDraft(structuredClone(next.state));
  }, []);

  React.useEffect(() => {
    api('/api/admin/session').then(async ({ body }) => {
      if (body.authenticated === true) { await load(); setAuth('in'); } else setAuth('out');
    });
  }, [load]);

  /** Saves `next`; `keepDraft` merges the result into unsaved edits (used by the pause button). */
  const save = async (next: AdminState, successMessage: string, keepDraft?: (draft: AdminState, state: AdminState) => AdminState) => {
    if (!saved) return;
    setBusy(true);
    const { status, body } = await api('/api/admin/state', { method: 'PUT', body: JSON.stringify({ version: saved.version, state: next }) });
    setBusy(false);
    if (status === 200) {
      const state = body.state as AdminState;
      setSaved({ version: Number(body.version), state });
      setDraft((current) => (keepDraft && current ? keepDraft(current, state) : structuredClone(state)));
      setToast({ severity: 'success', message: successMessage });
    } else if (status === 401) {
      setAuth('out');
      setToast({ severity: 'error', message: 'פג תוקף ההתחברות. התחברו שוב ובצעו את השינוי מחדש.' });
    } else if (status === 409) {
      const state = body.state as AdminState;
      setSaved({ version: Number(body.version), state });
      setDraft(structuredClone(state));
      setToast({ severity: 'error', message: errorText(body, 'הנתונים עודכנו ממקום אחר') });
    } else {
      setToast({ severity: 'error', message: errorText(body, 'השמירה נכשלה. נסו שוב.') });
    }
  };

  const logout = async () => {
    await api('/api/admin/logout', { method: 'POST' });
    setSaved(null);
    setDraft(null);
    setAuth('out');
  };

  const dirty = Boolean(saved && draft && stable(saved.state) !== stable(draft));

  return (
    <Box dir="rtl" sx={{ minHeight: '100dvh', bgcolor: COLORS.bg, color: COLORS.white, pb: dirty ? 14 : 4 }}>
      <Box component="header" sx={{ position: 'sticky', top: 0, zIndex: 10, bgcolor: alpha(COLORS.bg, 0.96), borderBottom: `1px solid ${COLORS.surfaceBorder}`, backdropFilter: 'blur(8px)' }}>
        <Container maxWidth="md" sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1 }}>
          <Box component="img" src={IMAGES.logo} alt="סושי ווק נהריה" sx={{ height: 44, width: 'auto' }} />
          <Typography component="h1" sx={{ fontWeight: 800, fontSize: '1.15rem', flex: 1 }}>ניהול המסעדה</Typography>
          {auth === 'in' && <Button onClick={logout} startIcon={<LogoutRoundedIcon />} sx={{ minHeight: 44, color: COLORS.white, '& .MuiButton-startIcon': { ml: 0.75, mr: 0 } }}>התנתקות</Button>}
        </Container>
        {auth === 'in' && (
          <Tabs value={tab} onChange={(_, value) => setTab(value)} variant="fullWidth" sx={{ maxWidth: 900, mx: 'auto', '& .MuiTab-root': { minHeight: 56, fontSize: '0.95rem', fontWeight: 700 } }}>
            <Tab label="שעות והזמנות" />
            <Tab label="תפריט" />
            <Tab label="הגדרות העסק" />
          </Tabs>
        )}
      </Box>

      <Container maxWidth="md" component="main" sx={{ pt: 2.5 }}>
        {auth === 'loading' && <Box sx={{ display: 'grid', placeItems: 'center', py: 10 }}><CircularProgress aria-label="טוען" /></Box>}
        {auth === 'out' && <LoginForm onLogin={async () => { await load(); setAuth('in'); }} />}
        {auth === 'in' && saved && draft && (
          <>
            {tab === 0 && <HoursTab draft={draft} setDraft={setDraft} paused={saved.state.ordersPaused} busy={busy}
              onTogglePause={() => save({ ...saved.state, ordersPaused: !saved.state.ordersPaused },
                saved.state.ordersPaused ? 'קבלת ההזמנות חודשה' : 'קבלת ההזמנות הופסקה',
                (current, state) => ({ ...current, ordersPaused: state.ordersPaused }))} />}
            {tab === 1 && <MenuTab draft={draft} setDraft={setDraft} savedItems={saved.state.items} />}
            {tab === 2 && <SettingsTab draft={draft} setDraft={setDraft} />}
          </>
        )}
      </Container>

      {dirty && draft && (
        <Paper elevation={8} sx={{ position: 'fixed', insetInline: 0, bottom: 0, zIndex: 20, borderRadius: '18px 18px 0 0', bgcolor: COLORS.bgElevated, borderTop: `1px solid ${COLORS.surfaceBorder}`, pb: 'env(safe-area-inset-bottom)' }}>
          <Container maxWidth="md" sx={{ py: 1.5 }}>
            <Typography sx={{ fontSize: '0.85rem', color: COLORS.textSecondary, mb: 1, textAlign: 'center' }}>יש שינויים שעדיין לא נשמרו</Typography>
            <Stack direction="row" gap={1.25}>
              <Button fullWidth variant="outlined" disabled={busy} onClick={() => setDraft(structuredClone(saved!.state))} sx={{ ...BIG, color: COLORS.white, borderColor: COLORS.surfaceBorder }}>ביטול</Button>
              <Button fullWidth variant="contained" disabled={busy} onClick={() => save(draft, 'השינויים נשמרו ויופיעו באתר')} sx={BIG}>
                {busy ? <CircularProgress size={22} color="inherit" /> : 'שמירת השינויים'}
              </Button>
            </Stack>
          </Container>
        </Paper>
      )}

      <Snackbar open={Boolean(toast)} autoHideDuration={toast?.severity === 'error' ? 8000 : 3500} onClose={() => setToast(null)}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}>
        {toast ? <Alert severity={toast.severity} variant="filled" onClose={() => setToast(null)} sx={{ fontWeight: 700, fontSize: '0.95rem', width: '100%' }}>{toast.message}</Alert> : undefined}
      </Snackbar>
    </Box>
  );
}

function LoginForm({ onLogin }: { onLogin: () => Promise<void> }) {
  const [username, setUsername] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    const { status, body } = await api('/api/admin/login', { method: 'POST', body: JSON.stringify({ username, password }) });
    setBusy(false);
    if (status === 200) { setPassword(''); await onLogin(); } else setError(errorText(body, 'ההתחברות נכשלה'));
  };

  return (
    <Paper component="form" onSubmit={submit} sx={{ p: { xs: 2.5, sm: 4 }, maxWidth: 440, mx: 'auto', mt: { xs: 2, sm: 6 }, border: `1px solid ${COLORS.surfaceBorder}` }}>
      <Typography component="h2" sx={{ fontWeight: 800, fontSize: '1.35rem', mb: 0.5 }}>כניסה לניהול</Typography>
      <Typography sx={{ color: COLORS.textSecondary, fontSize: '0.9rem', mb: 2.5 }}>הזינו את שם המשתמש והסיסמה של המסעדה.</Typography>
      <Stack spacing={2}>
        <TextField label="שם משתמש" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required fullWidth inputProps={{ dir: 'ltr' }} />
        <TextField label="סיסמה" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required fullWidth inputProps={{ dir: 'ltr' }} />
        {error && <Alert severity="error">{error}</Alert>}
        <Button type="submit" variant="contained" size="large" disabled={busy} sx={BIG}>{busy ? <CircularProgress size={22} color="inherit" /> : 'כניסה'}</Button>
      </Stack>
    </Paper>
  );
}

type TabProps = { draft: AdminState; setDraft: React.Dispatch<React.SetStateAction<AdminState | null>> };

function Section({ title, children, subtitle }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <Paper component="section" sx={{ p: { xs: 2, sm: 2.5 }, mb: 2, border: `1px solid ${COLORS.surfaceBorder}`, bgcolor: COLORS.surface }}>
      <Typography component="h2" sx={{ fontWeight: 800, fontSize: '1.1rem' }}>{title}</Typography>
      {subtitle && <Typography sx={{ color: COLORS.textSecondary, fontSize: '0.85rem', mt: 0.25 }}>{subtitle}</Typography>}
      <Box sx={{ mt: 2 }}>{children}</Box>
    </Paper>
  );
}

function BigSwitch({ checked, onChange, label, ariaLabel }: { checked: boolean; onChange: (checked: boolean) => void; label: string; ariaLabel?: string }) {
  return (
    <FormControlLabel sx={{ m: 0, minHeight: 48, gap: 0.5 }} label={label}
      control={<Switch checked={checked} onChange={(_, value) => onChange(value)} inputProps={{ 'aria-label': ariaLabel ?? label }}
        sx={{ width: 66, height: 42, p: 1, '& .MuiSwitch-thumb': { width: 24, height: 24 }, '& .MuiSwitch-switchBase': { p: 1.1 }, '& .MuiSwitch-switchBase.Mui-checked': { transform: 'translateX(24px)' } }} />} />
  );
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <TextField label={label} type="number" value={Number.isFinite(value) ? String(value) : ''} fullWidth
      onChange={(e) => onChange(e.target.value === '' ? Number.NaN : Number(e.target.value))}
      inputProps={{ min: 0, step: 1, inputMode: 'numeric', dir: 'ltr' }} />
  );
}

function HoursTab({ draft, setDraft, paused, busy, onTogglePause }: TabProps & { paused: boolean; busy: boolean; onTogglePause: () => void }) {
  const setDay = (index: number, patch: Partial<AdminState['hours'][number]>) => setDraft((d) => d && ({ ...d, hours: d.hours.map((day, i) => (i === index ? { ...day, ...patch } : day)) }));
  return (
    <>
      <Paper sx={{ p: { xs: 2, sm: 2.5 }, mb: 2, border: `2px solid ${paused ? COLORS.red : alpha('#25a35a', 0.6)}`, bgcolor: paused ? alpha(COLORS.red, 0.12) : alpha('#25a35a', 0.08) }}>
        <Typography component="h2" sx={{ fontWeight: 800, fontSize: '1.15rem' }}>{paused ? 'קבלת ההזמנות מושהית' : 'האתר מקבל הזמנות לפי שעות הפעילות'}</Typography>
        <Typography sx={{ color: COLORS.textSecondary, fontSize: '0.88rem', mt: 0.5, mb: 2 }}>
          {paused ? 'לקוחות רואים הודעה שקבלת ההזמנות הופסקה זמנית ולא יכולים לשלוח הזמנה.' : 'במקרה של עומס אפשר לעצור את קבלת ההזמנות מיד, ולחדש בלחיצה.'}
        </Typography>
        <Button fullWidth variant="contained" disabled={busy} onClick={onTogglePause} color={paused ? 'success' : 'primary'}
          startIcon={paused ? <PlayCircleFilledRoundedIcon /> : <PauseCircleFilledRoundedIcon />}
          sx={{ minHeight: 64, fontSize: '1.1rem', '& .MuiButton-startIcon': { ml: 1, mr: 0 } }}>
          {paused ? 'חידוש קבלת הזמנות' : 'עצירת קבלת הזמנות'}
        </Button>
      </Paper>

      <Section title="שעות פעילות" subtitle="השינויים נכנסים לתוקף אחרי לחיצה על ״שמירת השינויים״.">
        <Stack divider={<Divider sx={{ borderColor: COLORS.surfaceBorder }} />} spacing={1.5}>
          {draft.hours.map((day, index) => (
            <Box key={DAY_NAMES[index]}>
              <Stack direction="row" alignItems="center" justifyContent="space-between">
                <Typography sx={{ fontWeight: 700, fontSize: '1.05rem' }}>יום {DAY_NAMES[index]}</Typography>
                <BigSwitch checked={!day.closed} onChange={(open) => setDay(index, { closed: !open })} label={day.closed ? 'סגור' : 'פתוח'} ariaLabel={`יום ${DAY_NAMES[index]} פתוח`} />
              </Stack>
              <Collapse in={!day.closed}>
                {index === 6 && <BigSwitch checked={day.open === 'shabbat'} onChange={(after) => setDay(index, { open: after ? 'shabbat' : '20:00' })} label="פתיחה חצי שעה אחרי צאת השבת" />}
                <Stack direction="row" gap={1.5} sx={{ mt: 1 }}>
                  {day.open !== 'shabbat' && <TextField label="פתיחה" type="time" value={day.open} onChange={(e) => setDay(index, { open: e.target.value })} fullWidth inputProps={{ dir: 'ltr', step: 300 }} InputLabelProps={{ shrink: true }} />}
                  <TextField label="סגירה" type="time" value={day.close} onChange={(e) => setDay(index, { close: e.target.value })} fullWidth inputProps={{ dir: 'ltr', step: 300 }} InputLabelProps={{ shrink: true }} />
                </Stack>
              </Collapse>
            </Box>
          ))}
        </Stack>
      </Section>

      <Section title="הודעה ללקוחות כשהמסעדה סגורה" subtitle="מוצגת מעל התפריט בזמן שהמסעדה סגורה או שההזמנות מושהות. אפשר להשאיר ריק.">
        <TextField label="נוסח ההודעה" value={draft.closedMessage} onChange={(e) => setDraft((d) => d && ({ ...d, closedMessage: e.target.value }))} fullWidth multiline minRows={2} inputProps={{ maxLength: 300 }} />
      </Section>
    </>
  );
}

function cleanOverride(dish: AdminDish, override: ItemOverride): ItemOverride | null {
  const next: ItemOverride = {};
  if (override.hidden) next.hidden = true;
  if (override.price !== undefined && override.price !== dish.price) next.price = override.price;
  if (override.name !== undefined && override.name !== dish.name) next.name = override.name;
  if (override.description !== undefined && override.description !== dish.description) next.description = override.description;
  if (override.disabledOptions?.length) next.disabledOptions = [...override.disabledOptions].sort();
  return Object.keys(next).length ? next : null;
}

function MenuTab({ draft, setDraft, savedItems }: TabProps & { savedItems: AdminState['items'] }) {
  const groups = React.useMemo(() => adminCatalog(), []);
  const rollCatalog = React.useMemo(() => adminRollCatalog(), []);
  const [query, setQuery] = React.useState('');
  const [hiddenOnly, setHiddenOnly] = React.useState(false);

  const setItem = (dish: AdminDish, patch: Partial<ItemOverride>) => setDraft((d) => {
    if (!d) return d;
    const items = { ...d.items };
    const next = cleanOverride(dish, { ...items[dish.id], ...patch });
    if (next) items[dish.id] = next; else delete items[dish.id];
    return { ...d, items };
  });
  const setRoll = (type: string, defaults: { fish: number; veggie: number }, patch: Partial<RollOverride>) => setDraft((d) => {
    if (!d) return d;
    const merged = { ...d.rolls[type], ...patch };
    const next: RollOverride = {};
    if (merged.hidden) next.hidden = true;
    if (merged.fish !== undefined && merged.fish !== defaults.fish) next.fish = merged.fish;
    if (merged.veggie !== undefined && merged.veggie !== defaults.veggie) next.veggie = merged.veggie;
    const rolls = { ...d.rolls };
    if (Object.keys(next).length) rolls[type] = next; else delete rolls[type];
    return { ...d, rolls };
  });
  const toggleRollOption = (key: string, on: boolean) => setDraft((d) => d && ({
    ...d, disabledRollOptions: on ? d.disabledRollOptions.filter((k) => k !== key) : [...d.disabledRollOptions, key].sort(),
  }));

  const q = normalize(query.trim());
  const matches = (dish: AdminDish) => {
    const override = draft.items[dish.id];
    // Based on the saved state, so a dish being restored stays in view until the change is saved.
    if (hiddenOnly && !savedItems[dish.id]?.hidden) return false;
    return !q || normalize(override?.name ?? dish.name).includes(q) || normalize(dish.name).includes(q);
  };
  const visibleGroups = groups.map((group) => ({ ...group, dishes: group.dishes.filter(matches) })).filter((group) => group.dishes.length);
  const hiddenCount = Object.values(savedItems).filter((o) => o.hidden).length;

  return (
    <>
      <Box sx={{ position: 'sticky', top: { xs: 118, sm: 122 }, zIndex: 5, bgcolor: COLORS.bg, pb: 1.5, pt: 0.5 }}>
        <TextField label="חיפוש מנה" value={query} onChange={(e) => setQuery(e.target.value)} fullWidth type="search"
          InputProps={{ startAdornment: <InputAdornment position="start"><SearchRoundedIcon /></InputAdornment> }} />
        <Stack direction="row" gap={1} sx={{ mt: 1 }}>
          <Chip clickable color={hiddenOnly ? 'primary' : 'default'} variant={hiddenOnly ? 'filled' : 'outlined'} onClick={() => setHiddenOnly((v) => !v)}
            label={`מנות מוסתרות (${hiddenCount})`} sx={{ minHeight: 40, fontSize: '0.9rem' }} aria-pressed={hiddenOnly} />
        </Stack>
      </Box>

      {visibleGroups.length === 0 && <Alert severity="info" sx={{ mb: 2 }}>{hiddenOnly ? 'אין מנות מוסתרות.' : 'לא נמצאו מנות בשם הזה.'}</Alert>}

      {visibleGroups.map((group) => (
        <Section key={group.id} title={group.title}>
          <Stack spacing={1.25}>
            {group.dishes.map((dish) => <DishEditor key={dish.id} dish={dish} override={draft.items[dish.id]} onChange={(patch) => setItem(dish, patch)} />)}
          </Stack>
        </Section>
      ))}

      {!q && !hiddenOnly && (
        <Section title="הרכבה עצמית" subtitle="מחירי בסיס לכל סוג רול, ורכיבים שניתן לכבות כשהם חסרים במלאי.">
          <Stack spacing={1.5} divider={<Divider sx={{ borderColor: COLORS.surfaceBorder }} />}>
            {rollCatalog.rolls.map((roll) => {
              const override = draft.rolls[roll.type] ?? {};
              return (
                <Box key={roll.type}>
                  <Stack direction="row" alignItems="center" justifyContent="space-between">
                    <Typography sx={{ fontWeight: 700 }}><bdi>{roll.type}</bdi></Typography>
                    <BigSwitch checked={!override.hidden} onChange={(on) => setRoll(roll.type, roll, { hidden: !on })} label={override.hidden ? 'מוסתר' : 'מוצג'} ariaLabel={`הצגת ${roll.type} באתר`} />
                  </Stack>
                  <Stack direction="row" gap={1.5} sx={{ mt: 1 }}>
                    <NumberField label="מחיר עם דג (₪)" value={override.fish ?? roll.fish} onChange={(fish) => setRoll(roll.type, roll, { fish })} />
                    <NumberField label="מחיר צמחוני (₪)" value={override.veggie ?? roll.veggie} onChange={(veggie) => setRoll(roll.type, roll, { veggie })} />
                  </Stack>
                </Box>
              );
            })}
            {rollCatalog.options.map((group) => (
              <Box key={group.prefix}>
                <Typography sx={{ fontWeight: 700, mb: 0.5 }}>{group.title}</Typography>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(3, 1fr)' } }}>
                  {group.names.map((name) => {
                    const key = `${group.prefix}:${name}`;
                    return <BigSwitch key={key} checked={!draft.disabledRollOptions.includes(key)} onChange={(on) => toggleRollOption(key, on)} label={name} ariaLabel={`${group.title}: ${name} זמין`} />;
                  })}
                </Box>
              </Box>
            ))}
          </Stack>
        </Section>
      )}
    </>
  );
}

function DishEditor({ dish, override = {}, onChange }: { dish: AdminDish; override?: ItemOverride; onChange: (patch: Partial<ItemOverride>) => void }) {
  const [open, setOpen] = React.useState(false);
  const name = override.name ?? dish.name;
  const price = override.price ?? dish.price;
  const hidden = Boolean(override.hidden);
  const changed = override.name !== undefined || override.price !== undefined || override.description !== undefined || Boolean(override.disabledOptions?.length);
  const disabled = override.disabledOptions ?? [];

  return (
    <Box sx={{ border: `1px solid ${COLORS.surfaceBorder}`, borderRadius: 3, p: 1.25, bgcolor: hidden ? alpha(COLORS.white, 0.02) : COLORS.bgElevated }}>
      <Stack direction="row" alignItems="center" gap={1.25}>
        <Box sx={{ opacity: hidden ? 0.45 : 1 }}><MenuImage src={dish.image} alt="" size={56} rounded={2} /></Box>
        <Box sx={{ flex: 1, minWidth: 0, opacity: hidden ? 0.6 : 1 }}>
          <Typography sx={{ fontWeight: 700, lineHeight: 1.35 }}>{name}</Typography>
          <Stack direction="row" alignItems="center" gap={0.75} flexWrap="wrap">
            <Typography sx={{ fontWeight: 800, color: COLORS.red }}>₪{Number.isFinite(price) ? price : '—'}</Typography>
            {hidden && <Chip size="small" label="מוסתרת" />}
            {changed && <Chip size="small" variant="outlined" label="שונתה" />}
          </Stack>
        </Box>
        {dish.hideable && <BigSwitch checked={!hidden} onChange={(on) => onChange({ hidden: !on })} label={hidden ? 'מוסתרת' : 'מוצגת'} ariaLabel={`הצגת ${dish.name} באתר`} />}
      </Stack>
      <Button fullWidth onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={`עריכת ${dish.name}`} sx={{ mt: 1, minHeight: 44, color: COLORS.white, bgcolor: alpha(COLORS.white, 0.05) }}>
        {open ? 'סגירת העריכה' : 'עריכת מחיר, שם ותיאור'}
      </Button>
      <Collapse in={open} unmountOnExit>
        <Stack spacing={2} sx={{ pt: 2 }}>
          <NumberField label="מחיר (₪)" value={price} onChange={(value) => onChange({ price: value })} />
          <TextField label="שם המנה" value={name} onChange={(e) => onChange({ name: e.target.value })} fullWidth inputProps={{ maxLength: 120 }} />
          {dish.id !== 'promo-wok-roll' && (
            <TextField label={dish.multilineDescription ? 'הרכב המנה (שורה לכל פריט)' : 'תיאור'} value={override.description ?? dish.description}
              onChange={(e) => onChange({ description: e.target.value })} fullWidth multiline minRows={2} inputProps={{ maxLength: 800 }} />
          )}
          {dish.options.length > 0 && (
            <Box>
              <Typography sx={{ fontWeight: 700 }}>אפשרויות בחירה</Typography>
              <Typography sx={{ color: COLORS.textSecondary, fontSize: '0.82rem', mb: 0.5 }}>כבו אפשרות שחסרה במלאי. בכל בחירת חובה צריכה להישאר אפשרות אחת לפחות.</Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
                {dish.options.map((option) => <BigSwitch key={option} checked={!disabled.includes(option)} label={option} ariaLabel={`${option} זמין ב${dish.name}`}
                  onChange={(on) => onChange({ disabledOptions: on ? disabled.filter((o) => o !== option) : [...disabled, option] })} />)}
              </Box>
            </Box>
          )}
          {changed && <Button startIcon={<RestartAltRoundedIcon />} onClick={() => onChange({ name: dish.name, price: dish.price, description: dish.description, disabledOptions: [] })}
            sx={{ alignSelf: 'flex-start', minHeight: 44, color: COLORS.textSecondary, '& .MuiButton-startIcon': { ml: 0.75, mr: 0 } }}>החזרה לפרטים המקוריים</Button>}
        </Stack>
      </Collapse>
    </Box>
  );
}

function SettingsTab({ draft, setDraft }: TabProps) {
  const b = draft.business;
  const set = (patch: Partial<AdminState['business']>) => setDraft((d) => d && ({ ...d, business: { ...d.business, ...patch } }));
  return (
    <>
      <Section title="פרטי העסק">
        <Stack spacing={2}>
          <TextField label="כתובת" value={b.address} onChange={(e) => set({ address: e.target.value })} fullWidth inputProps={{ maxLength: 150 }} />
          <TextField label="טלפון" value={b.phone} onChange={(e) => set({ phone: e.target.value })} fullWidth type="tel" inputProps={{ dir: 'ltr', maxLength: 20 }}
            helperText="מוצג באתר ובכפתורי החיוג. הזמנות ה-WhatsApp ממשיכות להגיע למספר הקבוע." />
        </Stack>
      </Section>
      <Section title="משלוחים ואיסוף">
        <Stack spacing={1}>
          <BigSwitch checked={b.deliveryEnabled} onChange={(deliveryEnabled) => set({ deliveryEnabled })} label={b.deliveryEnabled ? 'משלוחים פעילים' : 'משלוחים כבויים'} ariaLabel="משלוחים פעילים" />
          <BigSwitch checked={b.pickupEnabled} onChange={(pickupEnabled) => set({ pickupEnabled })} label={b.pickupEnabled ? 'איסוף עצמי פעיל' : 'איסוף עצמי כבוי'} ariaLabel="איסוף עצמי פעיל" />
          <Stack direction={{ xs: 'column', sm: 'row' }} gap={2} sx={{ pt: 1 }}>
            <NumberField label="מחיר משלוח בנהריה (₪)" value={b.deliveryFee} onChange={(deliveryFee) => set({ deliveryFee })} />
            <NumberField label="מינימום להזמנה (₪, 0 = ללא)" value={b.minOrder} onChange={(minOrder) => set({ minOrder })} />
          </Stack>
          <TextField label="זמן הכנה ומשלוח משוער (דקות)" value={b.estimate} onChange={(e) => set({ estimate: e.target.value })} fullWidth
            helperText={`יוצג ללקוחות: ״זמן משלוח משוער: ${b.estimate} דקות״`} inputProps={{ dir: 'ltr', maxLength: 20 }} sx={{ pt: 1 }} />
        </Stack>
      </Section>
      <Section title="הודעה מיוחדת בראש האתר" subtitle="למשל: ״סגורים ביום שלישי לרגל החג״. השאירו ריק כדי להסתיר.">
        <TextField label="נוסח ההודעה" value={b.announcement} onChange={(e) => set({ announcement: e.target.value })} fullWidth multiline minRows={2} inputProps={{ maxLength: 300 }} />
      </Section>
    </>
  );
}
