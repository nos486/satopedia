# بالا آوردن Satopedia در Cloudflare

سایت روی یک Worker اجرا می‌شود و داده‌اش در یک دیتابیس D1 است. به Node.js نسخه 22.18 یا بالاتر نیاز داری.

## قبل از شروع: طرح حساب

طرح رایگان Workers برای هر درخواست فقط [۱۰ میلی‌ثانیه پردازش](https://developers.cloudflare.com/workers/platform/limits/) می‌دهد. بررسی رمز ادمین در آزمایش محلی حدود ۱۵۰ میلی‌ثانیه طول کشید، پس ورود به پنل روی طرح رایگان احتمالاً خطا می‌دهد. برای پنل، طرح [Workers Paid](https://developers.cloudflare.com/workers/platform/pricing/) با حداقل ۵ دلار در ماه لازم است.

## بار اول

1. کد را بگیر و وارد حساب Cloudflare شو:

   ```sh
   git clone https://github.com/nos486/satopedia.git
   cd satopedia
   npm ci
   npx cf auth login
   ```

2. دیتابیس را بساز:

   ```sh
   npx cf d1 create --name satopedia
   ```

3. مقدار `uuid` را از خروجی بردار و در فایل `database.config.ts` به‌جای مقدار `DATABASE_ID` بگذار. این شناسه محرمانه نیست. تغییر را commit کن تا دفعه بعد هم بماند.

4. جدول‌ها را بساز:

   ```sh
   npm run db:migrate
   ```

5. سایت را منتشر کن:

   ```sh
   npm run deploy
   ```

   نشانی سایت، که به `workers.dev` ختم می‌شود، در خروجی نوشته می‌شود.

6. **همان لحظه** به `/admin` برو، با `admin` و رمز `admin` وارد شو و رمز را عوض کن. تا این کار را نکنی، هر کسی که نشانی را بداند می‌تواند زودتر از تو وارد شود.

## دامنه خودت

در داشبورد Cloudflare به **Workers & Pages** برو، `satopedia` را باز کن و از **Settings** بخش دامنه‌ها، دامنه را اضافه کن. DNS دامنه باید روی همان حساب Cloudflare باشد.

## به‌روزرسانی

```sh
git pull
npm ci
npm run db:migrate
npm run deploy
```

`db:migrate` فقط تغییرهای جدید جدول‌ها را اجرا می‌کند و اجرای دوباره‌اش ضرری ندارد.

## اگر رمز ادمین گم شد

این دستور حساب ادمین را پاک می‌کند. ورود بعدی دوباره با `admin` و `admin` است، پس فوری وارد شو و رمز را عوض کن.

```sh
npx cf d1 query <DATABASE_ID> --sql "DELETE FROM sessions; DELETE FROM admin_users; DELETE FROM login_attempts;"
```

## پشتیبان

- دکمه «پشتیبان دیتابیس» در صفحه اول پنل، یک فایل SQL از ماهواره‌ها، ترانسپوندرها، کانال‌ها و تاریخچه می‌دهد.
- خود D1 هم می‌تواند دیتابیس را به یک زمان قبلی برگرداند: تا ۳۰ روز در طرح پولی و ۷ روز در طرح رایگان ([Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)).
