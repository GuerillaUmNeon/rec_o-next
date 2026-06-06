"use client";

import { useMemo, useState } from "react";

const MAX_REQUESTS = 5;
const WINDOW_SECONDS = 60;

type UrlRow = {
    type?: number;
    url?: string;
    urls?: string;
};

type ArtistSearchRow = {
    artist_id: string | number;
    gid?: string;
    name?: string;
    disambiguation?: string;
};

type AlbumSearchRow = {
    release_group_id: string;
    gid?: string;
    title?: string;
    artist?: string;
};

type ArtistPredictRow = {
    gid?: string;
    name?: string;
    genre?: string[];
    genres?: string[];
    urls?: UrlRow[];
};

type AlbumPredictRow = {
    gid?: string;
    title?: string;
    artist?: string;
    genres?: string[];
    genre?: string[];
    length?: number | string | null;
    tracks?: number | string | null;
    urls?: UrlRow[];
};

function formatArtist(item: ArtistSearchRow) {
    if (item.disambiguation) {
        return `${item.name ?? "Unknown artist"} (${item.disambiguation})`;
    }
    return item.name ?? "Unknown artist";
}

function formatAlbum(item: AlbumSearchRow) {
    const title = item.title ?? "Unknown album";
    return item.artist ? `${title} - ${item.artist}` : title;
}

function formatDuration(length?: number | string | null) {
    if (length == null) return null;

    const parsed = Number(length);
    if (!Number.isFinite(parsed) || parsed < 0) return null;

    let totalSeconds = Math.floor(parsed);

    if (parsed > 1000000) {
        totalSeconds = Math.floor(parsed / 1000);
    }

    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    if (hours > 0) return `${hours}h ${minutes} min`;
    if (minutes > 0) return `${minutes} min`;
    return `${seconds} sec`;
}

function getOfficialUrl(urls?: UrlRow[]) {
    return urls?.find((item) => item.type === 183)?.url || urls?.find((item) => item.type === 183)?.urls || null;
}

function canMakeRequest(timestamps: number[]) {
    const now = Date.now();
    const fresh = timestamps.filter((t) => now - t < WINDOW_SECONDS * 1000);
    return {
        allowed: fresh.length < MAX_REQUESTS,
        fresh,
    };
}

export default function RecoApp() {
    const [activeTab, setActiveTab] = useState<"artists" | "albums">("artists");

    const [artistQuery, setArtistQuery] = useState("");
    const [artistSearchResults, setArtistSearchResults] = useState<ArtistSearchRow[]>([]);
    const [artistSearchError, setArtistSearchError] = useState<string | null>(null);
    const [artistSelected, setArtistSelected] = useState<Record<string, { label: string; name?: string }>>({});
    const [artistBlacklisted, setArtistBlacklisted] = useState<Record<string, { label: string; name?: string }>>({});
    const [artistTopN, setArtistTopN] = useState(5);
    const [artistRecommendations, setArtistRecommendations] = useState<ArtistPredictRow[]>([]);
    const [artistRequestTimestamps, setArtistRequestTimestamps] = useState<number[]>([]);
    const [artistBlacklistOpen, setArtistBlacklistOpen] = useState(false);
    const [artistBlacklistQuery, setArtistBlacklistQuery] = useState("");
    const [artistBlacklistSearchResults, setArtistBlacklistSearchResults] = useState<ArtistSearchRow[]>([]);

    const [albumQuery, setAlbumQuery] = useState("");
    const [albumSearchResults, setAlbumSearchResults] = useState<AlbumSearchRow[]>([]);
    const [albumSearchError, setAlbumSearchError] = useState<string | null>(null);
    const [albumSelected, setAlbumSelected] = useState<Record<string, { label: string; title?: string; artist?: string }>>({});
    const [albumBlacklisted, setAlbumBlacklisted] = useState<Record<string, { label: string; title?: string; artist?: string }>>({});
    const [albumTopN, setAlbumTopN] = useState(5);
    const [albumRecommendations, setAlbumRecommendations] = useState<AlbumPredictRow[]>([]);
    const [albumRequestTimestamps, setAlbumRequestTimestamps] = useState<number[]>([]);
    const [albumBlacklistOpen, setAlbumBlacklistOpen] = useState(false);
    const [albumBlacklistQuery, setAlbumBlacklistQuery] = useState("");
    const [albumBlacklistSearchResults, setAlbumBlacklistSearchResults] = useState<AlbumSearchRow[]>([]);

    const artistSelectedEntries = useMemo(() => Object.entries(artistSelected), [artistSelected]);
    const artistBlacklistedEntries = useMemo(() => Object.entries(artistBlacklisted), [artistBlacklisted]);
    const albumSelectedEntries = useMemo(() => Object.entries(albumSelected), [albumSelected]);
    const albumBlacklistedEntries = useMemo(() => Object.entries(albumBlacklisted), [albumBlacklisted]);

    async function runArtistSearch(query: string, mode: "main" | "blacklist" = "main") {
        const trimmed = query.trim();

        if (mode === "main") {
            setArtistSearchError(null);
            setArtistSearchResults([]);
        } else {
            setArtistBlacklistSearchResults([]);
        }

        if (!trimmed) return;

        const res = await fetch("/api/search/artist", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: trimmed }),
        });

        if (!res.ok) {
            if (mode === "main") {
                setArtistSearchError(await res.text());
            }
            return;
        }

        const data = await res.json();

        if (!Array.isArray(data)) {
            if (mode === "main") {
                setArtistSearchError("Invalid response format.");
            }
            return;
        }

        if (mode === "main") {
            setArtistSearchResults(data);
        } else {
            setArtistBlacklistSearchResults(data);
        }
    }

    async function runAlbumSearch(query: string, mode: "main" | "blacklist" = "main") {
        const trimmed = query.trim();

        if (mode === "main") {
            setAlbumSearchError(null);
            setAlbumSearchResults([]);
        } else {
            setAlbumBlacklistSearchResults([]);
        }

        if (!trimmed) return;

        const res = await fetch("/api/search/album", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title: trimmed }),
        });

        if (!res.ok) {
            if (mode === "main") {
                setAlbumSearchError(await res.text());
            }
            return;
        }

        const data = await res.json();

        if (!Array.isArray(data)) {
            if (mode === "main") {
                setAlbumSearchError("Invalid response format.");
            }
            return;
        }

        if (mode === "main") {
            setAlbumSearchResults(data);
        } else {
            setAlbumBlacklistSearchResults(data);
        }
    }

    async function fetchArtistRecommendations() {
        const ids = Object.keys(artistSelected);

        if (!ids.length) {
            alert("Select at least one artist.");
            return;
        }

        const checked = canMakeRequest(artistRequestTimestamps);
        setArtistRequestTimestamps(checked.fresh);

        if (!checked.allowed) {
            alert("Too many requests. Try again in a minute.");
            return;
        }

        const nextTimestamps = [...checked.fresh, Date.now()];
        setArtistRequestTimestamps(nextTimestamps);

        const res = await fetch("/api/predict/artist", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                ArtistIds: ids,
                TopN: artistTopN,
                BlacklistArtistIds: Object.keys(artistBlacklisted),
            }),
        });

        if (!res.ok) {
            alert(await res.text());
            return;
        }

        const data = await res.json();
        setArtistRecommendations(data.artists ?? []);
    }

    async function fetchAlbumRecommendations() {
        const ids = Object.keys(albumSelected);

        if (!ids.length) {
            alert("Select at least one album.");
            return;
        }

        const checked = canMakeRequest(albumRequestTimestamps);
        setAlbumRequestTimestamps(checked.fresh);

        if (!checked.allowed) {
            alert("Too many requests. Try again in a minute.");
            return;
        }

        const nextTimestamps = [...checked.fresh, Date.now()];
        setAlbumRequestTimestamps(nextTimestamps);

        const res = await fetch("/api/predict/album", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                release_group_id: ids,
                genre_id: [],
                response_length: albumTopN,
                blacklist_release_group_id: Object.keys(albumBlacklisted),
            }),
        });

        if (!res.ok) {
            alert(await res.text());
            return;
        }

        const data = await res.json();
        setAlbumRecommendations(Array.isArray(data) ? data : data.albums ?? []);
    }

    return (
        <main className="min-h-screen bg-neutral-50 text-neutral-900">
            <div className="mx-auto max-w-6xl px-6 py-8">
                <div className="mb-4 rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
                    <h1 className="text-3xl font-bold leading-tight">rec_o</h1>
                    <p className="mt-1 text-sm text-neutral-600">
                        Search for artists or albums, add them to your query or blacklist, then discover recommendations.
                    </p>
                </div>

                <div className="mb-6 flex gap-2">
                    <button
                        onClick={() => setActiveTab("artists")}
                        className={`rounded-xl px-4 py-2 text-sm font-semibold ${
                            activeTab === "artists" ? "bg-black text-white" : "border border-neutral-200 bg-white"
                        }`}
                    >
                        🎤 Artists
                    </button>
                    <button
                        onClick={() => setActiveTab("albums")}
                        className={`rounded-xl px-4 py-2 text-sm font-semibold ${
                            activeTab === "albums" ? "bg-black text-white" : "border border-neutral-200 bg-white"
                        }`}
                    >
                        💿 Albums
                    </button>
                </div>

                {activeTab === "artists" && (
                    <div className="grid gap-6 lg:grid-cols-2">
                        <div>
                            <div className="mb-4 rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
                                <h2 className="mb-2 text-base font-bold">Artist search</h2>
                                <p className="mb-3 text-sm text-neutral-600">
                                    Type a name and press Enter to search. Then add the artist to your query.
                                </p>

                                <input
                                    className="w-full rounded-xl border border-neutral-300 px-4 py-3 outline-none focus:border-neutral-500"
                                    placeholder="Type an artist name..."
                                    value={artistQuery}
                                    onChange={(e) => setArtistQuery(e.target.value)}
                                    onKeyDown={(e) => e.key === "Enter" && runArtistSearch(artistQuery)}
                                />

                                {artistSearchError && <p className="mt-3 text-sm text-amber-700">{artistSearchError}</p>}

                                {artistSearchResults.length > 0 && (
                                    <div className="mt-3 space-y-2">
                                        {artistSearchResults.map((artist, idx) => {
                                            const id = String(artist.artist_id);

                                            return (
                                                <div
                                                    key={`${id}-${idx}`}
                                                    className="flex items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3"
                                                >
                                                    <div className="min-w-0">
                                                        <div className="text-sm font-medium">{formatArtist(artist)}</div>
                                                    </div>

                                                    <button
                                                        className="rounded-lg bg-black px-3 py-2 text-sm font-semibold text-white"
                                                        onClick={() => {
                                                            setArtistSelected((prev) => ({
                                                                ...prev,
                                                                [id]: {
                                                                    label: formatArtist(artist),
                                                                    name: artist.name,
                                                                },
                                                            }));

                                                            setArtistBlacklisted((prev) => {
                                                                const copy = { ...prev };
                                                                delete copy[id];
                                                                return copy;
                                                            });

                                                            setArtistSearchResults((prev) =>
                                                                prev.filter((item) => String(item.artist_id) !== id)
                                                            );
                                                        }}
                                                    >
                                                        Add
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}

                                {!artistSearchResults.length && artistQuery.trim() && !artistSearchError && (
                                    <div className="mt-3 rounded-xl border border-dashed border-neutral-300 bg-neutral-50 px-4 py-3 text-sm text-neutral-500">
                                        No artist found for this search.
                                    </div>
                                )}
                            </div>

                            <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
                                <h3 className="mb-3 text-base font-bold">Selected artists</h3>

                                {artistSelectedEntries.length === 0 ? (
                                    <div className="rounded-xl border border-dashed border-neutral-300 bg-neutral-50 px-4 py-3 text-sm text-neutral-500">
                                        No selected artists.
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        {artistSelectedEntries.map(([id, item]) => (
                                            <div
                                                key={id}
                                                className="flex items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3"
                                            >
                                                <span className="text-sm font-medium">{item.label}</span>
                                                <button
                                                    className="rounded-lg border border-neutral-300 bg-white px-3 py-1 text-sm"
                                                    onClick={() =>
                                                        setArtistSelected((prev) => {
                                                            const copy = { ...prev };
                                                            delete copy[id];
                                                            return copy;
                                                        })
                                                    }
                                                >
                                                    ✕
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                <div className="mt-5 rounded-2xl border border-neutral-200 bg-white">
                                    <button
                                        type="button"
                                        onClick={() => setArtistBlacklistOpen((v) => !v)}
                                        className="flex w-full items-center justify-between px-4 py-4 text-left text-base font-bold"
                                    >
                                        <span>Artist blacklist</span>
                                        <span className="text-sm text-neutral-500">{artistBlacklistOpen ? "Hide" : "Show"}</span>
                                    </button>

                                    {artistBlacklistOpen && (
                                        <div className="border-t border-neutral-200 px-4 py-4">
                                            <input
                                                className="w-full rounded-xl border border-neutral-300 px-4 py-3 outline-none focus:border-neutral-500"
                                                placeholder="Search artist to blacklist..."
                                                value={artistBlacklistQuery}
                                                onChange={(e) => setArtistBlacklistQuery(e.target.value)}
                                                onKeyDown={(e) => e.key === "Enter" && runArtistSearch(artistBlacklistQuery, "blacklist")}
                                            />

                                            {artistBlacklistSearchResults.length > 0 && (
                                                <div className="mt-3 space-y-2">
                                                    {artistBlacklistSearchResults.map((artist, idx) => {
                                                        const id = String(artist.artist_id);

                                                        return (
                                                            <div
                                                                key={`${id}-${idx}`}
                                                                className="flex items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3"
                                                            >
                                                                <div className="text-sm font-medium">{formatArtist(artist)}</div>

                                                                <button
                                                                    className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold"
                                                                    onClick={() => {
                                                                        setArtistBlacklisted((prev) => ({
                                                                            ...prev,
                                                                            [id]: {
                                                                                label: formatArtist(artist),
                                                                                name: artist.name,
                                                                            },
                                                                        }));

                                                                        setArtistSelected((prev) => {
                                                                            const copy = { ...prev };
                                                                            delete copy[id];
                                                                            return copy;
                                                                        });

                                                                        setArtistBlacklistSearchResults((prev) =>
                                                                            prev.filter((item) => String(item.artist_id) !== id)
                                                                        );
                                                                    }}
                                                                >
                                                                    Blacklist
                                                                </button>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            )}

                                            <div className="mt-4">
                                                {artistBlacklistedEntries.length === 0 ? (
                                                    <div className="rounded-xl border border-dashed border-neutral-300 bg-neutral-50 px-4 py-3 text-sm text-neutral-500">
                                                        No blacklisted artists.
                                                    </div>
                                                ) : (
                                                    <div className="space-y-2">
                                                        {artistBlacklistedEntries.map(([id, item]) => (
                                                            <div
                                                                key={id}
                                                                className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3"
                                                            >
                                                                <span className="text-sm font-medium">{item.label}</span>
                                                                <button
                                                                    className="rounded-lg border border-neutral-300 bg-white px-3 py-1 text-sm"
                                                                    onClick={() =>
                                                                        setArtistBlacklisted((prev) => {
                                                                            const copy = { ...prev };
                                                                            delete copy[id];
                                                                            return copy;
                                                                        })
                                                                    }
                                                                >
                                                                    ✕
                                                                </button>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                <label className="mt-5 block text-sm font-semibold">Number of recommendations</label>
                                <input
                                    type="number"
                                    min={1}
                                    max={50}
                                    value={artistTopN}
                                    onChange={(e) => setArtistTopN(Number(e.target.value))}
                                    className="mt-2 w-full rounded-xl border border-neutral-300 px-4 py-3"
                                />

                                <button
                                    className="mt-4 w-full rounded-xl bg-black px-4 py-3 text-sm font-semibold text-white"
                                    onClick={fetchArtistRecommendations}
                                >
                                    Get recommendations
                                </button>
                            </div>
                        </div>

                        <div>
                            <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
                                <h2 className="mb-3 text-base font-bold">Recommendations</h2>

                                {artistRecommendations.length === 0 ? (
                                    <div className="rounded-xl border border-dashed border-neutral-300 bg-neutral-50 px-4 py-3 text-sm text-neutral-500">
                                        Recommendations will appear here after you run the search.
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        {artistRecommendations.map((artist, idx) => {
                                            const genres = artist.genre || artist.genres || [];
                                            const musicbrainzUrl = artist.gid ? `https://musicbrainz.org/artist/${artist.gid}` : null;
                                            const website = getOfficialUrl(artist.urls);

                                            return (
                                                <div
                                                    key={`${artist.gid ?? artist.name ?? "artist"}-${idx}`}
                                                    className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm"
                                                >
                                                    <div className="mb-2 text-lg font-bold">
                                                        {musicbrainzUrl ? (
                                                            <a
                                                                href={musicbrainzUrl}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="hover:underline"
                                                            >
                                                                {artist.name ?? "Unknown artist"}
                                                            </a>
                                                        ) : (
                                                            artist.name ?? "Unknown artist"
                                                        )}
                                                    </div>

                                                    {genres.length > 0 && (
                                                        <div className="mb-3 flex flex-wrap gap-2">
                                                            {genres.slice(0, 8).map((genre) => (
                                                                <span
                                                                    key={genre}
                                                                    className="rounded-full border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-xs"
                                                                >
                                  {genre}
                                </span>
                                                            ))}
                                                        </div>
                                                    )}

                                                    {website && (
                                                        <a
                                                            href={website}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="text-sm hover:underline"
                                                        >
                                                            Official website
                                                        </a>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === "albums" && (
                    <div className="grid gap-6 lg:grid-cols-2">
                        <div>
                            <div className="mb-4 rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
                                <h2 className="mb-2 text-base font-bold">Album search</h2>
                                <p className="mb-3 text-sm text-neutral-600">
                                    Type a title and press Enter to search. Then add the album to your query.
                                </p>

                                <input
                                    className="w-full rounded-xl border border-neutral-300 px-4 py-3 outline-none focus:border-neutral-500"
                                    placeholder="Type an album name..."
                                    value={albumQuery}
                                    onChange={(e) => setAlbumQuery(e.target.value)}
                                    onKeyDown={(e) => e.key === "Enter" && runAlbumSearch(albumQuery)}
                                />

                                {albumSearchError && <p className="mt-3 text-sm text-amber-700">{albumSearchError}</p>}

                                {albumSearchResults.length > 0 && (
                                    <div className="mt-3 space-y-2">
                                        {albumSearchResults.map((album, idx) => {
                                            const id = String(album.release_group_id);

                                            return (
                                                <div
                                                    key={`${id}-${idx}`}
                                                    className="flex items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3"
                                                >
                                                    <div className="min-w-0">
                                                        <div className="text-sm font-medium">{formatAlbum(album)}</div>
                                                    </div>

                                                    <button
                                                        className="rounded-lg bg-black px-3 py-2 text-sm font-semibold text-white"
                                                        onClick={() => {
                                                            setAlbumSelected((prev) => ({
                                                                ...prev,
                                                                [id]: {
                                                                    label: formatAlbum(album),
                                                                    title: album.title,
                                                                    artist: album.artist,
                                                                },
                                                            }));

                                                            setAlbumBlacklisted((prev) => {
                                                                const copy = { ...prev };
                                                                delete copy[id];
                                                                return copy;
                                                            });

                                                            setAlbumSearchResults((prev) =>
                                                                prev.filter((item) => String(item.release_group_id) !== id)
                                                            );
                                                        }}
                                                    >
                                                        Add
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}

                                {!albumSearchResults.length && albumQuery.trim() && !albumSearchError && (
                                    <div className="mt-3 rounded-xl border border-dashed border-neutral-300 bg-neutral-50 px-4 py-3 text-sm text-neutral-500">
                                        No album found for this search.
                                    </div>
                                )}
                            </div>

                            <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
                                <h3 className="mb-3 text-base font-bold">Selected albums</h3>

                                {albumSelectedEntries.length === 0 ? (
                                    <div className="rounded-xl border border-dashed border-neutral-300 bg-neutral-50 px-4 py-3 text-sm text-neutral-500">
                                        No selected albums.
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        {albumSelectedEntries.map(([id, item]) => (
                                            <div
                                                key={id}
                                                className="flex items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3"
                                            >
                                                <span className="text-sm font-medium">{item.label}</span>
                                                <button
                                                    className="rounded-lg border border-neutral-300 bg-white px-3 py-1 text-sm"
                                                    onClick={() =>
                                                        setAlbumSelected((prev) => {
                                                            const copy = { ...prev };
                                                            delete copy[id];
                                                            return copy;
                                                        })
                                                    }
                                                >
                                                    ✕
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                <div className="mt-5 rounded-2xl border border-neutral-200 bg-white">
                                    <button
                                        type="button"
                                        onClick={() => setAlbumBlacklistOpen((v) => !v)}
                                        className="flex w-full items-center justify-between px-4 py-4 text-left text-base font-bold"
                                    >
                                        <span>Album blacklist</span>
                                        <span className="text-sm text-neutral-500">{albumBlacklistOpen ? "Hide" : "Show"}</span>
                                    </button>

                                    {albumBlacklistOpen && (
                                        <div className="border-t border-neutral-200 px-4 py-4">
                                            <input
                                                className="w-full rounded-xl border border-neutral-300 px-4 py-3 outline-none focus:border-neutral-500"
                                                placeholder="Search album to blacklist..."
                                                value={albumBlacklistQuery}
                                                onChange={(e) => setAlbumBlacklistQuery(e.target.value)}
                                                onKeyDown={(e) => e.key === "Enter" && runAlbumSearch(albumBlacklistQuery, "blacklist")}
                                            />

                                            {albumBlacklistSearchResults.length > 0 && (
                                                <div className="mt-3 space-y-2">
                                                    {albumBlacklistSearchResults.map((album, idx) => {
                                                        const id = String(album.release_group_id);

                                                        return (
                                                            <div
                                                                key={`${id}-${idx}`}
                                                                className="flex items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3"
                                                            >
                                                                <div className="text-sm font-medium">{formatAlbum(album)}</div>

                                                                <button
                                                                    className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold"
                                                                    onClick={() => {
                                                                        setAlbumBlacklisted((prev) => ({
                                                                            ...prev,
                                                                            [id]: {
                                                                                label: formatAlbum(album),
                                                                                title: album.title,
                                                                                artist: album.artist,
                                                                            },
                                                                        }));

                                                                        setAlbumSelected((prev) => {
                                                                            const copy = { ...prev };
                                                                            delete copy[id];
                                                                            return copy;
                                                                        });

                                                                        setAlbumBlacklistSearchResults((prev) =>
                                                                            prev.filter((item) => String(item.release_group_id) !== id)
                                                                        );
                                                                    }}
                                                                >
                                                                    Blacklist
                                                                </button>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            )}

                                            <div className="mt-4">
                                                {albumBlacklistedEntries.length === 0 ? (
                                                    <div className="rounded-xl border border-dashed border-neutral-300 bg-neutral-50 px-4 py-3 text-sm text-neutral-500">
                                                        No blacklisted albums.
                                                    </div>
                                                ) : (
                                                    <div className="space-y-2">
                                                        {albumBlacklistedEntries.map(([id, item]) => (
                                                            <div
                                                                key={id}
                                                                className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3"
                                                            >
                                                                <span className="text-sm font-medium">{item.label}</span>
                                                                <button
                                                                    className="rounded-lg border border-neutral-300 bg-white px-3 py-1 text-sm"
                                                                    onClick={() =>
                                                                        setAlbumBlacklisted((prev) => {
                                                                            const copy = { ...prev };
                                                                            delete copy[id];
                                                                            return copy;
                                                                        })
                                                                    }
                                                                >
                                                                    ✕
                                                                </button>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                <label className="mt-5 block text-sm font-semibold">Number of recommendations</label>
                                <input
                                    type="number"
                                    min={1}
                                    max={50}
                                    value={albumTopN}
                                    onChange={(e) => setAlbumTopN(Number(e.target.value))}
                                    className="mt-2 w-full rounded-xl border border-neutral-300 px-4 py-3"
                                />

                                <button
                                    className="mt-4 w-full rounded-xl bg-black px-4 py-3 text-sm font-semibold text-white"
                                    onClick={fetchAlbumRecommendations}
                                >
                                    Get recommendations
                                </button>
                            </div>
                        </div>

                        <div>
                            <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
                                <h2 className="mb-3 text-base font-bold">Recommendations</h2>

                                {albumRecommendations.length === 0 ? (
                                    <div className="rounded-xl border border-dashed border-neutral-300 bg-neutral-50 px-4 py-3 text-sm text-neutral-500">
                                        Recommendations will appear here after you run the search.
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        {albumRecommendations.map((album, idx) => {
                                            const genres = album.genres || album.genre || [];
                                            const musicbrainzUrl = album.gid
                                                ? `https://musicbrainz.org/release-group/${album.gid}`
                                                : null;
                                            const website = getOfficialUrl(album.urls);
                                            const duration = formatDuration(album.length);

                                            return (
                                                <div
                                                    key={`${album.gid ?? album.title ?? "album"}-${idx}`}
                                                    className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm"
                                                >
                                                    <div className="mb-2 text-lg font-bold">
                                                        {musicbrainzUrl ? (
                                                            <a
                                                                href={musicbrainzUrl}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="hover:underline"
                                                            >
                                                                {album.title ?? "Unknown album"}
                                                            </a>
                                                        ) : (
                                                            album.title ?? "Unknown album"
                                                        )}

                                                        {album.artist && (
                                                            <span className="ml-2 text-[0.9em] font-normal text-neutral-500">
                                {album.artist}
                              </span>
                                                        )}
                                                    </div>

                                                    {(duration || album.tracks != null) && (
                                                        <div className="mb-3 text-sm text-neutral-500">
                                                            {[duration, album.tracks != null ? `${album.tracks} ${Number(album.tracks) === 1 ? "track" : "tracks"}` : null]
                                                                .filter(Boolean)
                                                                .join(" • ")}
                                                        </div>
                                                    )}

                                                    {genres.length > 0 && (
                                                        <div className="mb-3 flex flex-wrap gap-2">
                                                            {genres.slice(0, 8).map((genre) => (
                                                                <span
                                                                    key={genre}
                                                                    className="rounded-full border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-xs"
                                                                >
                                  {genre}
                                </span>
                                                            ))}
                                                        </div>
                                                    )}

                                                    {website && (
                                                        <a
                                                            href={website}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="text-sm hover:underline"
                                                        >
                                                            Official website
                                                        </a>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </main>
    );
}
