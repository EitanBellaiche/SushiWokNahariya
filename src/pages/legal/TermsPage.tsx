import { useTranslation } from '../../i18n/LocaleContext';
import { Typography, Box } from '@mui/material';
import { LegalLayout } from './LegalLayout';
import { BUSINESS } from '../../data/business';

export function TermsPage() {
  const t = useTranslation();
  return (
    <LegalLayout path="/terms">
      <Typography>{t("תנאים אלה חלים על השימוש באתר") + " "}{BUSINESS.name}{" " + t("ועל תהליך יצירת הזמנה דרכו. שימוש באתר ובתהליך ההזמנה מהווה הסכמה לתנאים אלה.")}</Typography>

      <Typography component="h2">{t("התפריט והמחירים")}</Typography>
      <Typography>{t("התפריט, המחירים והזמינות המוצגים באתר מעודכנים ככל האפשר, אך עשויים להשתנות ללא הודעה מוקדמת, לרבות עקב זמינות מלאי או שינויי תפריט. תמונות המנות והמבצעים באתר הן להמחשה בלבד, והמנה בפועל עשויה להיות שונה מהמוצג בהן, לרבות במראה, בגודל, בכמות, בהגשה ובמרכיבים. פרטי המנה הקובעים הם אלה המופיעים בתיאור המנה ובאישור ההזמנה.")}</Typography>

      <Typography component="h2">{t("איך ההזמנה נוצרת ונשלחת")}</Typography>
      <Typography>{t("האתר מאפשר לבנות הזמנה מהתפריט. בסיום התהליך, האתר יוצר עבורכם הודעת WhatsApp מסודרת הכוללת את פרטי ההזמנה ופרטי הקשר שהזנתם, ופותח את WhatsApp כדי שתוכלו לשלוח אותה לבית העסק.")}</Typography>
      <Typography>
        <strong>{t("פתיחת WhatsApp בלבד אינה מהווה הוכחה לכך שההזמנה נשלחה.")}</strong>{" " + t("יש ללחוץ בפועל על \"שליחה\" בתוך WhatsApp כדי שההודעה תגיע לבית העסק. הזמנה שנוצרה באתר אך לא נשלחה בפועל ב-WhatsApp אינה מתקבלת ואינה ידועה לבית העסק.")}</Typography>
      <Typography>
        <strong>{t("הזמנה תיחשב מאושרת רק לאחר קבלת אישור מפורש מבית העסק")}</strong>{t(", בין אם בהודעה חוזרת ב-WhatsApp ובין אם בשיחת טלפון. יצירת ההזמנה באתר, כשלעצמה, אינה מהווה קיבול או אישור של ההזמנה על ידי בית העסק.")}</Typography>

      <Typography component="h2">{t("תשלום")}</Typography>
      <Typography>{t("אין צורך בתשלום באתר. לאחר שליחת ההזמנה, בית העסק יצור איתכם קשר לצורך אישור ההזמנה והסדרת התשלום. באתר אין סליקת כרטיסי אשראי ולא נאספים פרטי אמצעי תשלום כלשהם.")}</Typography>

      <Typography component="h2">{t("יצירת קשר, שינויים וחוסרים")}</Typography>
      <Typography>{t("בית העסק עשוי ליצור עמכם קשר, בטלפון או ב-WhatsApp, בנוגע להחלפות, מנה חסרה, תיאום משלוח, תיאום תשלום, או כל הבהרה אחרת הנדרשת לשם ביצוע ההזמנה כראוי.")}</Typography>

      <Typography component="h2">{t("אחריות הלקוח לפרטים שנמסרו")}</Typography>
      <Typography>{t("הלקוח אחראי להזין פרטי קשר, פרטי הזמנה וכתובת נכונים ומדויקים. אי-דיוק בפרטים עלול לעכב את ההזמנה או למנוע את ביצועה.")}</Typography>

      <Typography component="h2">{t("טעויות סבירות")}</Typography>
      <Typography>{t("במקרה של טעות סבירה במחיר או בתיאור מנה שהתגלתה בטרם אישור ההזמנה, בית העסק יפעל ליידע את הלקוח ולתאם עמו את המשך ההזמנה בהתאם.")}</Typography>

      <Typography component="h2">{t("שינויים בתנאים")}</Typography>
      <Typography>{t("תנאים אלה עשויים להתעדכן מעת לעת בהתאם לשינויים באתר או בתהליך ההזמנה.")}</Typography>

      <Typography component="h2">{t("יצירת קשר")}</Typography>
      <Typography>{t("לשאלות בנוגע לתנאים אלה ניתן לפנות בטלפון")}{' '}
        <Box component="a" href={`tel:${BUSINESS.phone}`}>
          {BUSINESS.phoneDisplay}
        </Box>{' '}{t("או ב-WhatsApp.")}</Typography>
    </LegalLayout>
  );
}
