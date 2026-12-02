# The NMA Hunt

A mobile treasure hunt for the NMA Digital Platforms team. Teams of two solve six riddles in any order. At each location they take a photo with both of them in it and tick the clue off. They then bring their phone back and use **Show & tell** to show their photos.

It's a static site (`public/`) served by Cloudflare Workers static assets. It has no backend. Each phone keeps its own progress in `localStorage` and its photos in IndexedDB. **Reset** clears both.

The clues live in the `CLUES` array at the top of `public/app.js`. Answers aren't in the app because players can read the page source.

## Run locally

```sh
npx wrangler dev
```

## Deploy

```sh
npx wrangler login     # once
npx wrangler deploy
```
