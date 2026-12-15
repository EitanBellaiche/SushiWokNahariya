import { useTranslation } from '../i18n/LocaleContext';
import { Button, IconButton, Stack, Typography, alpha } from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import RemoveRoundedIcon from '@mui/icons-material/RemoveRounded';
import { useCart } from '../cart/CartContext';
import { MAX_QUANTITY } from '../dishes/configuration';
import { useDishDetails } from '../dishes/DishDetailsContext';
import { COLORS } from '../theme';

type AddToCartButtonProps = {
  productId: string;
  name: string;
  unitPrice?: number;
  fullWidth?: boolean;
  /** Icon-only pill, for tight single-line rows (e.g. drinks). Becomes a live +/- stepper once the item is in the cart. */
  compact?: boolean;
};

/** Dish details entry point; compact drinks retain their existing quick-add stepper. */
export function AddToCartButton({ productId, name, unitPrice, fullWidth, compact }: AddToCartButtonProps) {
  const t = useTranslation();
  const { addLine, items, updateQuantity, storeOpen } = useCart();
  const openDish = useDishDetails();
  if (unitPrice == null) return null;

  const handleClick = () => {
    if (!storeOpen) return;
    addLine({ productId, name, unitPrice });
  };

  if (compact) {
    // Items with no configurable options (like drinks) always land on the
    // same cart line, so this line's quantity is exactly "how many of this
    // are in the cart" — show it directly instead of a plus button that
    // silently keeps incrementing with no visible count.
    const line = items.find((l) => l.productId === productId && l.options.length === 0 && !l.notes);

    if (line) {
      return (
        <Stack
          direction="row"
          alignItems="center"
          spacing={0}
          sx={{ border: '1px solid', borderColor: alpha(COLORS.red, 0.5), borderRadius: 999, flexShrink: 0 }}
        >
          <IconButton
            onClick={() => updateQuantity(line.lineId, line.quantity - 1)}
            aria-label={t("הפחת כמות של {0}", t(name))}
            size="small"
            sx={{ width: 30, height: 30, color: COLORS.red }}
          >
            <RemoveRoundedIcon fontSize="small" />
          </IconButton>
          <Typography sx={{ minWidth: 16, textAlign: 'center', fontWeight: 700, fontSize: '0.82rem', color: COLORS.white }}>
            {line.quantity}
          </Typography>
          <IconButton
            disabled={!storeOpen || line.quantity >= MAX_QUANTITY}
            onClick={() => updateQuantity(line.lineId, line.quantity + 1)}
            aria-label={t("הוסף עוד {0} להזמנה", t(name))}
            data-testid={`add-to-cart-${productId}`}
            size="small"
            sx={{ width: 30, height: 30, color: COLORS.red }}
          >
            <AddRoundedIcon fontSize="small" />
          </IconButton>
        </Stack>
      );
    }

    return (
      <IconButton
        onClick={handleClick}
        disabled={!storeOpen}
        aria-label={t("הוסף {0} להזמנה", t(name))}
        data-testid={`add-to-cart-${productId}`}
        size="small"
        sx={{
          width: 32,
          height: 32,
          color: COLORS.red,
          bgcolor: alpha(COLORS.red, 0.1),
          border: '1px solid',
          borderColor: alpha(COLORS.red, 0.5),
          flexShrink: 0,
          '&:hover': { bgcolor: alpha(COLORS.red, 0.18) },
        }}
      >
        <AddRoundedIcon fontSize="small" />
      </IconButton>
    );
  }

  return (
    <Button
      onClick={(event) => { event.stopPropagation(); openDish(productId); }}
      size="small"
      fullWidth={fullWidth}
      aria-label={t("פרטים והתאמה: {0}", t(name))}
      aria-haspopup="dialog"
      data-testid={`add-to-cart-${productId}`}
      startIcon={<AddRoundedIcon fontSize="small" />}
      sx={{
        alignSelf: 'flex-start',
        minHeight: 38,
        px: 1.75,
        borderRadius: 999,
        fontSize: '0.8rem',
        fontWeight: 700,
        color: COLORS.red,
        bgcolor: alpha(COLORS.red, 0.1),
        border: '1px solid',
        borderColor: alpha(COLORS.red, 0.5),
        transition: 'background-color 0.15s ease',
        '& .MuiButton-startIcon': { ml: 0.5, mr: 0 },
        '&:hover': { bgcolor: alpha(COLORS.red, 0.18) },
      }}
    >{t("פרטים והתאמה")}</Button>
  );
}
