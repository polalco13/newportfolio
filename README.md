# polalco.com

[![CI](https://github.com/polalco13/newportfolio/actions/workflows/ci.yml/badge.svg)](https://github.com/polalco13/newportfolio/actions/workflows/ci.yml)

My personal site, one page with two channels. The landing page draws the ALCO logo as a two-channel signal with two doors: the left channel is ALCO, the DJ, and the right one is Pol, the engineer. Each door downloads its PDF directly, the DJ portfolio or the CV.

**Live:** [polalco.com](https://www.polalco.com)

![The landing page: the ALCO logo lit by stage lights in the haze, with a download door for the DJ portfolio and one for the CV](docs/screenshot.jpg)

The `/alco` and `/dev` sub-sites are still in the code but have not been published since 29 November 2026 (`PUBLISHED` in `shared/site.ts`).

## Run it locally

```bash
pnpm install
pnpm preview       # builds with Astro and serves it through the Worker at http://127.0.0.1:8790
pnpm preview:lan   # the same, reachable on the local network to try it on a phone
pnpm dev           # Astro only, with hot reload (no Worker: the PDFs are under /files/)
pnpm test          # tests the Worker (languages, redirects, PDF headers and the counter)
pnpm og            # regenerates the share images: the landing page and, per language, /alco and /dev (needs Google Chrome)
```

## How it's built

- **`src/`** Static Astro. Interface copy lives in `src/content/copy.ts`; each PDF's size is read at build time.
- **`src/data/`** The sub-sites' content (services, brands, photos, projects, experience, stack, lab) in YAML with a schema (`src/content.config.ts`). How to add each kind of entry: `src/data/README.md`.
- **The two sub-sites**, `src/components/AlcoPage.astro` (by night) and `DevPage.astro` (by day), are the same page under a different light, inside `src/layouts/Channel.astro`. Each has its own opening: "At this hour" on /alco (`AtThisHour`: the time in Barcelona, what is playing right now at each kind of event and the night hour by hour) and "I need someone who…" on /dev (`NeedSomeone`: a sentence with a drop-down that shows the projects for that kind of work). Everything else is shared from `src/components/sub/`: the bar with the DJ | Engineer switch and the Barcelona clock (`TopBar`), "How I work" (`Intro`), the scrolling strip of names (`Marquee`), tagged photos (`TaggedTiles`), the draggable row (`DragRow`), the form that drafts an email (`Visit`) and the back of the card with the full-width brand (`BackCard`).
- **`src/scripts/subweb.ts`** Shared behaviour: entrances, the bar that hides on scroll, the clock, headings that fill their width, dragging and the form. `src/styles/subweb.css` holds the tokens and the page-to-page transitions (view transitions between the landing page, /alco and /dev).
- **`src/scripts/beam.ts`** The logo: a filled neon sign on a canvas that lights up on entry and takes the colour of the spotlight pointing at it. Without JavaScript, or with reduced motion, you get the SVG from `src/components/AlcoTrace.astro`.
- **`src/scripts/haze.ts`** The background: haze and three spotlights with their own programme, in a WebGL shader. Without WebGL, the CSS blobs from `src/components/Haze.astro` remain.
- **`src/scripts/stage.ts`** Where the spotlights point, shared by the background and the logo.
- **`src/scripts/peluche.ts`** The 3D plush toy that keeps watch from the O (three.js, loaded after the entrance). The model is `public/models/peluche.glb`.
- **`src/pages/work.astro`** and **`src/scripts/work-stage.ts`** `/work`, six products followed end to end. A fixed three.js stage where each project's object travels down the layers of its system as you read.
- **`shared/site.ts`** Languages, pages, redirects, documents and language choice, shared with the Worker and the middleware.
- **`worker/index.ts`** Picks the language for `/` from `Accept-Language` (without redirecting), redirects /alco, /dev and /cv to their PDF, and serves and counts /alco.pdf and /cv.pdf in Workers Analytics Engine: document, source, ref, country and language, with no IP and no cookies.
- **`public/files/`** The PDFs.

## Routes

| URL | What it is |
| --- | --- |
| `/` | The landing page with the two doors, which download the PDFs, in the browser's language |
| `/es`, `/ca`, `/en` | The same with a fixed language (the language picker links here) |
| `/work` | Six products followed end to end (not indexed) |
| `/alco`, `/dev`, `/cv` (and with a language) | Redirect (302) to `/alco.pdf` or `/cv.pdf` |
| `/alco.pdf`, `/cv.pdf` | The documents; `?src=` (ig, li, qr, mail…) and `?ref=` record where the download came from |
| `/privacidad`, `/ca/privacitat`, `/en/privacy` | Privacy |
| `/sitemap.xml` | Sitemap with the language alternates (`src/pages/sitemap.xml.ts`), linked from `robots.txt` |

## Deployment

polalco.com is deployed on **Vercel** from `main`: `vercel.json` (static Astro, URLs without `.html`, the PDF routes and the /alco, /dev and /cv redirects) and `middleware.ts`, which does the same as the Worker for `/`. There is no download counter on Vercel. `vercel.json` also sets long caching for `/_astro/` (fingerprinted files) and the security headers.

The Cloudflare Worker (`worker/`, `wrangler.jsonc`) stays for `pnpm preview` and in case the site moves to Cloudflare; the counter would then need to be described again on the privacy page.

## Stack

Astro · TypeScript · three.js · WebGL · Cloudflare Workers · Vercel
