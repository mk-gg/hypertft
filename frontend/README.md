# HyperTFT frontend

Vite + React + TypeScript + Tailwind v4. Calm, content-first UI with light/dark themes.

```sh
npm install
npm run dev      # http://localhost:4321
npm run build
```

Set `VITE_TFT_API_URL` (in `.env`) to the API base URL; it defaults to `http://localhost:8000`.

## Set-agnostic by design

- The roster comes from `GET /meta/set`; the cost filter and cost colours are built from its
  `costs` array (`src/lib/costs.ts` scales to any number of tiers).
- `/comp/suggest` gets unit `key`s. Names coming back from the API are resolved against the
  roster by key, id or display name (`src/lib/roster.tsx`).
- Empty or broken icons fall back to initials on a cost-tinted tile (`src/components/Icon.tsx`).
- A subtle notice shows while `/meta/set` reports `complete: false`.
