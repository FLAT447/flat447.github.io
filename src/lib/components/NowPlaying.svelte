<script>
  // @ts-nocheck
  import { onMount } from 'svelte';
  import { t, getLocale } from '$lib/i18n.svelte.js';
  import Cover from '$lib/components/Cover.svelte';
  import MarqueeText from '$lib/components/MarqueeText.svelte';
  import Md3LoadingIndicator from '$lib/components/Md3LoadingIndicator.svelte';
  import { markKoitoReady } from '$lib/loading.svelte.js';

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
  let history = $state(
    /** @type {Array<{id: number | null, artist: string, name: string, release?: string, art?: string | null, artAlts?: string[], itunesTried?: boolean, listenedAt?: number | null}>} */ (
      []
    )
  );
  /** @type {Record<string, {r:number,g:number,b:number} | null>} */
  let tints = $state({});
  let dialogEl = $state(null);
  let dialogTrack = $state(null);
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

  /** @type {Map<string, {r:number,g:number,b:number} | null>} */
  const tintCache = new Map();
  /** @type {Map<string, Promise<{r:number,g:number,b:number} | null>>} */
  const tintRequests = new Map();

  function ensureTint(url) {
    if (!url) return Promise.resolve(null);
    if (tintCache.has(url)) return Promise.resolve(tintCache.get(url) ?? null);
    if (tintRequests.has(url)) return tintRequests.get(url);
    const req = extractTint(url)
      .then((c) => {
        tintCache.set(url, c);
        tints[url] = c;
        return c;
      })
      .catch(() => {
        tintCache.set(url, null);
        tints[url] = null;
        return null;
      })
      .finally(() => tintRequests.delete(url));
    tintRequests.set(url, req);
    return req;
  }

  function gradientFor(url, peak = 0.3) {
    const c = url ? tints[url] : null;
    if (!c) return undefined;
    const a = peak;
    const b = +(peak * 0.33).toFixed(3);
    const d = +(peak * 0.13).toFixed(3);
    return `linear-gradient(135deg, rgba(${c.r}, ${c.g}, ${c.b}, ${a}), rgba(${c.r}, ${c.g}, ${c.b}, ${b}) 55%, rgba(${c.r}, ${c.g}, ${c.b}, ${d}))`;
  }

  function artUrls() {
    const urls = [];
    if (track?.art && !artBroken) urls.push(track.art);
    for (const item of history) {
      if (item.art) urls.push(item.art);
    }
    if (dialogTrack?.art) urls.push(dialogTrack.art);
    return [...new Set(urls)];
  }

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

  function historyTrackKey(item) {
    return item?.id != null ? `id:${item.id}` : `${item?.artist || ''}|||${item?.name || ''}`;
  }

  // Koito uses an all-zero UUID for tracks/albums without a cover and serves
  // a placeholder SVG (HTTP 200) there, so an <img> error never fires.
  const KOITO_MISSING_IMAGE_ID = '00000000-0000-0000-0000-000000000000';

  function koitoImageUrl(image) {
    const path = image?.large || image?.medium || image?.small || image?.xs;
    if (!path || path.includes(KOITO_MISSING_IMAGE_ID)) return null;
    if (/^https?:\/\//i.test(path)) return path;
    return `${KOITO_BASE}${path.startsWith('/') ? '' : '/'}${path}`;
  }

  /** @type {Map<string, {art: string | null, artAlts: string[]}>} */
  const historyArtState = new Map();

  function buildHistoryTrack(item) {
    const raw = item?.track;
    if (!raw) return null;
    const meta = koitoMeta(raw);
    const listenedAt = item?.time ? Math.floor(Date.parse(item.time) / 1000) : null;
    const base = buildTrack(meta, listenedAt, raw.id ?? null);
    const imageUrl = koitoImageUrl(raw.image);
    let built = base;
    if (imageUrl) {
      const fallbackArts = [base.art, ...(base.artAlts || [])].filter(
        (url) => url && url !== imageUrl
      );
      built = {
        ...base,
        art: imageUrl,
        artAlts: [...new Set(fallbackArts)]
      };
    }
    const saved = historyArtState.get(historyTrackKey(built));
    if (saved) {
      built = { ...built, art: saved.art, artAlts: saved.artAlts };
    }
    return built;
  }

  function handleHistoryArtError(key) {
    history = history.map((item) => {
      if (historyTrackKey(item) !== key) return item;
      let next;
      if (item.artAlts?.length) {
        const [art, ...rest] = item.artAlts;
        ensureTint(art);
        next = { ...item, art, artAlts: rest };
      } else {
        next = { ...item, art: null, artAlts: [] };
      }
      historyArtState.set(key, {
        art: next.art ?? null,
        artAlts: next.artAlts || []
      });
      return next;
    });
  }

  async function loadHistory(exclude) {
    try {
      const res = await fetch(
        `${KOITO_BASE}/apis/web/v1/listens?limit=50&period=all_time`,
        { cache: 'no-store' }
      );
      if (!res.ok) return;
      const data = await res.json();
      const items = Array.isArray(data?.items) ? data.items : [];
      const seen = new Set();
      if (exclude) {
        if (exclude.id != null) seen.add(`id:${exclude.id}`);
        seen.add(`name:${norm(exclude.artist)}|||${norm(exclude.name)}`);
      }
      /** @type {typeof history} */
      const next = [];
      for (const item of items) {
        const raw = item?.track;
        if (!raw) continue;
        const nameKey = `name:${norm(koitoMeta(raw).artist_name)}|||${norm(raw.title)}`;
        const keys = raw.id != null ? [`id:${raw.id}`, nameKey] : [nameKey];
        if (keys.some((k) => seen.has(k))) continue;
        keys.forEach((k) => seen.add(k));
        const built = buildHistoryTrack(item);
        if (built && built.name && built.artist) next.push(built);
        if (next.length >= 6) break;
      }
      history = next;
    } catch (_) {
      // keep previous history if loading fails
    }
  }

  async function handleArtError() {
    if (!track) return;
    const key = trackKey(track.artist, track.name, track.release);
    if (track.artAlts?.length) {
      const [next, ...rest] = track.artAlts;
      track = { ...track, art: next, artAlts: rest };
      ensureTint(next);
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
        ensureTint(art);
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
        await loadHistory(next);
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
        await loadHistory(next);
      } else {
        track = null;
        history = [];
        status = 'none';
      }
    } catch (e) {
      status = 'error';
    }
  }

  function showDialog(selectedTrack) {
    if (!selectedTrack) return;
    if (selectedTrack.art) ensureTint(selectedTrack.art);
    dialogTrack = selectedTrack;
    dialogOpen = true;
    if (dialogEl && !dialogEl.open) dialogEl.showModal();
  }

  function openDialog() {
    showDialog(track);
  }

  function openHistoryDialog(selectedTrack) {
    showDialog(selectedTrack);
  }

  function closeDialog() {
    dialogEl?.close();
    dialogOpen = false;
  }

  $effect(() => {
    if (!dialogOpen || !dialogTrack) return;
    const current = dialogTrack;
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
    let initialSettled = false;
    async function refresh() {
      if (busy) return;
      busy = true;
      try {
        await loadNowPlaying();
      } finally {
        busy = false;
        if (!initialSettled) {
          initialSettled = true;
          markKoitoReady();
        }
        // Covers and gradients load asynchronously in the background.
        for (const url of artUrls()) ensureTint(url);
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
  class="rounded-2xl border border-border bg-surface-container-high px-3.5 py-3 transition-colors duration-500 sm:px-5 sm:py-4"
  style={gradientFor(track?.art, 0.3) ? `background-image: ${gradientFor(track?.art, 0.3)}` : undefined}
>
  {#if status === 'loading' && !track}
    <div class="flex items-center gap-2.5 sm:gap-4" aria-busy="true" aria-label={t('now_playing_loading')}>
      <span class="w-3 shrink-0 text-center text-[10px] font-medium tabular-nums text-muted sm:w-4 sm:text-xs">
        1
      </span>
      <div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-container-highest text-primary/80 sm:h-20 sm:w-20 sm:rounded-xl">
        <Md3LoadingIndicator size={26} />
      </div>
      <div class="min-w-0 flex-1 space-y-2 sm:space-y-2.5">
        <div class="shimmer h-3.5 w-2/3 rounded-full bg-surface-container-highest sm:h-4"></div>
        <div class="shimmer h-3 w-1/3 rounded-full bg-surface-container-highest sm:h-3.5"></div>
      </div>
      <div class="shimmer ml-auto h-8 w-8 shrink-0 rounded-full border border-border bg-surface-container-highest sm:h-10 sm:w-10"></div>
    </div>
  {/if}

  {#if track}
    <div class="flex items-center gap-2.5 sm:gap-4">
      <span class="w-3 shrink-0 text-center text-[10px] font-medium tabular-nums text-muted sm:w-4 sm:text-xs">
        1
      </span>
      {#if track.art && !artBroken}
        <Cover
          src={track.art}
          alt={track.release ? `${track.artist} - ${track.release}` : `${track.artist} - ${track.name}`}
          class="h-12 w-12 shrink-0 rounded-lg border border-border sm:h-20 sm:w-20 sm:rounded-xl"
          referrerpolicy="no-referrer"
          onerror={handleArtError}
        />
      {:else}
        <div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-container-highest text-muted sm:h-20 sm:w-20 sm:rounded-xl">
          <svg class="h-5 w-5 sm:h-7 sm:w-7" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 3a1 1 0 0 1 1 1v9.17a3 3 0 1 1-2-2.83V6.5L7 7.4V16a3 3 0 1 1-2-2.83V7a1 1 0 0 1 .76-.97l6-1.5A1 1 0 0 1 12 3Z"/>
          </svg>
        </div>
      {/if}

      <div class="min-w-0 flex-1">
        <MarqueeText
          tag="p"
          class="text-xs font-medium text-fg sm:text-base"
          text={`${track.artist} — ${track.name}`}
        />
        {#if track.release}
          <MarqueeText
            tag="p"
            class="mt-0.5 text-[11px] text-muted sm:mt-1 sm:text-sm"
            text={track.release}
          />
        {/if}
        {#if status === 'playing'}
          <MarqueeText
            tag="p"
            class="mt-0.5 text-[11px] text-muted sm:mt-1 sm:text-sm"
            text={t('now_playing')}
          />
        {:else if status === 'error'}
          <MarqueeText
            tag="p"
            class="mt-0.5 text-[11px] text-muted sm:mt-1 sm:text-sm"
            text={t('now_playing_error')}
          />
        {:else if track.listenedAt}
          <MarqueeText
            tag="p"
            class="mt-0.5 text-[11px] text-muted sm:mt-1 sm:text-sm"
            text={formatPlayedAt(track.listenedAt)}
          />
        {/if}
      </div>

      <button
        type="button"
        class="ml-auto inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-surface-container-highest text-muted transition hover:border-primary hover:text-primary sm:h-10 sm:w-10"
        aria-label={t('open_track')}
        title={t('open_track')}
        onclick={openDialog}
      >
        <svg class="h-4 w-4 sm:h-[18px] sm:w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M13 5h6v6M19 5l-8 8" />
          <path d="M19 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4" />
        </svg>
      </button>
    </div>
  {:else if status !== 'loading'}
    {#if status === 'error'}
      <p class="text-xs text-muted sm:text-sm">{t('now_playing_error')}</p>
    {:else}
      <p class="text-xs text-muted sm:text-sm">{t('nothing_playing')}</p>
    {/if}
  {/if}
</div>

{#if history.length > 0}
  <div class="mt-1.5 sm:mt-2">
    <div class="grid grid-cols-1 gap-1.5 min-[420px]:grid-cols-2 sm:gap-2">
      {#each history as item, index (historyTrackKey(item))}
        {@const key = historyTrackKey(item)}
        <button
          type="button"
          onclick={() => openHistoryDialog(item)}
          class="group flex w-full min-w-0 items-center gap-2 rounded-xl border border-border bg-surface-container-high px-2.5 py-1.5 text-left transition hover:border-primary hover:bg-primary-container/25 sm:gap-2.5 sm:rounded-2xl sm:px-3 sm:py-2"
          style={gradientFor(item.art, 0.22) ? `background-image: ${gradientFor(item.art, 0.22)}` : undefined}
        >
          <span class="w-3 shrink-0 text-center text-[10px] font-medium tabular-nums text-muted sm:w-4 sm:text-xs">
            {index + 2}
          </span>
          <div class="h-8 w-8 shrink-0 overflow-hidden rounded-md border border-border bg-surface-container-highest sm:h-11 sm:w-11 sm:rounded-lg">
            {#if item.art}
              <Cover
                src={item.art}
                alt={item.artist ? `${item.artist} - ${item.name}` : item.name}
                class="h-full w-full"
                referrerpolicy="no-referrer"
                loading="lazy"
                onerror={() => handleHistoryArtError(key)}
              />
            {:else}
              <div class="flex h-full w-full items-center justify-center text-muted">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" class="sm:h-[18px] sm:w-[18px]">
                  <path d="M12 3a1 1 0 0 1 1 1v9.17a3 3 0 1 1-2-2.83V6.5L7 7.4V16a3 3 0 1 1-2-2.83V7a1 1 0 0 1 .76-.97l6-1.5A1 1 0 0 1 12 3Z"/>
                </svg>
              </div>
            {/if}
          </div>
          <div class="min-w-0 flex-1">
            <MarqueeText
              tag="p"
              class="text-[11px] font-medium text-fg sm:text-sm"
              text={`${item.artist} — ${item.name}`}
            />
            {#if item.listenedAt}
              <MarqueeText
                tag="p"
                class="mt-0.5 text-[10px] text-muted sm:text-xs"
                text={formatPlayedAt(item.listenedAt)}
              />
            {/if}
          </div>
          <span class="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border bg-surface-container-highest text-muted transition group-hover:border-primary group-hover:text-primary sm:h-7 sm:w-7">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="sm:h-[13px] sm:w-[13px]">
              <path d="M13 5h6v6M19 5l-8 8" />
              <path d="M19 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4" />
            </svg>
          </span>
        </button>
      {/each}
    </div>

    <div class="my-2 h-px bg-border/60 sm:my-3" aria-hidden="true"></div>

    <a
      href={KOITO_BASE}
      target="_blank"
      rel="noopener noreferrer"
      class="group flex w-full items-center justify-center gap-2 rounded-xl border border-border bg-surface-container-high px-3 py-2 text-xs font-medium text-fg transition hover:border-primary hover:bg-primary-container/25 sm:rounded-2xl sm:px-4 sm:py-2.5 sm:text-sm"
    >
      <span class="relative inline-block h-4 w-4 shrink-0 sm:h-[18px] sm:w-[18px]" aria-hidden="true">
        <span
          class="absolute inset-0 bg-primary"
          style="-webkit-mask: url('/koito-logo.png') center / contain no-repeat; mask: url('/koito-logo.png') center / contain no-repeat;"
        ></span>
        <span
          class="absolute inset-0 bg-black/35"
          style="-webkit-mask: url('/koito-logo-shade.png') center / contain no-repeat; mask: url('/koito-logo-shade.png') center / contain no-repeat;"
        ></span>
      </span>
      <span>{t('koito_stats')}</span>
      <svg class="h-3.5 w-3.5 shrink-0 text-muted transition group-hover:text-primary sm:h-4 sm:w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M13 5h6v6M19 5l-8 8" />
        <path d="M19 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4" />
      </svg>
    </a>
  </div>
{/if}

<dialog
  bind:this={dialogEl}
  onclose={() => (dialogOpen = false)}
  onclick={(e) => {
    if (e.target === dialogEl) closeDialog();
  }}
  aria-labelledby="open-track-title"
  class="fixed inset-0 m-auto max-h-[85vh] w-[min(28rem,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl border border-border bg-surface-container-low p-0 text-fg elev-2 backdrop:bg-black/55 sm:w-[min(28rem,calc(100vw-2rem))]"
  style={gradientFor(dialogTrack?.art, 0.24) ? `background-image: ${gradientFor(dialogTrack?.art, 0.24)}` : undefined}
>
  {#if dialogTrack}
    <div class="flex items-start justify-between gap-2.5 border-b border-border/70 px-4 py-3 sm:gap-3 sm:px-5 sm:py-4">
      <div class="min-w-0">
        <h3 id="open-track-title" class="text-base font-bold tracking-tight sm:text-lg">{t('open_track')}</h3>
        <MarqueeText
          tag="p"
          class="mt-0.5 text-xs text-muted sm:text-sm"
          text={`${dialogTrack.artist} — ${dialogTrack.name}`}
        />
      </div>
      <button
        type="button"
        class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-surface-container-highest text-muted transition hover:border-primary hover:text-primary sm:h-9 sm:w-9"
        aria-label={t('close')}
        onclick={closeDialog}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </div>

    <div class="flex flex-col gap-2 p-3 sm:gap-2.5 sm:p-4">
      {#if navidromeLink}
        <a
          href={navidromeLink}
          target="_blank"
          rel="noopener noreferrer"
          onclick={closeDialog}
          class="flex items-center gap-2.5 rounded-xl border border-border bg-surface-container-high px-3 py-2.5 transition hover:border-primary hover:bg-primary-container/30 sm:gap-3 sm:px-4 sm:py-3"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" class="shrink-0 text-primary sm:h-[22px] sm:w-[22px]" aria-hidden="true">
            <path d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z" />
          </svg>
          <span class="text-xs font-medium text-fg sm:text-sm">{t('open_navidrome')}</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="ml-auto shrink-0 text-muted" aria-hidden="true">
            <path d="M13 5h6v6M19 5l-8 8" />
            <path d="M19 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4" />
          </svg>
        </a>
      {:else}
        <div class="flex items-center gap-2.5 rounded-xl border border-border bg-surface-container-high px-3 py-2.5 text-xs text-muted sm:gap-3 sm:px-4 sm:py-3 sm:text-sm">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" class="shrink-0 text-primary sm:h-[22px] sm:w-[22px]" aria-hidden="true">
            <path d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z" />
          </svg>
          <span>{linkError ? t('link_error') : linkLoading ? t('link_loading') : t('open_navidrome')}</span>
        </div>
      {/if}

      {#if dialogTrack.id != null}
        <a
          href={`${KOITO_BASE}/track/${dialogTrack.id}`}
          target="_blank"
          rel="noopener noreferrer"
          onclick={closeDialog}
          class="flex items-center gap-2.5 rounded-xl border border-border bg-surface-container-high px-3 py-2.5 transition hover:border-primary hover:bg-primary-container/30 sm:gap-3 sm:px-4 sm:py-3"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="shrink-0 text-tertiary sm:h-[22px] sm:w-[22px]" aria-hidden="true">
            <path d="M3 3v18h18" />
            <path d="m7 14 4-4 3 3 5-6" />
          </svg>
          <span class="text-xs font-medium text-fg sm:text-sm">{t('open_koito')}</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="ml-auto shrink-0 text-muted" aria-hidden="true">
            <path d="M13 5h6v6M19 5l-8 8" />
            <path d="M19 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4" />
          </svg>
        </a>
      {/if}
    </div>
  {/if}
</dialog>
