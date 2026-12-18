# Matchboxd

Compare two Letterboxd profiles to see how your film tastes line up.

Enter two Letterboxd handles, profile URLs, or `boxd.it` links to calculate a compatibility score across shared films, surface mutual favorites, spot your biggest rating disagreements, and pick something to watch from both watchlists.

## Features

- **Taste Compatibility & Showreel:** Scores how closely two profiles align based on shared rated films, with a short animated breakdown before the full dashboard.
- **Mutual Favorites & Hot Takes:** Separates films you both loved from the ones where your ratings diverged the most.
- **Cinema Synergy:** Finds the directors and actors that appear most frequently across your shared films.
- **Watchlist Roulette:** Pulls unwatched titles from both watchlists (prioritizing films on both lists) into a 6-shot roulette picker.
- **Shareable Match Card:** Exports a downloadable PNG summary card rendered via HTML5 Canvas with a QR link back to the comparison.
- **EN / TR Support:** Full English and Turkish interface.

## Stack

- **Frontend:** Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, Framer Motion
- **Scraping & Parsing:** Puppeteer (`puppeteer-extra` + `stealth`), Cheerio, `fast-xml-parser` (RSS fallback)
- **Caching & Analytics:** In-memory request/profile cache + optional Firebase/Firestore film metadata cache

## Running Locally

```bash
npm install
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000).

To run a production build locally:

```bash
npm run build
npm start
```

### Docker

```bash
docker build -t matchboxd .
docker run -p 3000:3000 matchboxd
```

---

*Not affiliated with or endorsed by Letterboxd.*
