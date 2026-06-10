# rec_o

A modern web application for exploring music recommendations using artist and album data. Built with Next.js and React, rec_o supports two input modes for generating personalized recommendations.

**Live Demo:** [rec-o-next.vercel.app](https://rec-o-next.vercel.app)

## Overview

rec_o provides an intuitive interface for music discovery with the following key capabilities:

- **Artist & Album Recommendations** – Separate tabs for artist and album-based suggestions
- **Dual Input Modes** – Manual search or ListenBrainz profile lookups
- **Blacklist Support** – Exclude items from recommendations
- **Theme Support** – Light and dark mode
- **MusicBrainz Integration** – Direct links to artist and album pages
- **Responsive Design** – Mobile-friendly interface with Tailwind CSS

## Project Background

rec_o was created as a **2-week bootcamp project** in data science. It evolved from an initial [Streamlit frontend](https://github.com/GuerillaUmNeon/rec_o-front) that demonstrated the core concept but revealed limitations in scalability and user experience. This Next.js version was built to overcome those constraints and provide a more robust, feature-rich application.

## Tech Stack

- **Framework:** [Next.js 16.2.7](https://nextjs.org/) – React framework with API routes and SSR
- **Language:** [TypeScript 5](https://www.typescriptlang.org/) – Type-safe development
- **UI Library:** [React 19.2.4](https://react.dev/) – Modern component-based UI
- **Styling:** [Tailwind CSS 4](https://tailwindcss.com/) – Utility-first CSS framework
- **Development:** ESLint 9 for code linting

## Architecture

```
rec_o-next/
├── app/
│   ├── api/              # API route handlers
│   ├── layout.tsx        # Root layout and metadata
│   ├── page.tsx          # Main page entry point
│   ├── globals.css       # Global styles
│   └── favicon.ico
├── components/
│   └── reco-app.tsx      # Main application component (client-side)
├── public/               # Static assets
├── package.json          # Dependencies and scripts
├── tsconfig.json         # TypeScript configuration
├── next.config.ts        # Next.js configuration
├── tailwind.config.ts    # Tailwind CSS configuration
└── postcss.config.mjs    # PostCSS configuration

```

## Prerequisites

- **Node.js** – Latest LTS version recommended
- **Backend API** – The companion [rec_o backend](https://github.com/GuerillaUmNeon/rec_o) must be running separately

## Environment Setup

Create a `.env.local` file in the project root:

```bash
cp .env.local.sample .env.local
```

Configure the following variables:

| Variable | Required | Description | Example |
|----------|----------|-------------|---------|
| `API_URL` | Yes | Base URL for the backend API server | `http://127.0.0.1:8000` |
| `TOKEN_API_KEY` | Yes | API key for authenticated requests | `123abc456def` |

## Installation & Development

### 1. Clone the Repository

```bash
git clone https://github.com/GuerillaUmNeon/rec_o-next.git
cd rec_o-next
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment

```bash
cp .env.local.sample .env.local
# Edit .env.local with your backend URL and API key
```

### 4. Start Development Server

```bash
npm run dev
```

The application will be available at `http://localhost:3000`

### 5. Start Backend Server

In a separate terminal, start the [rec_o backend](https://github.com/GuerillaUmNeon/rec_o) at the URL specified in `API_URL`.

## Available Scripts

- `npm run dev` – Start development server with hot reload
- `npm run build` – Build for production
- `npm start` – Run production server
- `npm run lint` – Run ESLint code quality checks

## Features

### Manual Search Mode

1. Select **Artist** or **Album** tab
2. Use the search box to find entries
3. Select one or more results
4. (Optional) Add blacklist items to exclude
5. Click **Get recommendations**

### ListenBrainz Profile Mode

1. Enter a ListenBrainz username
2. Expand **Optional parameters** (if needed)
3. Configure available options:
   - `range` – Time period for listening history
   - `min_listen` – Minimum listen count threshold
   - `blacklist` – Items to exclude
   - `blacklist_min` – Minimum blacklist listen count
   - `max_results` – Maximum recommendations to return
   - `ntfy_url` – Notifications endpoint
   - `ntfy_topic` – Notifications topic
4. Click **Get recommendations**

#### Supported Range Values

- `this_week` – Last 7 days
- `this_month` – Last 30 days
- `this_year` – Last 365 days
- `week` – Trailing 7 days from start of period
- `month` – Trailing 30 days from start of period
- `year` – Trailing 365 days from start of period
- `all_time` – Complete listening history

## API Endpoints

The frontend communicates with the backend via the following routes:

### Search & Recommendations (Manual Mode)

- `POST /api/search/artist` – Search for artists
- `POST /api/search/album` – Search for albums
- `POST /api/predict/artist` – Get artist recommendations
- `POST /api/predict/album` – Get album recommendations

### ListenBrainz Lookups (Profile Mode)

- `POST /api/listenbrainz/artist` – Get recommendations from ListenBrainz artist data
- `POST /api/listenbrainz/album` – Get recommendations from ListenBrainz album data

## Troubleshooting

### Recommendations Not Appearing

- Verify the backend server is running
- Check that `API_URL` in `.env.local` matches the backend location
- Open browser DevTools → Network tab to inspect API requests
- Review backend logs for error messages

### 404 Errors on ListenBrainz Requests

- Confirm the backend route exists
- Verify the frontend API path matches the backend mount prefix
- Check that the ListenBrainz username is valid
- Ensure the backend has ListenBrainz integration enabled

### Search Results Not Loading

- Verify MusicBrainz or equivalent backend search service is running
- Check API authentication credentials in `.env.local`
- Inspect backend logs for search service errors

## Recommendation Result Format

The ListenBrainz profile response should match the structure returned by manual search recommendations for consistent rendering.

## Contributors

This project was developed by:

- [@GuerillaUmNeon](https://github.com/GuerillaUmNeon)
- [@ThomasIsHere](https://github.com/ThomasIsHere)
- [@cherguia](https://github.com/cherguia)
- [@BenJ676](https://github.com/BenJ676)

Thank you to all contributors who helped develop this project during the bootcamp!

## Project Links

- **Backend Repository:** [GuerillaUmNeon/rec_o](https://github.com/GuerillaUmNeon/rec_o)
- **Original Streamlit Frontend:** [GuerillaUmNeon/rec_o-front](https://github.com/GuerillaUmNeon/rec_o-front)
- **Live Application:** [rec-o-next.vercel.app](https://rec-o-next.vercel.app)
- **MusicBrainz:** [musicbrainz.org](https://musicbrainz.org/)
- **ListenBrainz:** [listenbrainz.org](https://listenbrainz.org/)

## License

This project is private. See the repository settings for access details.
