# Enron Email Search: frontend

A React / Next.js (App Router) app in TypeScript for searching the indexed Enron emails, styled with Tailwind CSS.

## Features

- **Search:** by keyword, email address or date, with an excerpt around the first match and matching terms highlighted.
- **Download:** save any result as a text file.
- **Reading:** click a result to open the full email with all its recipients.
- **Pagination:** 100 results per page with previous and next buttons. Paging currently happens in the browser, because the Search API returns all matches.
- **Tidy results:** identical copies of an email are grouped into one row, and clicking the date header switches between newest and oldest first.
- **Navigation:** click any address to search for it. The search is kept in the URL (`?q=`), so reload, back, forward and shared links work.
- **Loading and error states:** managed with the `useState` and `useEffect` hooks. Skeleton rows show while results load, and failed requests show an error card.
- **Light and dark theme:** light, dark or system, using `next-themes`. The choice is remembered between visits.

## Run it locally

You need Node.js 20 or newer and the Search API on http://localhost:5284. The easiest way to get the backend is to run this from the repository root:

```sh
docker compose up --build searchapi emailcleaner
```

Then, in this folder:

```sh
npm ci
npm run dev
```

Open http://localhost:3000. If the whole Compose stack is already running, stop its frontend first with `docker compose stop frontend` to free the port.

The API address is set in `app/page.tsx`. The routes under `app/api/` return mock data and are not used by the page. To import emails, see the [root README](../README.md#how-to-run-it).
