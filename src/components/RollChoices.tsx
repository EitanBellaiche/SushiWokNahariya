import { useTranslation } from '../i18n/LocaleContext';
import { Box, Checkbox, FormControlLabel, FormGroup, MenuItem, TextField, Typography } from '@mui/material';
import { buildYourOwn } from '../data/menu';
import { defaultRoll } from '../dishes/configuration';
import type { RollSelection } from '../dishes/types';

export function RollChoices({ value, onChange, promo, onTypeChange }: {
  value: RollSelection; onChange: (value: RollSelection) => void; promo?: boolean; onTypeChange?: (type: string) => void;
}) {
  const t = useTranslation();
  const rolls = buildYourOwn.rollPrices;
  const roll = rolls.find((r) => r.type === value.type)!;
  const limit = roll.singleChoice ? 1 : (value.base === 'fish' ? roll.vegCountFish : roll.vegCountVeggie) ?? 0;
  return (
    <>
      {promo ? (
        <Typography sx={{ fontWeight: 700 }}>{t('רול {0} כלול במבצע', t(value.type))}</Typography>
      ) : (
        <TextField select fullWidth label={t("סוג רול")} value={value.type} onChange={(e) => {
          onChange(defaultRoll(e.target.value));
          onTypeChange?.(e.target.value);
        }}>
          {rolls.map((r) => <MenuItem key={r.type} value={r.type}>{t(r.type)} · {t('דג ₪{0} / צמחוני ₪{1}', r.fish, r.veggie)}</MenuItem>)}
        </TextField>
      )}
      <TextField select fullWidth label={t("בסיס הרול")} value={value.base} onChange={(e) => onChange(defaultRoll(value.type, e.target.value as 'fish' | 'veggie'))}>
        <MenuItem value="fish">{t("דג")}{promo ? ` (+₪${roll.fish - roll.veggie})` : ''}</MenuItem>
        <MenuItem value="veggie">{t("צמחוני")}</MenuItem>
      </TextField>
      {value.base === 'fish' && <TextField select fullWidth label={t("בחירת דג")} value={value.fish ?? ''} onChange={(e) => onChange({ ...value, fish: e.target.value })}>
        {buildYourOwn.fish.map((f) => <MenuItem key={f.name} value={f.name}>{t(f.name)}{f.price ? ` (+₪${f.price})` : ''}</MenuItem>)}
      </TextField>}
      {(!roll.singleChoice || value.base === 'veggie') && <Box component="fieldset" sx={{ border: 0, p: 0, m: 0 }}>
        <Typography component="legend" sx={{ fontWeight: 700 }}>
          {roll.singleChoice ? t('בחרו תוספת אחת') : promo ? t("בחרו {0} תוספות", limit) : t("בחרו עד {0} תוספות (לפחות אחת)", limit)}
        </Typography>
        <FormGroup sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
          {buildYourOwn.vegetables.map((v) => <FormControlLabel key={v} label={t(v)} control={<Checkbox
            checked={value.vegetables.includes(v)} disabled={!value.vegetables.includes(v) && value.vegetables.length >= limit}
            onChange={(_, checked) => onChange({ ...value, vegetables: checked ? [...value.vegetables, v] : value.vegetables.filter((s) => s !== v) })}
          />} />)}
        </FormGroup>
      </Box>}
      {(['wrap', 'coating'] as const).map((key) => <TextField key={key} select fullWidth label={key === 'wrap' ? t('מעטפה בתוספת תשלום') : t('ציפוי בתוספת תשלום')}
        value={value[key] ?? ''} onChange={(e) => onChange({ ...value, [key]: e.target.value || undefined })}>
        <MenuItem value="">{t("ללא תוספת")}</MenuItem>
        {(key === 'wrap' ? buildYourOwn.wraps : buildYourOwn.coatings).map((a) => <MenuItem key={a.name} value={a.name}>{t(a.name)} {a.price}</MenuItem>)}
      </TextField>)}
    </>
  );
}
