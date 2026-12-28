# Satopedia

دایرةالمعارف سه‌بعدی ماهواره‌های تلویزیونی، به فارسی و انگلیسی.

A 3D encyclopedia of television satellites, in Persian and English.

## Run it

Needs Node.js 22.18 or later.

```sh
npm ci
npm run db:migrate:local   # creates the local database
npm run dev                # http://localhost:3000
```

The admin panel is at `/admin`. The first login is `admin` / `admin` and leads straight to choosing a new password.

## Deploy

The site runs on Cloudflare Workers with a D1 database. The steps are in [docs/deploy.md](docs/deploy.md) (Persian).

## Checks

```sh
npm run build          # fails if a translation key is missing or empty
npm run lint           # fails on text written directly in a component
npm run typecheck
npm test               # runs against a real local D1 database
npx playwright install chromium   # once
npm run test:e2e       # runs the build in the local Workers runtime; needs a build first
```

## Database

Tables are defined in `src/db/schema.ts`. After changing them, run `npm run db:generate -- --name what_changed` and commit the new file in `migrations/`.

Every change to satellites and transponders goes through `applyChanges` in `src/server/changes.ts`, which writes the data and its history together.

## Text

All visible text lives in `messages/fa.json` and `messages/en.json`. Both files must have the same keys.

The Vazirmatn font in `src/fonts` is under the SIL Open Font License (`src/fonts/OFL.txt`).

The admin panel is Persian only; its text is in `src/admin/text.ts`.
