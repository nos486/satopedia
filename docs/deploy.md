# بالا آوردن Satopedia در Cloudflare

سایت روی یک Worker اجرا می‌شود و داده‌اش در یک دیتابیس D1 است. همه کارها از [داشبورد Cloudflare](https://dash.cloudflare.com) انجام می‌شود و بعد از راه‌اندازی، هر push به `main` سایت را خودکار منتشر می‌کند.

## قبل از شروع: طرح حساب

طرح رایگان Workers برای هر درخواست فقط [۱۰ میلی‌ثانیه پردازش](https://developers.cloudflare.com/workers/platform/limits/) می‌دهد. بررسی رمز ادمین در آزمایش محلی حدود ۱۵۰ میلی‌ثانیه طول کشید، پس پنل به طرح [Workers Paid](https://developers.cloudflare.com/workers/platform/pricing/) نیاز دارد.

## بار اول

1. **دیتابیس:** در داشبورد یک دیتابیس D1 با نام `satopedia` بساز و شناسه‌اش (Database ID) را کپی کن.

2. **شناسه:** در GitHub فایل `database.config.ts` را روی شاخه `main` ویرایش کن و شناسه را به‌جای مقدار `DATABASE_ID` بگذار. این شناسه محرمانه نیست.

3. **Worker:** به **Workers & Pages** برو، **Create application** را بزن و مخزن `satopedia` را از GitHub وصل کن. نوع پروژه Worker است، نه Pages. نام Worker را `satopedia` بگذار و این مقدارها را وارد کن:

   | تنظیم | مقدار |
   | --- | --- |
   | Production branch | `main` |
   | Build command | `npx cf build` |
   | Deploy command | `npm run db:migrate && npx cf deploy --prebuilt` |
   | متغیر build به نام `NODE_VERSION` | `24` |

4. **دسترسی توکن:** توکنی که Cloudflare برای build می‌سازد به D1 دسترسی ندارد. مجوز **D1: Edit** را به آن اضافه کن، وگرنه ساختن جدول‌ها خطا می‌دهد.

5. **شاخه‌های دیگر:** build را برای شاخه‌های غیر از `main` خاموش کن. پیش‌نمایش آن شاخه‌ها به همین دیتابیس اصلی وصل می‌شود.

6. **رمز ادمین:** بلافاصله بعد از اولین انتشار موفق به `/admin` برو، با `admin` و رمز `admin` وارد شو و رمز را عوض کن. تا این کار را نکنی، هر کسی که نشانی را بداند می‌تواند زودتر از تو وارد شود.

7. **داده:** از «ورود فایل» اول فایل ماهواره‌ها و بعد فایل ترانسپوندرها را وارد کن.

## دامنه خودت

در تنظیمات Worker، بخش دامنه‌ها، دامنه را اضافه کن. DNS دامنه باید روی همان حساب Cloudflare باشد.

## به‌روزرسانی

هر commit روی `main` سایت را دوباره می‌سازد. جدول‌های تازه هم قبل از انتشار خودکار ساخته می‌شوند.

## انتشار از ترمینال

اگر نخواستی از داشبورد استفاده کنی، با Node.js نسخه 22.18 یا بالاتر:

```sh
npm ci
npx cf auth login
npm run db:migrate
npm run deploy
```

## اگر رمز ادمین گم شد

این دستورها حساب ادمین را پاک می‌کنند. در داشبورد، آن‌ها را در کنسول دیتابیس D1 اجرا کن. ورود بعدی دوباره با `admin` و `admin` است، پس فوری وارد شو و رمز را عوض کن.

```sql
DELETE FROM sessions;
DELETE FROM admin_users;
DELETE FROM login_attempts;
```

## پشتیبان

- دکمه «پشتیبان دیتابیس» در صفحه اول پنل، یک فایل SQL از ماهواره‌ها، ترانسپوندرها، کانال‌ها و تاریخچه می‌دهد.
- خود D1 هم می‌تواند دیتابیس را به یک زمان قبلی برگرداند: تا ۳۰ روز در طرح پولی و ۷ روز در طرح رایگان ([Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)).
