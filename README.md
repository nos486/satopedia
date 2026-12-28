# Satopedia

دایرةالمعارف سه‌بعدی ماهواره‌های تلویزیونی، به فارسی و انگلیسی.

A 3D encyclopedia of television satellites, in Persian and English.

## Run it

Needs Node.js 22.18 or later.

```sh
npm ci
npm run dev            # http://localhost:3000
```

With Docker: `docker compose up --build`

## Checks

```sh
npm run build          # fails if a translation key is missing or empty
npm run lint           # fails on text written directly in a component
npm run typecheck
npm test
npx playwright install chromium   # once
npm run test:e2e       # needs a build first
```

## Text

All visible text lives in `messages/fa.json` and `messages/en.json`. Both files must have the same keys.

The Vazirmatn font in `src/fonts` is under the SIL Open Font License (`src/fonts/OFL.txt`).
