"use client";

import { useEffect, useMemo, useState } from "react";

const MAX_REQUESTS = 5;
const WINDOW_SECONDS = 60;
const SEARCH_DEBOUNCE_MS = 1000;

type ThemeMode = "light" | "dark";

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

function normalizeDurationToSeconds(length?: number | string | null) {
    if (length == null) return null;
    const parsed = Number(length);
    if (!Number.isFinite(parsed) || parsed < 0) return null;
    if (parsed >= 10000) return Math.round(parsed / 1000);
    return Math.round(parsed);
}

function formatDuration(length?: number | string | null) {
    const totalSeconds = normalizeDurationToSeconds(length);
    if (totalSeconds == null) return null;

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
    const [theme, setTheme] = useState<ThemeMode>("light");
    const [mounted, setMounted] = useState(false);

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
    const [artistDropdownOpen, setArtistDropdownOpen] = useState(false);
    const [artistBlacklistDropdownOpen, setArtistBlacklistDropdownOpen] = useState(false);
    const [artistHasSearched, setArtistHasSearched] = useState(false);
    const [artistBlacklistHasSearched, setArtistBlacklistHasSearched] = useState(false);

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
    const [albumDropdownOpen, setAlbumDropdownOpen] = useState(false);
    const [albumBlacklistDropdownOpen, setAlbumBlacklistDropdownOpen] = useState(false);
    const [albumHasSearched, setAlbumHasSearched] = useState(false);
    const [albumBlacklistHasSearched, setAlbumBlacklistHasSearched] = useState(false);

    const artistSelectedEntries = useMemo(() => Object.entries(artistSelected), [artistSelected]);
    const artistBlacklistedEntries = useMemo(() => Object.entries(artistBlacklisted), [artistBlacklisted]);
    const albumSelectedEntries = useMemo(() => Object.entries(albumSelected), [albumSelected]);
    const albumBlacklistedEntries = useMemo(() => Object.entries(albumBlacklisted), [albumBlacklisted]);

    useEffect(() => {
        setMounted(true);

        const savedTheme = typeof window !== "undefined" ? window.localStorage.getItem("reco-theme") : null;

        if (savedTheme === "light" || savedTheme === "dark") {
            setTheme(savedTheme);
            return;
        }

        if (typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches) {
            setTheme("dark");
        }
    }, []);

    useEffect(() => {
        if (!mounted) return;
        document.documentElement.classList.toggle("dark", theme === "dark");
        window.localStorage.setItem("reco-theme", theme);
    }, [theme, mounted]);

    async function runArtistSearch(query: string, mode: "main" | "blacklist" = "main") {
        const trimmed = query.trim();

        if (mode === "main") {
            setArtistSearchError(null);
            setArtistSearchResults([]);
            setArtistHasSearched(false);
        } else {
            setArtistBlacklistSearchResults([]);
            setArtistBlacklistHasSearched(false);
        }

        if (trimmed.length < 1) {
            if (mode === "main") {
                setArtistDropdownOpen(false);
                setArtistSearchResults([]);
                setArtistSearchError(null);
                setArtistHasSearched(false);
            } else {
                setArtistBlacklistDropdownOpen(false);
                setArtistBlacklistSearchResults([]);
                setArtistBlacklistHasSearched(false);
            }
            return;
        }

        const res = await fetch("/api/search/artist", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: trimmed }),
        });

        if (!res.ok) {
            if (mode === "main") {
                setArtistSearchError(await res.text());
                setArtistHasSearched(true);
                setArtistDropdownOpen(false);
            } else {
                setArtistBlacklistHasSearched(true);
                setArtistBlacklistDropdownOpen(false);
            }
            return;
        }

        const data = await res.json();

        if (!Array.isArray(data)) {
            if (mode === "main") {
                setArtistSearchError("Invalid response format.");
                setArtistHasSearched(true);
                setArtistDropdownOpen(false);
            } else {
                setArtistBlacklistHasSearched(true);
                setArtistBlacklistDropdownOpen(false);
            }
            return;
        }

        if (mode === "main") {
            setArtistSearchResults(data);
            setArtistDropdownOpen(data.length > 0);
            setArtistHasSearched(true);
        } else {
            setArtistBlacklistSearchResults(data);
            setArtistBlacklistDropdownOpen(data.length > 0);
            setArtistBlacklistHasSearched(true);
        }
    }

    async function runAlbumSearch(query: string, mode: "main" | "blacklist" = "main") {
        const trimmed = query.trim();

        if (mode === "main") {
            setAlbumSearchError(null);
            setAlbumSearchResults([]);
            setAlbumHasSearched(false);
        } else {
            setAlbumBlacklistSearchResults([]);
            setAlbumBlacklistHasSearched(false);
        }

        if (trimmed.length < 1) {
            if (mode === "main") {
                setAlbumDropdownOpen(false);
                setAlbumSearchResults([]);
                setAlbumSearchError(null);
                setAlbumHasSearched(false);
            } else {
                setAlbumBlacklistDropdownOpen(false);
                setAlbumBlacklistSearchResults([]);
                setAlbumBlacklistHasSearched(false);
            }
            return;
        }

        const res = await fetch("/api/search/album", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title: trimmed }),
        });

        if (!res.ok) {
            if (mode === "main") {
                setAlbumSearchError(await res.text());
                setAlbumHasSearched(true);
                setAlbumDropdownOpen(false);
            } else {
                setAlbumBlacklistHasSearched(true);
                setAlbumBlacklistDropdownOpen(false);
            }
            return;
        }

        const data = await res.json();

        if (!Array.isArray(data)) {
            if (mode === "main") {
                setAlbumSearchError("Invalid response format.");
                setAlbumHasSearched(true);
                setAlbumDropdownOpen(false);
            } else {
                setAlbumBlacklistHasSearched(true);
                setAlbumBlacklistDropdownOpen(false);
            }
            return;
        }

        if (mode === "main") {
            setAlbumSearchResults(data);
            setAlbumDropdownOpen(data.length > 0);
            setAlbumHasSearched(true);
        } else {
            setAlbumBlacklistSearchResults(data);
            setAlbumBlacklistDropdownOpen(data.length > 0);
            setAlbumBlacklistHasSearched(true);
        }
    }

    function handleArtistEnterSearch(e: React.KeyboardEvent<HTMLInputElement>) {
        if (e.key !== "Enter") return;
        const trimmed = artistQuery.trim();
        if (trimmed.length < 1) return;
        e.preventDefault();
        runArtistSearch(trimmed, "main");
    }

    function handleArtistBlacklistEnterSearch(e: React.KeyboardEvent<HTMLInputElement>) {
        if (e.key !== "Enter") return;
        const trimmed = artistBlacklistQuery.trim();
        if (trimmed.length < 1) return;
        e.preventDefault();
        runArtistSearch(trimmed, "blacklist");
    }

    function handleAlbumEnterSearch(e: React.KeyboardEvent<HTMLInputElement>) {
        if (e.key !== "Enter") return;
        const trimmed = albumQuery.trim();
        if (trimmed.length < 1) return;
        e.preventDefault();
        runAlbumSearch(trimmed, "main");
    }

    function handleAlbumBlacklistEnterSearch(e: React.KeyboardEvent<HTMLInputElement>) {
        if (e.key !== "Enter") return;
        const trimmed = albumBlacklistQuery.trim();
        if (trimmed.length < 1) return;
        e.preventDefault();
        runAlbumSearch(trimmed, "blacklist");
    }

    useEffect(() => {
        const trimmed = artistQuery.trim();

        if (trimmed.length < 1) {
            setArtistSearchResults([]);
            setArtistDropdownOpen(false);
            setArtistSearchError(null);
            setArtistHasSearched(false);
            return;
        }

        const timer = setTimeout(() => {
            runArtistSearch(artistQuery, "main");
        }, SEARCH_DEBOUNCE_MS);

        return () => clearTimeout(timer);
    }, [artistQuery]);

    useEffect(() => {
        const trimmed = artistBlacklistQuery.trim();

        if (trimmed.length < 1) {
            setArtistBlacklistSearchResults([]);
            setArtistBlacklistDropdownOpen(false);
            setArtistBlacklistHasSearched(false);
            return;
        }

        const timer = setTimeout(() => {
            runArtistSearch(artistBlacklistQuery, "blacklist");
        }, SEARCH_DEBOUNCE_MS);

        return () => clearTimeout(timer);
    }, [artistBlacklistQuery]);

    useEffect(() => {
        const trimmed = albumQuery.trim();

        if (trimmed.length < 1) {
            setAlbumSearchResults([]);
            setAlbumDropdownOpen(false);
            setAlbumSearchError(null);
            setAlbumHasSearched(false);
            return;
        }

        const timer = setTimeout(() => {
            runAlbumSearch(albumQuery, "main");
        }, SEARCH_DEBOUNCE_MS);

        return () => clearTimeout(timer);
    }, [albumQuery]);

    useEffect(() => {
        const trimmed = albumBlacklistQuery.trim();

        if (trimmed.length < 1) {
            setAlbumBlacklistSearchResults([]);
            setAlbumBlacklistDropdownOpen(false);
            setAlbumBlacklistHasSearched(false);
            return;
        }

        const timer = setTimeout(() => {
            runAlbumSearch(albumBlacklistQuery, "blacklist");
        }, SEARCH_DEBOUNCE_MS);

        return () => clearTimeout(timer);
    }, [albumBlacklistQuery]);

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

        setArtistRequestTimestamps([...checked.fresh, Date.now()]);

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

        setAlbumRequestTimestamps([...checked.fresh, Date.now()]);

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

    const isDark = theme === "dark";

    const mutedTextClass = isDark ? "text-[#cbbdaf]" : "text-[#74685d]";
    const subtleTextClass = isDark ? "text-[#a69688]" : "text-[#908379]";

    const shellClass = isDark
        ? "min-h-screen bg-[#191715] text-[#f5ede3] selection:bg-[#b8653c] selection:text-white"
        : "min-h-screen bg-[#f6f0e7] text-[#2f2925] selection:bg-[#b8653c] selection:text-white";

    const heroClass = isDark
        ? "mb-4 rounded-[24px] border border-[#3a332d] bg-[#211d1a] p-5 shadow-[0_12px_30px_rgba(0,0,0,0.24)]"
        : "mb-4 rounded-[24px] border border-[#e6dacb] bg-[#fdf9f4] p-5 shadow-[0_12px_30px_rgba(91,63,35,0.06)]";

    const panelClass = isDark
        ? "rounded-[24px] border border-[#3a332d] bg-[#211d1a] p-5 shadow-[0_10px_24px_rgba(0,0,0,0.2)]"
        : "rounded-[24px] border border-[#e8ddcf] bg-[#fffdf9] p-5 shadow-[0_10px_26px_rgba(91,63,35,0.05)]";

    const recommendationsPanelClass = isDark
        ? "rounded-[24px] border border-[#3a332d] bg-[#211d1a] p-5 shadow-[0_10px_24px_rgba(0,0,0,0.2)]"
        : "rounded-[24px] border border-[#e8ddcf] bg-[#fffdf9] p-5 shadow-[0_10px_26px_rgba(91,63,35,0.05)]";

    const resultCardClass = isDark
        ? "rounded-[22px] border border-[#4a413a] bg-[#2a2521] p-5 shadow-[0_8px_18px_rgba(0,0,0,0.16)]"
        : "rounded-[22px] border border-[#e9dfd3] bg-[#fffbf7] p-5 shadow-[0_8px_18px_rgba(91,63,35,0.03)]";

    const nestedPanelClass = isDark
        ? "mt-5 rounded-[20px] border border-[#342d28] bg-[#1b1816]"
        : "mt-5 rounded-[20px] border border-[#e7dccf] bg-[#fcf7f0]";

    const inputClass = isDark
        ? "w-full rounded-2xl border border-[#4a413a] bg-[#171412] px-4 py-3 text-[#f5ede3] outline-none placeholder:text-[#8b7d72] focus:border-[#b78a58] focus:ring-4 focus:ring-[#b78a58]/10"
        : "w-full rounded-2xl border border-[#e8c9be] bg-[#fcf4f1] px-4 py-3 text-[#2f2925] outline-none placeholder:text-[#9a8d82] focus:border-[#b8653c] focus:ring-4 focus:ring-[#b8653c]/10";

    const blacklistClass = isDark
        ? "flex items-center justify-between gap-3 rounded-2xl border border-[#704136] bg-[#38211b] px-4 py-3"
        : "flex items-center justify-between gap-3 rounded-2xl border border-[#e8c9be] bg-[#fcf4f1] px-4 py-3";

    const dropdownClass = isDark
        ? "absolute z-20 mt-2 max-h-72 w-full overflow-auto rounded-2xl border border-[#403730] bg-[#211d1a] shadow-[0_18px_40px_rgba(0,0,0,0.32)]"
        : "absolute z-20 mt-2 max-h-72 w-full overflow-auto rounded-2xl border border-[#e6dacb] bg-[#fffdf9] shadow-[0_18px_40px_rgba(91,63,35,0.10)]";

    const dropdownItemClass = isDark
        ? "block w-full border-b border-[#312b26] px-4 py-3 text-left last:border-b-0 hover:bg-[#2a2521]"
        : "block w-full border-b border-[#f0e7db] px-4 py-3 text-left last:border-b-0 hover:bg-[#fcf7f0]";

    const emptyClass = isDark
        ? "rounded-2xl border border-dashed border-[#4a413a] bg-[#1b1816] px-4 py-3 text-sm text-[#a69688]"
        : "rounded-2xl border border-dashed border-[#dfd3c5] bg-[#fdf8f2] px-4 py-3 text-sm text-[#82766b]";

    const selectedClass = isDark
        ? "flex items-center justify-between gap-3 rounded-2xl border border-[#5a6141] bg-[#2f3524] px-4 py-3"
        : "flex items-center justify-between gap-3 rounded-2xl border border-[#cfd1aa] bg-[#eef0d8] px-4 py-3";

    const removeBtnClass = isDark
        ? "rounded-xl border border-[#4a413a] bg-[#171412] px-3 py-1 text-sm"
        : "rounded-xl border border-[#e0d5c7] bg-white px-3 py-1 text-sm text-[#3a332d] hover:bg-[#fdf8f2]";

    const redRemoveBtnClass = isDark
        ? "rounded-xl border border-[#704136] bg-[#171412] px-3 py-1 text-sm text-[#efc1b5]"
        : "rounded-xl border border-[#e1b0a2] bg-[#fff8f5] px-3 py-1 text-sm text-[#924d3d] hover:bg-[#fdf0eb]";

    const chipClass = isDark
        ? "rounded-full border border-[#4d453d] bg-[#2a2521] px-2.5 py-1 text-xs text-[#f5ede3]"
        : "rounded-full border border-[#e4d9bd] bg-[#f6efdc] px-2.5 py-1 text-xs text-[#5f5449]";

    const primaryButtonClass = isDark
        ? "mt-4 w-full rounded-2xl bg-[#c06a42] px-4 py-3 text-sm font-semibold text-[#fff7f0] transition hover:bg-[#aa5d39]"
        : "mt-4 w-full rounded-2xl bg-[#b8653c] px-4 py-3 text-sm font-semibold text-[#fff7f0] shadow-[0_10px_20px_rgba(184,101,60,0.18)] transition hover:bg-[#a55834]";

    const tabActiveClass = isDark
        ? "bg-[#f5ede3] text-[#211d1a]"
        : "bg-[#2f2925] text-[#fffaf4]";

    const tabInactiveClass = isDark
        ? "border border-[#3f3832] bg-[#211d1a] text-[#f5ede3]"
        : "border border-[#e4d8ca] bg-[#fffdf9] text-[#5f5449] hover:bg-[#fcf7f0]";

    const themeButtonClass = isDark
        ? "rounded-2xl border border-[#433b34] bg-[#211d1a] px-3 py-2 text-sm font-medium text-[#f5ede3] hover:bg-[#2a2521]"
        : "rounded-2xl border border-[#e4d8ca] bg-[#fffdf9] px-3 py-2 text-sm font-medium text-[#2f2925] hover:bg-[#fcf7f0]";

    return (
        <main className={`${shellClass} font-sans`}>
            <div className="mx-auto max-w-6xl px-6 py-8">
                <div className={heroClass}>
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0">
                            <h1 className="text-3xl font-bold leading-tight tracking-[-0.03em] font-[Fraunces,serif]">
                                rec_o
                            </h1>
                            <p className={`mt-1 text-sm ${mutedTextClass}`}>
                                Search for artists or albums, add them to your query or blacklist, then discover recommendations.
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={() => setTheme((prev) => (prev === "light" ? "dark" : "light"))}
                            className={`shrink-0 self-start ${themeButtonClass}`}
                            aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
                        >
                            {theme === "light" ? "🌙 Dark" : "☀️ Light"}
                        </button>
                    </div>
                </div>

                <div className="mb-6 flex gap-3">
                    <button
                        onClick={() => setActiveTab("artists")}
                        className={`rounded-[18px] px-4 py-2 text-sm font-semibold transition ${
                            activeTab === "artists" ? tabActiveClass : tabInactiveClass
                        }`}
                    >
                        🎤 Artists
                    </button>
                    <button
                        onClick={() => setActiveTab("albums")}
                        className={`rounded-[18px] px-4 py-2 text-sm font-semibold transition ${
                            activeTab === "albums" ? tabActiveClass : tabInactiveClass
                        }`}
                    >
                        💿 Albums
                    </button>
                </div>

                {activeTab === "artists" && (
                    <div className="grid gap-6 lg:grid-cols-2">
                        <div>
                            <div className={`mb-4 ${panelClass}`}>
                                <h2 className="mb-2 text-base font-bold">Search artist</h2>

                                <div className="relative">
                                    <input
                                        className={inputClass}
                                        placeholder="Type an artist name..."
                                        value={artistQuery}
                                        onChange={(e) => setArtistQuery(e.target.value)}
                                        onKeyDown={handleArtistEnterSearch}
                                        onFocus={() => artistSearchResults.length > 0 && setArtistDropdownOpen(true)}
                                        onBlur={() => setTimeout(() => setArtistDropdownOpen(false), 150)}
                                    />

                                    {artistDropdownOpen && artistSearchResults.length > 0 && (
                                        <div className={dropdownClass}>
                                            {artistSearchResults.map((artist, idx) => {
                                                const id = String(artist.artist_id);

                                                return (
                                                    <button
                                                        key={`${id}-${idx}`}
                                                        type="button"
                                                        className={dropdownItemClass}
                                                        onMouseDown={(e) => e.preventDefault()}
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

                                                            setArtistQuery("");
                                                            setArtistSearchResults([]);
                                                            setArtistDropdownOpen(false);
                                                            setArtistSearchError(null);
                                                            setArtistHasSearched(false);
                                                        }}
                                                    >
                                                        <div className="text-sm font-medium">{formatArtist(artist)}</div>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>

                                {artistSearchError && <p className="mt-3 text-sm text-amber-700">{artistSearchError}</p>}

                                {artistHasSearched && !artistSearchResults.length && !artistSearchError && (
                                    <div className={`mt-3 ${emptyClass}`}>No artist found for this search.</div>
                                )}
                            </div>

                            <div className={panelClass}>
                                <h3 className="mb-3 text-base font-bold">Selected artists</h3>

                                {artistSelectedEntries.length === 0 ? (
                                    <div className={emptyClass}>No selected artists.</div>
                                ) : (
                                    <div className="space-y-2">
                                        {artistSelectedEntries.map(([id, item]) => (
                                            <div key={id} className={selectedClass}>
                                                <span className="text-sm font-medium">{item.label}</span>
                                                <button
                                                    className={removeBtnClass}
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

                                <div className={nestedPanelClass}>
                                    <button
                                        type="button"
                                        onClick={() => setArtistBlacklistOpen((v) => !v)}
                                        className="flex w-full items-center justify-between px-4 py-4 text-left text-base font-bold"
                                    >
                                        <span>Blacklist artists</span>
                                        <span className={`text-sm ${subtleTextClass}`}>{artistBlacklistOpen ? "Hide" : "Show"}</span>
                                    </button>

                                    {artistBlacklistOpen && (
                                        <div className={`border-t px-4 py-4 ${isDark ? "border-[#342d28]" : "border-[#e4d9cb]"}`}>
                                            <div className="relative">
                                                <input
                                                    className={inputClass}
                                                    placeholder="Search artist to blacklist..."
                                                    value={artistBlacklistQuery}
                                                    onChange={(e) => setArtistBlacklistQuery(e.target.value)}
                                                    onKeyDown={handleArtistBlacklistEnterSearch}
                                                    onFocus={() => artistBlacklistSearchResults.length > 0 && setArtistBlacklistDropdownOpen(true)}
                                                    onBlur={() => setTimeout(() => setArtistBlacklistDropdownOpen(false), 150)}
                                                />

                                                {artistBlacklistDropdownOpen && artistBlacklistSearchResults.length > 0 && (
                                                    <div className={dropdownClass}>
                                                        {artistBlacklistSearchResults.map((artist, idx) => {
                                                            const id = String(artist.artist_id);

                                                            return (
                                                                <button
                                                                    key={`${id}-${idx}`}
                                                                    type="button"
                                                                    className={dropdownItemClass}
                                                                    onMouseDown={(e) => e.preventDefault()}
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

                                                                        setArtistBlacklistQuery("");
                                                                        setArtistBlacklistSearchResults([]);
                                                                        setArtistBlacklistDropdownOpen(false);
                                                                        setArtistBlacklistHasSearched(false);
                                                                    }}
                                                                >
                                                                    <div className="text-sm font-medium">{formatArtist(artist)}</div>
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                )}
                                            </div>

                                            {artistBlacklistHasSearched && !artistBlacklistSearchResults.length && (
                                                <div className={`mt-3 ${emptyClass}`}>No artist found for blacklist search.</div>
                                            )}

                                            <div className="mt-4">
                                                {artistBlacklistedEntries.length === 0 ? (
                                                    <div className={emptyClass}>No blacklisted artists.</div>
                                                ) : (
                                                    <div className="space-y-2">
                                                        {artistBlacklistedEntries.map(([id, item]) => (
                                                            <div key={id} className={blacklistClass}>
                                <span className={`text-sm font-medium ${isDark ? "text-[#efc1b5]" : "text-[#924d3d]"}`}>
                                  {item.label}
                                </span>
                                                                <button
                                                                    className={redRemoveBtnClass}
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
                                    className={`${inputClass} mt-2`}
                                />

                                <button className={primaryButtonClass} onClick={fetchArtistRecommendations}>
                                    Get recommendations
                                </button>
                            </div>
                        </div>

                        <div>
                            <div className={recommendationsPanelClass}>
                                <h2 className="mb-3 text-base font-bold">Recommendations</h2>

                                {artistRecommendations.length === 0 ? (
                                    <div className={emptyClass}>Recommendations will appear here after you run the search.</div>
                                ) : (
                                    <div className="space-y-4">
                                        {artistRecommendations.map((artist, idx) => {
                                            const genres = artist.genre || artist.genres || [];
                                            const musicbrainzUrl = artist.gid ? `https://musicbrainz.org/artist/${artist.gid}` : null;
                                            const website = getOfficialUrl(artist.urls);

                                            return (
                                                <div key={`${artist.gid ?? artist.name ?? "artist"}-${idx}`} className={resultCardClass}>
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
                                                                <span key={genre} className={chipClass}>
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
                            <div className={`mb-4 ${panelClass}`}>
                                <h2 className="mb-2 text-base font-bold">Search album</h2>

                                <div className="relative">
                                    <input
                                        className={inputClass}
                                        placeholder="Type an album, EP or single title..."
                                        value={albumQuery}
                                        onChange={(e) => setAlbumQuery(e.target.value)}
                                        onKeyDown={handleAlbumEnterSearch}
                                        onFocus={() => albumSearchResults.length > 0 && setAlbumDropdownOpen(true)}
                                        onBlur={() => setTimeout(() => setAlbumDropdownOpen(false), 150)}
                                    />

                                    {albumDropdownOpen && albumSearchResults.length > 0 && (
                                        <div className={dropdownClass}>
                                            {albumSearchResults.map((album, idx) => {
                                                const id = String(album.release_group_id);

                                                return (
                                                    <button
                                                        key={`${id}-${idx}`}
                                                        type="button"
                                                        className={dropdownItemClass}
                                                        onMouseDown={(e) => e.preventDefault()}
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

                                                            setAlbumQuery("");
                                                            setAlbumSearchResults([]);
                                                            setAlbumDropdownOpen(false);
                                                            setAlbumSearchError(null);
                                                            setAlbumHasSearched(false);
                                                        }}
                                                    >
                                                        <div className="text-sm font-medium">{formatAlbum(album)}</div>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>

                                {albumSearchError && <p className="mt-3 text-sm text-amber-700">{albumSearchError}</p>}

                                {albumHasSearched && !albumSearchResults.length && !albumSearchError && (
                                    <div className={`mt-3 ${emptyClass}`}>No album found for this search.</div>
                                )}
                            </div>

                            <div className={panelClass}>
                                <h3 className="mb-3 text-base font-bold">Selected albums</h3>

                                {albumSelectedEntries.length === 0 ? (
                                    <div className={emptyClass}>No selected albums.</div>
                                ) : (
                                    <div className="space-y-2">
                                        {albumSelectedEntries.map(([id, item]) => (
                                            <div key={id} className={selectedClass}>
                                                <span className="text-sm font-medium">{item.label}</span>
                                                <button
                                                    className={removeBtnClass}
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

                                <div className={nestedPanelClass}>
                                    <button
                                        type="button"
                                        onClick={() => setAlbumBlacklistOpen((v) => !v)}
                                        className="flex w-full items-center justify-between px-4 py-4 text-left text-base font-bold"
                                    >
                                        <span>Blacklist albums</span>
                                        <span className={`text-sm ${subtleTextClass}`}>{albumBlacklistOpen ? "Hide" : "Show"}</span>
                                    </button>

                                    {albumBlacklistOpen && (
                                        <div className={`border-t px-4 py-4 ${isDark ? "border-[#342d28]" : "border-[#e4d9cb]"}`}>
                                            <div className="relative">
                                                <input
                                                    className={inputClass}
                                                    placeholder="Search album to blacklist..."
                                                    value={albumBlacklistQuery}
                                                    onChange={(e) => setAlbumBlacklistQuery(e.target.value)}
                                                    onKeyDown={handleAlbumBlacklistEnterSearch}
                                                    onFocus={() => albumBlacklistSearchResults.length > 0 && setAlbumBlacklistDropdownOpen(true)}
                                                    onBlur={() => setTimeout(() => setAlbumBlacklistDropdownOpen(false), 150)}
                                                />

                                                {albumBlacklistDropdownOpen && albumBlacklistSearchResults.length > 0 && (
                                                    <div className={dropdownClass}>
                                                        {albumBlacklistSearchResults.map((album, idx) => {
                                                            const id = String(album.release_group_id);

                                                            return (
                                                                <button
                                                                    key={`${id}-${idx}`}
                                                                    type="button"
                                                                    className={dropdownItemClass}
                                                                    onMouseDown={(e) => e.preventDefault()}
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

                                                                        setAlbumBlacklistQuery("");
                                                                        setAlbumBlacklistSearchResults([]);
                                                                        setAlbumBlacklistDropdownOpen(false);
                                                                        setAlbumBlacklistHasSearched(false);
                                                                    }}
                                                                >
                                                                    <div className="text-sm font-medium">{formatAlbum(album)}</div>
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                )}
                                            </div>

                                            {albumBlacklistHasSearched && !albumBlacklistSearchResults.length && (
                                                <div className={`mt-3 ${emptyClass}`}>No album found for blacklist search.</div>
                                            )}

                                            <div className="mt-4">
                                                {albumBlacklistedEntries.length === 0 ? (
                                                    <div className={emptyClass}>No blacklisted albums.</div>
                                                ) : (
                                                    <div className="space-y-2">
                                                        {albumBlacklistedEntries.map(([id, item]) => (
                                                            <div key={id} className={blacklistClass}>
                                <span className={`text-sm font-medium ${isDark ? "text-[#efc1b5]" : "text-[#924d3d]"}`}>
                                  {item.label}
                                </span>
                                                                <button
                                                                    className={redRemoveBtnClass}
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
                                    className={`${inputClass} mt-2`}
                                />

                                <button className={primaryButtonClass} onClick={fetchAlbumRecommendations}>
                                    Get recommendations
                                </button>
                            </div>
                        </div>

                        <div>
                            <div className={recommendationsPanelClass}>
                                <h2 className="mb-3 text-base font-bold">Recommendations</h2>

                                {albumRecommendations.length === 0 ? (
                                    <div className={emptyClass}>Recommendations will appear here after you run the search.</div>
                                ) : (
                                    <div className="space-y-4">
                                        {albumRecommendations.map((album, idx) => {
                                            const genres = album.genres || album.genre || [];
                                            const musicbrainzUrl = album.gid ? `https://musicbrainz.org/release-group/${album.gid}` : null;
                                            const website = getOfficialUrl(album.urls);
                                            const duration = formatDuration(album.length);

                                            return (
                                                <div key={`${album.gid ?? album.title ?? "album"}-${idx}`} className={resultCardClass}>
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
                                                            <span className={`ml-2 text-[0.9em] font-normal ${mutedTextClass}`}>
                                {album.artist}
                              </span>
                                                        )}
                                                    </div>

                                                    {(duration || album.tracks != null) && (
                                                        <div className={`mb-3 text-sm ${mutedTextClass}`}>
                                                            {[
                                                                duration,
                                                                album.tracks != null
                                                                    ? `${album.tracks} ${Number(album.tracks) === 1 ? "track" : "tracks"}`
                                                                    : null,
                                                            ]
                                                                .filter(Boolean)
                                                                .join(" • ")}
                                                        </div>
                                                    )}

                                                    {genres.length > 0 && (
                                                        <div className="mb-3 flex flex-wrap gap-2">
                                                            {genres.slice(0, 8).map((genre) => (
                                                                <span key={genre} className={chipClass}>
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