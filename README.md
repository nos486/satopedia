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

## 3D scenes

Every scene is loaded on its own through `SceneFrame`, which shows a 2D stand-in without WebGL. The calculations behind the pages are plain functions in `src/lib`, with tests in `tests/unit`.

The Earth textures in `public/earth` and the city list in `src/data/cities.json` are generated. The scripts in `scripts/assets` say how and from what.

The home page is one 3D scene in `src/components/film`. `shots.ts` holds the camera views, and `director.ts` decides between the film, the visitor's own look around the globe and the flights from one to the other. Its still pictures in `public/film` are drawn by `scripts/assets/build-film-stills.mjs`, which has to run again after a change to the film.

Close to the globe, `ground.ts` lays satellite pictures over real mountains. They are downloaded by the browser: [Sentinel-2 cloudless 2016](https://s2maps.eu) by EOX (CC BY 4.0; later years are CC BY-NC-SA, so do not switch without checking) and the heights of [Terrain Tiles](https://registry.opendata.aws/terrain-tiles) on AWS. Both have to be named while they are in sight. These servers see which part of the Earth is asked for. So that they do not learn the visitor's city, only coarse tiles are fetched around it by themselves (`REGION` in `film.ts`), and sharp ones only where the visitor zooms in. Without them the globe keeps its own picture.

The sky over the visitor's city (`/sky`) is in `src/components/sky`, where `sky-view.tsx` is the view for mounting inside another scene, and its calculations are in `src/lib/sky`. Everything is computed in the browser, so the visitor's place never leaves it. The stars and constellation lines in `public/sky` come from [d3-celestial](https://github.com/ofrohn/d3-celestial) through `scripts/assets/build-stars.mjs`.

The models of satellites and city landmarks are drawn by code in `src/models`, from known shapes and sizes; no model file is downloaded. `catalog.ts` lists the satellites' models and chooses one for a satellite, `landmarks.ts` lists the buildings, and the shapes are in `craft/` and `places/`. To add one, write its function, list it, and name it in `load.ts`. All of them can be seen at `/models`.

The lessons are MDX files in `content/lessons`, one for each language.

## Database

Tables are defined in `src/db/schema.ts`. After changing them, run `npm run db:generate -- --name what_changed` and commit the new file in `migrations/`.

Every change to satellites and transponders goes through `applyChanges` in `src/server/changes.ts`, which writes the data and its history together.

## Satellite data

The list comes from [GCAT](https://planet4589.org/space/gcat/) (J. McDowell, CC BY 4.0) and measured positions from [CelesTrak](https://celestrak.org/). The code is in `src/server/sync/`: it reads the files, matches them with the saved satellites and leaves uncertain matches to the admin at `/admin/sync`. Fields that an admin edited are never overwritten. The schedules are in `schedule.config.ts`.

The table `satellites` holds the geostationary ring. Satellites of every other orbit are in `spacecraft`, which each GCAT sync replaces; families of 100 or more, such as Starlink, are one row with `members` set. Descriptions come from Wikipedia and pictures from Wikimedia Commons, found through Wikidata by launch number (`src/server/sync/wikimedia.ts`). They are read a few at a time by the ten-minute schedule, because Wikimedia limits how often it can be asked. Only pictures in the public domain or under CC0, CC BY or CC BY-SA are used, and the site serves its own copies from `photos`. What an admin writes, uploads or chooses at `/admin/encyclopedia` is in `content` and wins over all of these.

The sky needs orbits that are only days old. `src/server/sync/sky.ts` reads them into `sky_orbits`: the path of the space station from NASA, the brightest satellites from CelesTrak's "visual" group, many others from [SatNOGS](https://db.satnogs.org/) (CC BY-SA 4.0) and the GPS almanac from the US Coast Guard. `src/server/sky.ts` picks what the browser gets. An admin can upload the CelesTrak file at `/admin/sync` when that server does not answer. Elements older than ten days are not shown.

## Text

All visible text lives in `messages/fa.json` and `messages/en.json`. Both files must have the same keys.

The Vazirmatn font in `src/fonts` is under the SIL Open Font License (`src/fonts/OFL.txt`).

The admin panel is Persian only; its text is in `src/admin/text.ts`.
