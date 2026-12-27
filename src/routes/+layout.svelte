<script>
  import '../app.css';
  import { onMount } from 'svelte';
  import Background from '$lib/components/Background.svelte';
  import Toast from '$lib/components/Toast.svelte';
  import Preloader from '$lib/components/Preloader.svelte';
  import LangToggle from '$lib/components/LangToggle.svelte';
  import ThemeToggle from '$lib/components/ThemeToggle.svelte';
  import { getLocale } from '$lib/i18n.svelte.js';

  let { children } = $props();

  $effect(() => {
    document.documentElement.lang = getLocale();
  });

  onMount(() => {
    const scrollToHash = () => {
      const hash = decodeURIComponent(window.location.hash.slice(1));
      if (!hash) return;
      const el = document.getElementById(hash);
      if (el) {
        requestAnimationFrame(() => el.scrollIntoView({ block: 'start' }));
      }
    };

    scrollToHash();
    window.addEventListener('hashchange', scrollToHash);
    return () => window.removeEventListener('hashchange', scrollToHash);
  });
</script>

<Preloader />

<Background />

<Toast />

<div class="min-h-screen" id="top">
  <div class="fixed right-2.5 top-2.5 z-50 flex items-center gap-0.5 rounded-full border border-border bg-surface-container-highest/95 p-0.5 elev-2 backdrop-blur-xl sm:right-5 sm:top-5 sm:gap-1 sm:p-1">
    <LangToggle />
    <ThemeToggle />
  </div>

  <main class="mx-auto w-full max-w-4xl px-3 pt-4 pb-12 sm:px-5 sm:pt-6 sm:pb-24">
    {@render children()}
  </main>
</div>
