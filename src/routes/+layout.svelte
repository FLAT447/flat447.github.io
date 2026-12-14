<script>
  import '../app.css';
  import { onMount } from 'svelte';
  import Background from '$lib/components/Background.svelte';
  import Toast from '$lib/components/Toast.svelte';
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

<Background />

<Toast />

<div class="min-h-screen" id="top">
  <div class="fixed right-4 top-4 z-50 flex items-center gap-1 rounded-full border border-border bg-surface-container-highest/95 p-1 elev-2 backdrop-blur-xl sm:right-5 sm:top-5">
    <LangToggle />
    <ThemeToggle />
  </div>

  <main class="mx-auto w-full max-w-4xl px-4 pt-6 pb-16 sm:px-5 sm:pb-24">
    {@render children()}
  </main>
</div>
