"use client";

import { useEffect, useMemo, useState } from "react";

const MAX_REQUESTS = 5;
const WINDOW_SECONDS = 60;
const SEARCH_DEBOUNCE_MS = 1000;

const LISTENBRAINZ_RANGE_OPTIONS = [
    { label: "This week", value: "this_week" },
    { label: "This month", value: "this_month" },
    { label: "This year", value: "this_year" },
    { label: "Last week", value: "week" },
    { label: "Last month", value: "month" },
    { label: "Last year", value: "year" },
    { label: "All time", value: "all_time" },
] as const;

type ThemeMode = "light" | "dark";
type MainTab = "artists" | "albums";
type InputMode = "manual" | "listenbrainz";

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
    disambiguation?: string;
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

type ListenBrainzParams = {
    username: string;
    range: string;
    min_listen: number;
    blacklist: string;
    blacklist_min: number;
    max_results: number;
    ntfy_url: string;
    ntfy_topic: string;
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

function Spinner() {
    return (
        <span
            className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/35 border-t-white"
            aria-hidden="true"
        />
    );
}

export default function RecoApp() {
    const [theme, setTheme] = useState<ThemeMode>("light");
    const [mounted, setMounted] = useState(false);

    const [activeTab, setActiveTab] = useState<MainTab>("artists");
    const [artistInputMode, setArtistInputMode] = useState<InputMode>("manual");
    const [albumInputMode, setAlbumInputMode] = useState<InputMode>("manual");

    const [artistQuery, setArtistQuery] = useState("");
    const [artistSearchResults, setArtistSearchResults] = useState<ArtistSearchRow[]>([]);
    const [artistSearchError, setArtistSearchError] = useState<string | null>(null);
    const [artistSelected, setArtistSelected] = useState<Record<string, { label: string; name?: string }>>({});
    const [artistBlacklisted, setArtistBlacklisted] = useState<Record<string, { label: string; name?: string }>>({});
    const [artistTopN, setArtistTopN] = useState(5);
    const [artistRecommendations, setArtistRecommendations] = useState<ArtistPredictRow[]>([]);
    const [artistRequestTimestamps, setArtistRequestTimestamps] = useState<number[]>([]);
    const [artistBlacklistQuery, setArtistBlacklistQuery] = useState("");
    const [artistBlacklistSearchResults, setArtistBlacklistSearchResults] = useState<ArtistSearchRow[]>([]);
    const [artistDropdownOpen, setArtistDropdownOpen] = useState(false);
    const [artistBlacklistDropdownOpen, setArtistBlacklistDropdownOpen] = useState(false);
    const [artistHasSearched, setArtistHasSearched] = useState(false);
    const [artistBlacklistHasSearched, setArtistBlacklistHasSearched] = useState(false);
    const [artistOptionalOpen, setArtistOptionalOpen] = useState(false);
    const [artistLoading, setArtistLoading] = useState(false);

    const [albumQuery, setAlbumQuery] = useState("");
    const [albumSearchResults, setAlbumSearchResults] = useState<AlbumSearchRow[]>([]);
    const [albumSearchError, setAlbumSearchError] = useState<string | null>(null);
    const [albumSelected, setAlbumSelected] = useState<Record<string, { label: string; title?: string; artist?: string }>>({});
    const [albumBlacklisted, setAlbumBlacklisted] = useState<Record<string, { label: string; title?: string; artist?: string }>>({});
    const [albumTopN, setAlbumTopN] = useState(5);
    const [albumRecommendations, setAlbumRecommendations] = useState<AlbumPredictRow[]>([]);
    const [albumRequestTimestamps, setAlbumRequestTimestamps] = useState<number[]>([]);
    const [albumBlacklistQuery, setAlbumBlacklistQuery] = useState("");
    const [albumBlacklistSearchResults, setAlbumBlacklistSearchResults] = useState<AlbumSearchRow[]>([]);
    const [albumDropdownOpen, setAlbumDropdownOpen] = useState(false);
    const [albumBlacklistDropdownOpen, setAlbumBlacklistDropdownOpen] = useState(false);
    const [albumHasSearched, setAlbumHasSearched] = useState(false);
    const [albumBlacklistHasSearched, setAlbumBlacklistHasSearched] = useState(false);
    const [albumOptionalOpen, setAlbumOptionalOpen] = useState(false);
    const [albumLoading, setAlbumLoading] = useState(false);

    const [artistLbOptionalOpen, setArtistLbOptionalOpen] = useState(false);
    const [albumLbOptionalOpen, setAlbumLbOptionalOpen] = useState(false);

    const [artistLbParams, setArtistLbParams] = useState<ListenBrainzParams>({
        username: "",
        range: "week",
        min_listen: 5,
        blacklist: "",
        blacklist_min: 5,
        max_results: 10,
        ntfy_url: "",
        ntfy_topic: "",
    });

    const [albumLbParams, setAlbumLbParams] = useState<ListenBrainzParams>({
        username: "",
        range: "week",
        min_listen: 5,
        blacklist: "",
        blacklist_min: 5,
        max_results: 10,
        ntfy_url: "",
        ntfy_topic: "",
    });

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
        if (artistInputMode !== "manual") return;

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
    }, [artistQuery, artistInputMode]);

    useEffect(() => {
        if (artistInputMode !== "manual") return;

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
    }, [artistBlacklistQuery, artistInputMode]);

    useEffect(() => {
        if (albumInputMode !== "manual") return;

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
    }, [albumQuery, albumInputMode]);

    useEffect(() => {
        if (albumInputMode !== "manual") return;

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
    }, [albumBlacklistQuery, albumInputMode]);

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
        setArtistLoading(true);

        try {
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
        } finally {
            setArtistLoading(false);
        }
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
        setAlbumLoading(true);

        try {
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
        } finally {
            setAlbumLoading(false);
        }
    }

    async function fetchListenBrainzArtistRecommendations() {
        if (!artistLbParams.username.trim()) {
            alert("Enter a ListenBrainz username.");
            return;
        }

        const checked = canMakeRequest(artistRequestTimestamps);
        setArtistRequestTimestamps(checked.fresh);

        if (!checked.allowed) {
            alert("Too many requests. Try again in a minute.");
            return;
        }

        setArtistRequestTimestamps([...checked.fresh, Date.now()]);
        setArtistLoading(true);

        try {
            const payload = {
                username: artistLbParams.username.trim(),
                range: artistLbParams.range,
                min_listen: artistLbParams.min_listen,
                blacklist: artistLbParams.blacklist.trim() || null,
                blacklist_min: artistLbParams.blacklist_min,
                max_results: artistLbParams.max_results,
                ntfy_url: artistLbParams.ntfy_url.trim() || null,
                ntfy_topic: artistLbParams.ntfy_topic.trim() || null,
            };

            const res = await fetch("/api/listenbrainz/artist", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });

            if (!res.ok) {
                alert(await res.text());
                return;
            }

            const data = await res.json();
            setArtistRecommendations(data.artists ?? (Array.isArray(data) ? data : []));
        } finally {
            setArtistLoading(false);
        }
    }

    async function fetchListenBrainzAlbumRecommendations() {
        if (!albumLbParams.username.trim()) {
            alert("Enter a ListenBrainz username.");
            return;
        }

        const checked = canMakeRequest(albumRequestTimestamps);
        setAlbumRequestTimestamps(checked.fresh);

        if (!checked.allowed) {
            alert("Too many requests. Try again in a minute.");
            return;
        }

        setAlbumRequestTimestamps([...checked.fresh, Date.now()]);
        setAlbumLoading(true);

        try {
            const payload = {
                username: albumLbParams.username.trim(),
                range: albumLbParams.range,
                min_listen: albumLbParams.min_listen,
                blacklist: albumLbParams.blacklist.trim() || null,
                blacklist_min: albumLbParams.blacklist_min,
                max_results: albumLbParams.max_results,
                ntfy_url: albumLbParams.ntfy_url.trim() || null,
                ntfy_topic: albumLbParams.ntfy_topic.trim() || null,
            };

            const res = await fetch("/api/listenbrainz/album", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });

            if (!res.ok) {
                alert(await res.text());
                return;
            }

            const data = await res.json();
            setAlbumRecommendations(Array.isArray(data) ? data : data.albums ?? []);
        } finally {
            setAlbumLoading(false);
        }
    }

    const isDark = theme === "dark";

    const mutedTextClass = isDark ? "text-[#cbbdaf]" : "text-[#74685d]";
    const subtleTextClass = isDark ? "text-[#a69688]" : "text-[#908379]";
    const dropdownMetaClass = isDark ? "text-[#a69688]" : "text-[#908379]";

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

    const selectClass = isDark
        ? "w-full appearance-none rounded-2xl border border-[#4a413a] bg-[#171412] px-4 py-3 text-[#f5ede3] outline-none focus:border-[#b78a58] focus:ring-4 focus:ring-[#b78a58]/10"
        : "w-full appearance-none rounded-2xl border border-[#e8c9be] bg-[#fcf4f1] px-4 py-3 text-[#2f2925] outline-none focus:border-[#b8653c] focus:ring-4 focus:ring-[#b8653c]/10";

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
        ? "rounded-full border border-[#5a6141] bg-[#2f3524] px-2.5 py-1 text-xs text-[#dce6c2]"
        : "rounded-full border border-[#e4d9bd] bg-[#f6efdc] px-2.5 py-1 text-xs text-[#5f5449]";

    const primaryButtonClass = isDark
        ? "mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#c06a42] px-4 py-3 text-sm font-semibold text-[#fff7f0] transition hover:bg-[#aa5d39]"
        : "mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#b8653c] px-4 py-3 text-sm font-semibold text-[#fff7f0] shadow-[0_10px_20px_rgba(184,101,60,0.18)] transition hover:bg-[#a55834]";

    const tabActiveClass = isDark
        ? "bg-[#f5ede3] text-[#211d1a]"
        : "bg-[#2f2925] text-[#fffaf4]";

    const tabInactiveClass = isDark
        ? "border border-[#3f3832] bg-[#211d1a] text-[#f5ede3]"
        : "border border-[#e4d8ca] bg-[#fffdf9] text-[#5f5449] hover:bg-[#fcf7f0]";

    const subTabActiveClass = isDark
        ? "bg-[#2a2521] text-[#f5ede3] border border-[#4a413a]"
        : "bg-[#fcf4f1] text-[#2f2925] border border-[#e8c9be]";

    const subTabInactiveClass = isDark
        ? "bg-transparent text-[#a69688] border border-[#342d28] hover:bg-[#211d1a]"
        : "bg-transparent text-[#908379] border border-[#e7dccf] hover:bg-[#fcf7f0]";

    const themeButtonClass = isDark
        ? "rounded-2xl border border-[#433b34] bg-[#211d1a] px-3 py-2 text-sm font-medium text-[#f5ede3] hover:bg-[#2a2521]"
        : "rounded-2xl border border-[#e4d8ca] bg-[#fffdf9] px-3 py-2 text-sm font-medium text-[#2f2925] hover:bg-[#fcf7f0]";

    const optionalHeaderClass = "flex w-full items-center justify-between px-4 py-4 text-left text-base font-bold";

    function renderArtistResults() {
        return (
            <div className={recommendationsPanelClass} aria-live="polite" aria-busy={artistLoading}>
                <h2 className="mb-3 text-base font-bold">Recommendations</h2>

                {artistRecommendations.length === 0 ? (
                    <div className={emptyClass}>
                        {artistLoading ? "Loading artist recommendations..." : "Recommendations will appear here after you run the search."}
                    </div>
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
        );
    }

    function renderAlbumResults() {
        return (
            <div className={recommendationsPanelClass} aria-live="polite" aria-busy={albumLoading}>
                <h2 className="mb-3 text-base font-bold">Recommendations</h2>

                {albumRecommendations.length === 0 ? (
                    <div className={emptyClass}>
                        {albumLoading ? "Loading album recommendations..." : "Recommendations will appear here after you run the search."}
                    </div>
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
        );
    }

    return (
        <main className={`${shellClass} font-sans`}>
            <div className="mx-auto max-w-6xl px-6 py-8">
                <div className={heroClass}>
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0">
                            <h1 className="font-[Fraunces,serif] text-3xl font-bold leading-tight tracking-[-0.03em]">
                                rec_o
                            </h1>
                            <p className={`mt-1 text-sm ${mutedTextClass}`}>
                                Search manually or use a ListenBrainz profile to generate artist and album recommendations.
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
                        className={`rounded-[18px] px-4 py-2 text-sm font-semibold transition ${activeTab === "artists" ? tabActiveClass : tabInactiveClass}`}
                    >
                        🎤 Artists
                    </button>
                    <button
                        onClick={() => setActiveTab("albums")}
                        className={`rounded-[18px] px-4 py-2 text-sm font-semibold transition ${activeTab === "albums" ? tabActiveClass : tabInactiveClass}`}
                    >
                        💿 Albums
                    </button>
                </div>

                {activeTab === "artists" && (
                    <div className="grid gap-6 lg:grid-cols-2">
                        <div>
                            <div className={`mb-4 ${panelClass}`}>
                                <div className="mb-4 flex gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setArtistInputMode("manual")}
                                        className={`rounded-[16px] px-4 py-2 text-sm font-semibold transition ${artistInputMode === "manual" ? subTabActiveClass : subTabInactiveClass}`}
                                    >
                                        Manual search
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setArtistInputMode("listenbrainz")}
                                        className={`rounded-[16px] px-4 py-2 text-sm font-semibold transition ${artistInputMode === "listenbrainz" ? subTabActiveClass : subTabInactiveClass}`}
                                    >
                                        ListenBrainz profile
                                    </button>
                                </div>

                                {artistInputMode === "manual" ? (
                                    <>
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
                                                                <div className="text-sm font-medium">{artist.name ?? "Unknown artist"}</div>
                                                                {artist.disambiguation && (
                                                                    <div className={`mt-0.5 text-xs ${dropdownMetaClass}`}>
                                                                        {artist.disambiguation}
                                                                    </div>
                                                                )}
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
                                    </>
                                ) : (
                                    <>
                                        <h2 className="mb-2 text-base font-bold">ListenBrainz username</h2>
                                        <input
                                            className={inputClass}
                                            placeholder="Enter a ListenBrainz username..."
                                            value={artistLbParams.username}
                                            onChange={(e) => setArtistLbParams((prev) => ({ ...prev, username: e.target.value }))}
                                        />

                                        <div className={nestedPanelClass}>
                                            <button
                                                type="button"
                                                onClick={() => setArtistLbOptionalOpen((v) => !v)}
                                                className={optionalHeaderClass}
                                            >
                                                <span>Optional parameters</span>
                                                <span className={`text-sm ${subtleTextClass}`}>{artistLbOptionalOpen ? "Hide" : "Show"}</span>
                                            </button>

                                            {artistLbOptionalOpen && (
                                                <div className={`grid gap-4 border-t px-4 py-4 ${isDark ? "border-[#342d28]" : "border-[#e4d9cb]"}`}>
                                                    <div>
                                                        <label className="mb-2 block text-sm font-semibold">Range</label>
                                                        <select
                                                            className={selectClass}
                                                            value={artistLbParams.range}
                                                            onChange={(e) => setArtistLbParams((prev) => ({ ...prev, range: e.target.value }))}
                                                        >
                                                            {LISTENBRAINZ_RANGE_OPTIONS.map((option) => (
                                                                <option key={option.value} value={option.value}>
                                                                    {option.label}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </div>

                                                    <div>
                                                        <label className="mb-2 block text-sm font-semibold">Minimum listen count</label>
                                                        <input
                                                            type="number"
                                                            min={0}
                                                            value={artistLbParams.min_listen}
                                                            onChange={(e) =>
                                                                setArtistLbParams((prev) => ({ ...prev, min_listen: Number(e.target.value) }))
                                                            }
                                                            className={inputClass}
                                                        />
                                                    </div>

                                                    <div>
                                                        <label className="mb-2 block text-sm font-semibold">Blacklist range</label>
                                                        <select
                                                            className={selectClass}
                                                            value={artistLbParams.blacklist}
                                                            onChange={(e) => setArtistLbParams((prev) => ({ ...prev, blacklist: e.target.value }))}
                                                        >
                                                            <option value="">No blacklist range</option>
                                                            {LISTENBRAINZ_RANGE_OPTIONS.map((option) => (
                                                                <option key={option.value} value={option.value}>
                                                                    {option.label}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </div>

                                                    <div>
                                                        <label className="mb-2 block text-sm font-semibold">Blacklist minimum</label>
                                                        <input
                                                            type="number"
                                                            min={0}
                                                            value={artistLbParams.blacklist_min}
                                                            onChange={(e) =>
                                                                setArtistLbParams((prev) => ({ ...prev, blacklist_min: Number(e.target.value) }))
                                                            }
                                                            className={inputClass}
                                                        />
                                                    </div>

                                                    <div>
                                                        <label className="mb-2 block text-sm font-semibold">Maximum results</label>
                                                        <input
                                                            type="number"
                                                            min={1}
                                                            max={100}
                                                            value={artistLbParams.max_results}
                                                            onChange={(e) =>
                                                                setArtistLbParams((prev) => ({ ...prev, max_results: Number(e.target.value) }))
                                                            }
                                                            className={inputClass}
                                                        />
                                                    </div>

                                                    <div>
                                                        <label className="mb-2 block text-sm font-semibold">ntfy URL</label>
                                                        <input
                                                            className={inputClass}
                                                            placeholder="Optional ntfy URL..."
                                                            value={artistLbParams.ntfy_url}
                                                            onChange={(e) => setArtistLbParams((prev) => ({ ...prev, ntfy_url: e.target.value }))}
                                                        />
                                                    </div>

                                                    <div>
                                                        <label className="mb-2 block text-sm font-semibold">ntfy topic</label>
                                                        <input
                                                            className={inputClass}
                                                            placeholder="Optional ntfy topic..."
                                                            value={artistLbParams.ntfy_topic}
                                                            onChange={(e) => setArtistLbParams((prev) => ({ ...prev, ntfy_topic: e.target.value }))}
                                                        />
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </>
                                )}
                            </div>

                            {artistInputMode === "manual" && (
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
                                            onClick={() => setArtistOptionalOpen((v) => !v)}
                                            className={optionalHeaderClass}
                                        >
                                            <span>Optional parameters</span>
                                            <span className={`text-sm ${subtleTextClass}`}>{artistOptionalOpen ? "Hide" : "Show"}</span>
                                        </button>

                                        {artistOptionalOpen && (
                                            <div className={`border-t px-4 py-4 ${isDark ? "border-[#342d28]" : "border-[#e4d9cb]"}`}>
                                                <label className="block text-sm font-semibold">Blacklist artists</label>

                                                <div className="relative mt-2">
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
                                                                        <div className="text-sm font-medium">{artist.name ?? "Unknown artist"}</div>
                                                                        {artist.disambiguation && (
                                                                            <div className={`mt-0.5 text-xs ${dropdownMetaClass}`}>
                                                                                {artist.disambiguation}
                                                                            </div>
                                                                        )}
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

                                                <label className="mt-5 block text-sm font-semibold">Number of recommendations</label>
                                                <input
                                                    type="number"
                                                    min={1}
                                                    max={50}
                                                    value={artistTopN}
                                                    onChange={(e) => setArtistTopN(Number(e.target.value))}
                                                    className={`${inputClass} mt-2`}
                                                />
                                            </div>
                                        )}
                                    </div>

                                    <button
                                        className={primaryButtonClass}
                                        onClick={fetchArtistRecommendations}
                                        aria-busy={artistLoading}
                                        aria-disabled={artistLoading}
                                    >
                                        {artistLoading ? (
                                            <>
                                                <Spinner />
                                                Loading...
                                            </>
                                        ) : (
                                            "Get recommendations"
                                        )}
                                    </button>
                                </div>
                            )}

                            {artistInputMode === "listenbrainz" && (
                                <div className={panelClass}>
                                    <button
                                        className={primaryButtonClass}
                                        onClick={() => {
                                            if (artistLoading) return;
                                            fetchListenBrainzArtistRecommendations();
                                        }}
                                        aria-busy={artistLoading}
                                        aria-disabled={artistLoading}
                                    >
                                        {artistLoading ? (
                                            <>
                                                <Spinner />
                                                Loading...
                                            </>
                                        ) : (
                                            "Predict from profile"
                                        )}
                                    </button>
                                </div>
                            )}
                        </div>

                        <div>{renderArtistResults()}</div>
                    </div>
                )}

                {activeTab === "albums" && (
                    <div className="grid gap-6 lg:grid-cols-2">
                        <div>
                            <div className={`mb-4 ${panelClass}`}>
                                <div className="mb-4 flex gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setAlbumInputMode("manual")}
                                        className={`rounded-[16px] px-4 py-2 text-sm font-semibold transition ${albumInputMode === "manual" ? subTabActiveClass : subTabInactiveClass}`}
                                    >
                                        Manual search
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setAlbumInputMode("listenbrainz")}
                                        className={`rounded-[16px] px-4 py-2 text-sm font-semibold transition ${albumInputMode === "listenbrainz" ? subTabActiveClass : subTabInactiveClass}`}
                                    >
                                        ListenBrainz profile
                                    </button>
                                </div>

                                {albumInputMode === "manual" ? (
                                    <>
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
                                                                {album.disambiguation && (
                                                                    <div className={`mt-0.5 text-xs ${dropdownMetaClass}`}>
                                                                        {album.disambiguation}
                                                                    </div>
                                                                )}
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
                                    </>
                                ) : (
                                    <>
                                        <h2 className="mb-2 text-base font-bold">ListenBrainz username</h2>
                                        <input
                                            className={inputClass}
                                            placeholder="Enter a ListenBrainz username..."
                                            value={albumLbParams.username}
                                            onChange={(e) => setAlbumLbParams((prev) => ({ ...prev, username: e.target.value }))}
                                        />

                                        <div className={nestedPanelClass}>
                                            <button
                                                type="button"
                                                onClick={() => setAlbumLbOptionalOpen((v) => !v)}
                                                className={optionalHeaderClass}
                                            >
                                                <span>Optional parameters</span>
                                                <span className={`text-sm ${subtleTextClass}`}>{albumLbOptionalOpen ? "Hide" : "Show"}</span>
                                            </button>

                                            {albumLbOptionalOpen && (
                                                <div className={`grid gap-4 border-t px-4 py-4 ${isDark ? "border-[#342d28]" : "border-[#e4d9cb]"}`}>
                                                    <div>
                                                        <label className="mb-2 block text-sm font-semibold">Range</label>
                                                        <select
                                                            className={selectClass}
                                                            value={albumLbParams.range}
                                                            onChange={(e) => setAlbumLbParams((prev) => ({ ...prev, range: e.target.value }))}
                                                        >
                                                            {LISTENBRAINZ_RANGE_OPTIONS.map((option) => (
                                                                <option key={option.value} value={option.value}>
                                                                    {option.label}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </div>

                                                    <div>
                                                        <label className="mb-2 block text-sm font-semibold">Minimum listen count</label>
                                                        <input
                                                            type="number"
                                                            min={0}
                                                            value={albumLbParams.min_listen}
                                                            onChange={(e) =>
                                                                setAlbumLbParams((prev) => ({ ...prev, min_listen: Number(e.target.value) }))
                                                            }
                                                            className={inputClass}
                                                        />
                                                    </div>

                                                    <div>
                                                        <label className="mb-2 block text-sm font-semibold">Blacklist range</label>
                                                        <select
                                                            className={selectClass}
                                                            value={albumLbParams.blacklist}
                                                            onChange={(e) => setAlbumLbParams((prev) => ({ ...prev, blacklist: e.target.value }))}
                                                        >
                                                            <option value="">No blacklist range</option>
                                                            {LISTENBRAINZ_RANGE_OPTIONS.map((option) => (
                                                                <option key={option.value} value={option.value}>
                                                                    {option.label}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </div>

                                                    <div>
                                                        <label className="mb-2 block text-sm font-semibold">Blacklist minimum</label>
                                                        <input
                                                            type="number"
                                                            min={0}
                                                            value={albumLbParams.blacklist_min}
                                                            onChange={(e) =>
                                                                setAlbumLbParams((prev) => ({ ...prev, blacklist_min: Number(e.target.value) }))
                                                            }
                                                            className={inputClass}
                                                        />
                                                    </div>

                                                    <div>
                                                        <label className="mb-2 block text-sm font-semibold">Maximum results</label>
                                                        <input
                                                            type="number"
                                                            min={1}
                                                            max={100}
                                                            value={albumLbParams.max_results}
                                                            onChange={(e) =>
                                                                setAlbumLbParams((prev) => ({ ...prev, max_results: Number(e.target.value) }))
                                                            }
                                                            className={inputClass}
                                                        />
                                                    </div>

                                                    <div>
                                                        <label className="mb-2 block text-sm font-semibold">ntfy URL</label>
                                                        <input
                                                            className={inputClass}
                                                            placeholder="Optional ntfy URL..."
                                                            value={albumLbParams.ntfy_url}
                                                            onChange={(e) => setAlbumLbParams((prev) => ({ ...prev, ntfy_url: e.target.value }))}
                                                        />
                                                    </div>

                                                    <div>
                                                        <label className="mb-2 block text-sm font-semibold">ntfy topic</label>
                                                        <input
                                                            className={inputClass}
                                                            placeholder="Optional ntfy topic..."
                                                            value={albumLbParams.ntfy_topic}
                                                            onChange={(e) => setAlbumLbParams((prev) => ({ ...prev, ntfy_topic: e.target.value }))}
                                                        />
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </>
                                )}
                            </div>

                            {albumInputMode === "manual" && (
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
                                            onClick={() => setAlbumOptionalOpen((v) => !v)}
                                            className={optionalHeaderClass}
                                        >
                                            <span>Optional parameters</span>
                                            <span className={`text-sm ${subtleTextClass}`}>{albumOptionalOpen ? "Hide" : "Show"}</span>
                                        </button>

                                        {albumOptionalOpen && (
                                            <div className={`border-t px-4 py-4 ${isDark ? "border-[#342d28]" : "border-[#e4d9cb]"}`}>
                                                <label className="block text-sm font-semibold">Blacklist albums</label>

                                                <div className="relative mt-2">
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
                                                                        {album.disambiguation && (
                                                                            <div className={`mt-0.5 text-xs ${dropdownMetaClass}`}>
                                                                                {album.disambiguation}
                                                                            </div>
                                                                        )}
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

                                                <label className="mt-5 block text-sm font-semibold">Number of recommendations</label>
                                                <input
                                                    type="number"
                                                    min={1}
                                                    max={50}
                                                    value={albumTopN}
                                                    onChange={(e) => setAlbumTopN(Number(e.target.value))}
                                                    className={`${inputClass} mt-2`}
                                                />
                                            </div>
                                        )}
                                    </div>

                                    <button
                                        className={primaryButtonClass}
                                        onClick={fetchAlbumRecommendations}
                                        aria-busy={albumLoading}
                                        aria-disabled={albumLoading}
                                    >
                                        {albumLoading ? (
                                            <>
                                                <Spinner />
                                                Loading...
                                            </>
                                        ) : (
                                            "Get recommendations"
                                        )}
                                    </button>
                                </div>
                            )}

                            {albumInputMode === "listenbrainz" && (
                                <div className={panelClass}>
                                    <button
                                        className={primaryButtonClass}
                                        onClick={() => {
                                            if (albumLoading) return;
                                            fetchListenBrainzAlbumRecommendations();
                                        }}
                                        aria-busy={albumLoading}
                                        aria-disabled={albumLoading}
                                    >
                                        {albumLoading ? (
                                            <>
                                                <Spinner />
                                                Loading...
                                            </>
                                        ) : (
                                            "Predict from profile"
                                        )}
                                    </button>
                                </div>
                            )}
                        </div>

                        <div>{renderAlbumResults()}</div>
                    </div>
                )}
            </div>
        </main>
    );
}