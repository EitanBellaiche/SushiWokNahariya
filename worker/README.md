# הגדרת Cloudflare: Durable Object, אדמין ומספרי הזמנות

האתר (Cloudflare Pages) שומר את כל המידע הקבוע ב-Durable Object אחד, שנמצא ב-Worker נפרד בשם `sushiwok-state`:

- השינויים שבוצעו באדמין
- מונה ההזמנות
- רשומות קצרות למניעת הזמנה כפולה (נשמרות ל-24 שעות, בלי פרטי לקוח)
- חיבורי האדמין והגבלת ניסיונות ההתחברות

ה-Worker מתאים למסלול החינמי, כי Durable Objects מבוססי SQLite כלולים בו. אין לו כתובת ציבורית, ורק פרויקט ה-Pages ניגש אליו.

**סדר הפעולות חשוב.** קודם מגדירים את ה-Worker ואת ה-binding, ורק אחר כך פורסים את גרסת האתר החדשה. בלי ה-binding, ה-API מחזיר שגיאה ולא מקבל הזמנות. כך לא יינתנו מספרי הזמנות שלא נשמרים.

## 1. פריסת ה-Worker (פעם אחת)

```sh
cd worker
npx wrangler@4 login          # נפתח דפדפן להתחברות לחשבון Cloudflare
npx wrangler@4 deploy         # יוצר את ה-Worker sushiwok-state ואת ה-Durable Object SushiWokState
```

## 2. פרטי ההתחברות לאדמין (Secrets של ה-Worker)

הסיסמה עצמה לא נשמרת בשום מקום. נשמר רק hash שלה (PBKDF2-SHA256).

```sh
# מהתיקייה הראשית של הפרויקט. הסיסמה לא מוצגת בזמן ההקלדה, ונדרשים לפחות 12 תווים.
npm run admin:hash-password
# יודפס: ADMIN_PASSWORD_HASH=pbkdf2-sha256$100000$...

cd worker
npx wrangler@4 secret put ADMIN_USERNAME        # מקלידים את שם המשתמש
npx wrangler@4 secret put ADMIN_PASSWORD_HASH   # מדביקים רק את הערך שאחרי "ADMIN_PASSWORD_HASH="
```

אפשר לעשות את אותו הדבר גם בלוח הבקרה: **Workers & Pages → sushiwok-state → Settings → Variables and Secrets → Add**. יש לבחור בסוג **Secret**.

כדי להחליף סיסמה, מריצים שוב את שתי הפקודות. אין צורך לפרוס מחדש את האתר.

## 3. חיבור פרויקט ה-Pages ל-Durable Object (Binding)

בלוח הבקרה: **Workers & Pages → (פרויקט האתר) → Settings → Bindings → Add → Durable Object namespace**

| שדה | ערך |
|---|---|
| Variable name | `STATE` |
| Durable Object namespace | `SushiWokState` (מה-Worker `sushiwok-state`) |

- יש להוסיף את ה-binding בסביבת **Production**.
- בסביבת **Preview** מומלץ **לא** להוסיף אותו. אחרת גרסאות בדיקה יקבלו הזמנות וישנו את מונה ההזמנות האמיתי.

## 4. פריסת האתר

רק אחרי שלבים 1–3 ממזגים את הענף ופורסים את האתר. ה-binding נכנס לתוקף בפריסה הבאה.

## 5. בדיקה אחרי הפריסה

1. פותחים את `https://www.sushiwoknahariya.com/api/state`. צריך להופיע JSON שמתחיל ב-`{"version":`.
2. נכנסים ל-`https://www.sushiwoknahariya.com/admin` ומתחברים.
3. שולחים הזמנת בדיקה. היא צריכה לקבל את מספר `001`.

## מגבלות המסלול החינמי, והערכת שימוש

- כל טעינת עמוד היא בקשה אחת ל-Function ובקשה אחת ל-Durable Object.
- עמוד פתוח בודק כל 2 דקות אם ההזמנות הושהו.
- המכסה החינמית היא 100,000 בקשות ביום, הרבה מעבר לתנועה של מסעדה אחת.
- בדיקת הסיסמה רצה בתוך ה-Durable Object, כי שם מגבלת זמן המעבד גבוהה יותר מאשר ב-Pages Function.

## פיתוח מקומי

- `npm run dev` ו-`npm start` שומרים את המידע בקובץ `.data/sushiwok-state.json`, עם כתיבה אטומית. אפשר לשנות את המיקום עם `STATE_FILE`.
- פרטי ההתחברות נלקחים ממשתני הסביבה `ADMIN_USERNAME` ו-`ADMIN_PASSWORD_HASH`.
- הרצה מלאה עם Durable Object אמיתי:
  - `cd worker && npx wrangler@4 dev --port 8790 --var ADMIN_USERNAME:... --var ADMIN_PASSWORD_HASH:...`
  - ובמקביל, מהתיקייה הראשית: `npm run build && npx wrangler@4 pages dev dist --do STATE=SushiWokState@sushiwok-state`
