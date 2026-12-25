<script>
  // @ts-nocheck
  import { onMount } from 'svelte';
  import { t, getLocale } from '$lib/i18n.svelte.js';

  const KOITO_BASE = 'https://navidrome-flat.tail3d2e88.ts.net:8443';
  // Library covers straight from our bot (falls back gracefully when it is offline).
  const BOT_BASE = 'https://navidrome-flat.tail3d2e88.ts.net/bot';

  function koitoMeta(t) {
    if (!t) return null;
    return {
      artist_name: (t.artists || []).map((a) => a.name).filter(Boolean).join(', '),
      track_name: t.title || '',
      release_name: ''
    };
  }

  /** @type {Map<number, string>} */
  const albumTitleCache = new Map();

  async function fetchAlbumTitle(trackData) {
    if (!trackData) return '';
    let albumId = trackData.album_id;
    if (!albumId && trackData.id != null) {
      if (albumTitleCache.has(trackData.id)) return albumTitleCache.get(trackData.id);
      try {
        const trackRes = await fetch(`${KOITO_BASE}/apis/web/v1/track/${trackData.id}`, {
          cache: 'no-store'
        });
        if (!trackRes.ok) return '';
        albumId = (await trackRes.json())?.album_id;
      } catch (_) {
        return '';
      }
    }
    if (!albumId) return '';
    try {
      const albumRes = await fetch(`${KOITO_BASE}/apis/web/v1/album/${albumId}`, {
        cache: 'no-store'
      });
      if (!albumRes.ok) return '';
      const title = (await albumRes.json())?.title || '';
      if (trackData.id != null) albumTitleCache.set(trackData.id, title);
      return title;
    } catch (_) {
      return '';
    }
  }
  let status = $state('loading'); // loading | playing | last | none | error
  let track = $state(
    /** @type {{id: number | null, artist: string, name: string, release?: string, art?: string | null, artAlts?: string[], itunesTried?: boolean, listenedAt?: number | null} | null} */ (
      null
    )
  );
  let artBroken = $state(false);
  let tint = $state(/** @type {{r:number,g:number,b:number} | null} */ (null));
  let dialogEl = $state(null);
  let dialogOpen = $state(false);
  let navidromeLink = $state('');
  let linkLoading = $state(false);
  let linkError = $state(false);
  /** @type {Map<string, string>} */
  const navidromeLinkCache = new Map();
  /** @type {Map<string, string | null>} */
  const itunesCache = new Map();

  async function extractTint(url) {
    try {
      const res = await fetch(url, { mode: 'cors' });
      if (!res.ok) return null;
      const blob = await res.blob();
      const bmp = await createImageBitmap(blob);
      const size = 20;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return null;
      ctx.drawImage(bmp, 0, 0, size, size);
      const { data } = ctx.getImageData(0, 0, size, size);
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let i = 0; i < data.length; i += 4) {
        const a = data[i + 3];
        if (a < 200) continue;
        const rr = data[i];
        const gg = data[i + 1];
        const bb = data[i + 2];
        const max = Math.max(rr, gg, bb);
        const min = Math.min(rr, gg, bb);
        const lum = (rr + gg + bb) / 3;
        if (lum < 12 || lum > 243) continue;
        const w = 1 + (max - min) / 64;
        r += rr * w;
        g += gg * w;
        b += bb * w;
        n += w;
      }
      if (!n) return null;
      return { r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n) };
    } catch (e) {
      return null;
    }
  }

  $effect(() => {
    const url = track?.art;
    tint = null;
    if (!url) return;
    let cancelled = false;
    extractTint(url).then((c) => {
      if (!cancelled && track?.art === url) tint = c;
    });
    return () => {
      cancelled = true;
    };
  });

  function norm(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function upscaleArt(url) {
    if (!url) return null;
    return url.replace(/\/\d+x\d+bb\.(jpg|png|webp)$/i, '/600x600bb.jpg');
  }

  async function itunesCover(artist, title) {
    const cleanTitle = norm(title);
    const cleanArtist = norm(artist);
    if (!cleanTitle || !cleanArtist) return null;

    const key = `${cleanArtist}|||${cleanTitle}`;
    if (itunesCache.has(key)) return itunesCache.get(key) || null;

    try {
      const params = new URLSearchParams({
        term: `${artist} ${title}`,
        entity: 'song',
        limit: '10',
        country: 'ru'
      });
      const res = await fetch(`https://itunes.apple.com/search?${params}`);
      if (!res.ok) return null;
      const data = await res.json();
      const results = Array.isArray(data?.results) ? data.results : [];

      const exact = results.find((r) => {
        const rTitle = norm(r?.trackName);
        const rArtist = norm(r?.artistName);
        return rTitle === cleanTitle && (rArtist.includes(cleanArtist) || cleanArtist.includes(rArtist));
      });

      const art = exact ? upscaleArt(exact.artworkUrl100) : null;
      itunesCache.set(key, art);
      return art;
    } catch (e) {
      return null;
    }
  }

  function coverCandidates(meta) {
    const mapping = meta?.mbid_mapping;
    const mbid = mapping?.caa_release_mbid || mapping?.release_mbid;
    const caaId = mapping?.caa_id;
    /** @type {string[]} */
    const out = [];
    if (mbid && caaId) {
      out.push(`https://archive.org/download/mbid-${mbid}/mbid-${mbid}-${caaId}_thumb250.jpg`);
    }
    if (mbid) {
      out.push(`https://coverartarchive.org/release/${mbid}/front-250`);
    }
    return [...new Set(out)];
  }

  function displayArtist(meta) {
    const raw = meta?.artist_name || '';
    const names = meta?.additional_info?.artist_names;
    if (raw.includes('•') || raw.includes('·')) {
      if (Array.isArray(names) && names.length) {
        const cleaned = names
          .map((n) => String(n).split('•')[0].split('·')[0].trim())
          .filter(Boolean);
        const uniq = [...new Set(cleaned)];
        if (uniq.length) return uniq.join(', ');
      }
      return raw.split('•')[0].split('·')[0].trim();
    }
    return raw;
  }

  function formatPlayedAt(tsSeconds) {
    if (!tsSeconds) return '';
    const d = new Date(tsSeconds * 1000);
    const now = new Date();
    const locale = getLocale() === 'ru' ? 'ru-RU' : 'en-US';
    const time = d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
    const sameDay = d.toDateString() === now.toDateString();
    if (sameDay) return getLocale() === 'ru' ? `Сегодня, ${time}` : `Today, ${time}`;
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    if (d.toDateString() === yesterday.toDateString()) {
      return getLocale() === 'ru' ? `Вчера, ${time}` : `Yesterday, ${time}`;
    }
    const date = d.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
    return `${date}, ${time}`;
  }

  /** @type {Map<string, {art: string | null, artAlts: string[], artBroken: boolean, itunesTried: boolean}>} */
  const artState = new Map();

  function trackKey(artist, name, release) {
    return `${artist}|||${name}|||${release}`;
  }

  function botCover(meta) {
    const title = meta?.track_name || '';
    if (!title) return null;
    const params = new URLSearchParams({
      artist: displayArtist(meta) || meta?.artist_name || '',
      title,
      album: meta?.release_name || '',
      w: '600'
    });
    return `${BOT_BASE}/api/cover?${params}`;
  }

  function buildTrack(meta, listenedAt, id = null) {
    const bot = botCover(meta);
    const arts = [...(bot ? [bot] : []), ...coverCandidates(meta)];
    const artist = displayArtist(meta);
    const name = meta?.track_name || '';
    const release = meta?.release_name || '';
    const saved = artState.get(trackKey(artist, name, release));
    return {
      id,
      artist,
      name,
      release,
      art: saved ? saved.art : arts[0] ?? null,
      artAlts: saved ? saved.artAlts : arts.slice(1),
      itunesTried: saved?.itunesTried ?? false,
      listenedAt: listenedAt ?? null
    };
  }

  function saveArtState() {
    if (!track) return;
    artState.set(trackKey(track.artist, track.name, track.release), {
      art: track.art,
      artAlts: track.artAlts || [],
      artBroken,
      itunesTried: track.itunesTried || false
    });
  }

  async function handleArtError() {
    if (!track) return;
    const key = trackKey(track.artist, track.name, track.release);
    if (track.artAlts?.length) {
      const [next, ...rest] = track.artAlts;
      track = { ...track, art: next, artAlts: rest };
      saveArtState();
      return;
    }
    if (!track.itunesTried) {
      track = { ...track, itunesTried: true };
      const artist = track.artist;
      const name = track.name;
      const art = await itunesCover(artist, name);
      if (art && track && trackKey(track.artist, track.name, track.release) === key) {
        track = { ...track, art, artAlts: [] };
        saveArtState();
        return;
      }
    }
    artBroken = true;
    saveArtState();
  }

  async function loadNowPlaying() {
    try {
      const nowRes = await fetch(`${KOITO_BASE}/apis/web/v1/now-playing`, {
        cache: 'no-store'
      });
      const nowData = await nowRes.json();

      if (nowData?.currently_playing && nowData?.track) {
        const meta = koitoMeta(nowData.track);
        const albumTitle = await fetchAlbumTitle(nowData.track);
        const next = buildTrack({ ...meta, release_name: albumTitle }, null, nowData.track.id ?? null);
        artBroken =
          artState.get(trackKey(next.artist, next.name, next.release))?.artBroken ?? false;
        track = next;
        status = 'playing';
        return;
      }

      const lastRes = await fetch(
        `${KOITO_BASE}/apis/web/v1/listens?limit=1&period=all_time`,
        { cache: 'no-store' }
      );
      const lastData = await lastRes.json();
      const last = lastData?.items?.[0];

      if (last?.track) {
        const listenedAt = last.time ? Math.floor(Date.parse(last.time) / 1000) : null;
        const albumTitle = await fetchAlbumTitle(last.track);
        const next = buildTrack({ ...koitoMeta(last.track), release_name: albumTitle }, listenedAt, last.track.id ?? null);
        artBroken =
          artState.get(trackKey(next.artist, next.name, next.release))?.artBroken ?? false;
        track = next;
        status = 'last';
      } else {
        track = null;
        status = 'none';
      }
    } catch (e) {
      status = 'error';
    }
  }

  function openDialog() {
    if (!track) return;
    dialogOpen = true;
    if (dialogEl && !dialogEl.open) dialogEl.showModal();
  }

  function closeDialog() {
    dialogEl?.close();
    dialogOpen = false;
  }

  $effect(() => {
    if (!dialogOpen || !track) return;
    const current = track;
    const key = trackKey(current.artist, current.name, current.release);
    if (navidromeLinkCache.has(key)) {
      navidromeLink = navidromeLinkCache.get(key);
      linkError = false;
      linkLoading = false;
      return;
    }
    let cancelled = false;
    navidromeLink = '';
    linkError = false;
    linkLoading = true;
    const params = new URLSearchParams({
      artist: current.artist,
      title: current.name,
      album: current.release || ''
    });
    fetch(`${BOT_BASE}/api/link?${params}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data?.url) {
          navidromeLinkCache.set(key, data.url);
          navidromeLink = data.url;
        } else {
          linkError = true;
        }
      })
      .catch(() => {
        if (!cancelled) linkError = true;
      })
      .finally(() => {
        if (!cancelled) linkLoading = false;
      });
    return () => {
      cancelled = true;
    };
  });

  onMount(() => {
    let busy = false;
    async function refresh() {
      if (busy) return;
      busy = true;
      try {
        await loadNowPlaying();
      } finally {
        busy = false;
      }
    }

    refresh();
    const id = setInterval(refresh, 10000);

    const onVisible = () => {
      if (!document.hidden) refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    window.addEventListener('online', onVisible);

    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      window.removeEventListener('online', onVisible);
    };
  });
</script>

<div
  class="rounded-2xl border border-border bg-surface-container-high px-5 py-4 transition-colors duration-500"
  style={tint
    ? `background-image: linear-gradient(135deg, rgba(${tint.r}, ${tint.g}, ${tint.b}, 0.30), rgba(${tint.r}, ${tint.g}, ${tint.b}, 0.10) 55%, rgba(${tint.r}, ${tint.g}, ${tint.b}, 0.04))`
    : undefined}
>
  {#if status === 'loading'}
    <p class="mb-3 text-sm tracking-wide text-muted">
      {t('now_playing_loading')}
    </p>
  {/if}

  {#if track}
    <div class="flex items-center gap-3 sm:gap-4">
      {#if track.art && !artBroken}
        <img
          src={track.art}
          alt={track.release ? `${track.artist} - ${track.release}` : `${track.artist} - ${track.name}`}
          class="h-16 w-16 shrink-0 rounded-xl border border-border object-cover bg-surface-container-highest sm:h-20 sm:w-20"
          referrerpolicy="no-referrer"
          onerror={handleArtError}
        />
      {:else}
        <div class="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-container-highest text-muted sm:h-20 sm:w-20">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 3a1 1 0 0 1 1 1v9.17a3 3 0 1 1-2-2.83V6.5L7 7.4V16a3 3 0 1 1-2-2.83V7a1 1 0 0 1 .76-.97l6-1.5A1 1 0 0 1 12 3Z"/>
          </svg>
        </div>
      {/if}

      <div class="min-w-0 flex-1">
        <p class="truncate text-sm font-medium text-fg sm:text-base">{track.artist} — {track.name}</p>
        {#if track.release}
          <p class="mt-1 truncate text-xs text-muted sm:text-sm">{track.release}</p>
        {/if}
        {#if status === 'playing'}
          <p class="mt-1 truncate text-xs text-muted sm:text-sm">{t('now_playing')}</p>
        {:else if status === 'error'}
          <p class="mt-1 truncate text-xs text-muted sm:text-sm">{t('now_playing_error')}</p>
        {:else if track.listenedAt}
          <p class="mt-1 truncate text-xs text-muted sm:text-sm">{formatPlayedAt(track.listenedAt)}</p>
        {/if}
      </div>

      <button
        type="button"
        class="ml-auto inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-surface-container-highest text-muted transition hover:border-primary hover:text-primary"
        aria-label={t('open_track')}
        title={t('open_track')}
        onclick={openDialog}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M13 5h6v6M19 5l-8 8" />
          <path d="M19 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4" />
        </svg>
      </button>
    </div>
  {:else if status !== 'loading'}
    {#if status === 'error'}
      <p class="text-sm text-muted">{t('now_playing_error')}</p>
    {:else}
      <p class="text-sm text-muted">{t('nothing_playing')}</p>
    {/if}
  {/if}
</div>

<dialog
  bind:this={dialogEl}
  onclose={() => (dialogOpen = false)}
  onclick={(e) => {
    if (e.target === dialogEl) closeDialog();
  }}
  aria-labelledby="open-track-title"
  class="fixed inset-0 m-auto max-h-[85vh] w-[min(28rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-border bg-surface-container-low p-0 text-fg elev-2 backdrop:bg-black/55"
>
  {#if track}
    <div class="flex items-start justify-between gap-3 border-b border-border/70 px-5 py-4">
      <div class="min-w-0">
        <h3 id="open-track-title" class="text-lg font-bold tracking-tight">{t('open_track')}</h3>
        <p class="mt-0.5 truncate text-sm text-muted">{track.artist} — {track.name}</p>
      </div>
      <button
        type="button"
        class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-surface-container-highest text-muted transition hover:border-primary hover:text-primary"
        aria-label={t('close')}
        onclick={closeDialog}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </div>

    <div class="flex flex-col gap-2.5 p-4">
      {#if navidromeLink}
        <a
          href={navidromeLink}
          target="_blank"
          rel="noopener noreferrer"
          onclick={closeDialog}
          class="flex items-center gap-3 rounded-xl border border-border bg-surface-container-high px-4 py-3 transition hover:border-primary hover:bg-primary-container/30"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" class="shrink-0 text-primary" aria-hidden="true">
            <path d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z" />
          </svg>
          <span class="text-sm font-medium text-fg">{t('open_navidrome')}</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="ml-auto shrink-0 text-muted" aria-hidden="true">
            <path d="M13 5h6v6M19 5l-8 8" />
            <path d="M19 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4" />
          </svg>
        </a>
      {:else}
        <div class="flex items-center gap-3 rounded-xl border border-border bg-surface-container-high px-4 py-3 text-sm text-muted">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" class="shrink-0 text-primary" aria-hidden="true">
            <path d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z" />
          </svg>
          <span>{linkError ? t('link_error') : linkLoading ? t('link_loading') : t('open_navidrome')}</span>
        </div>
      {/if}

      {#if track.id != null}
        <a
          href={`${KOITO_BASE}/track/${track.id}`}
          target="_blank"
          rel="noopener noreferrer"
          onclick={closeDialog}
          class="flex items-center gap-3 rounded-xl border border-border bg-surface-container-high px-4 py-3 transition hover:border-primary hover:bg-primary-container/30"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="shrink-0 text-tertiary" aria-hidden="true">
            <path d="M3 3v18h18" />
            <path d="m7 14 4-4 3 3 5-6" />
          </svg>
          <span class="text-sm font-medium text-fg">{t('open_koito')}</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="ml-auto shrink-0 text-muted" aria-hidden="true">
            <path d="M13 5h6v6M19 5l-8 8" />
            <path d="M19 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4" />
          </svg>
        </a>
      {/if}
    </div>
  {/if}
</dialog>
