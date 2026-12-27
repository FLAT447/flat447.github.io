<script>
  import { onMount } from 'svelte';
  import { t } from '$lib/i18n.svelte.js';
  import { initialLoad } from '$lib/loading.svelte.js';
  import Md3LoadingIndicator from '$lib/components/Md3LoadingIndicator.svelte';

  let done = $state(false);
  let hidden = $state(false);
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let hideTimer;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let fallbackTimer;

  const ready = $derived(initialLoad.koito);

  function finish() {
    if (done) return;
    done = true;
    document.body.classList.remove('overflow-hidden');
    hideTimer = setTimeout(() => (hidden = true), 550);
  }

  $effect(() => {
    if (ready) finish();
  });

  onMount(() => {
    document.body.classList.add('overflow-hidden');
    // Never keep the visitor behind the loader if something hangs.
    fallbackTimer = setTimeout(finish, 8000);
    return () => {
      clearTimeout(fallbackTimer);
      clearTimeout(hideTimer);
      document.body.classList.remove('overflow-hidden');
    };
  });
</script>

{#if !hidden}
  <div
    class="site-preloader fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 bg-bg px-6 transition-opacity duration-500 sm:gap-5 {done
      ? 'pointer-events-none opacity-0'
      : 'opacity-100'}"
    role="status"
    aria-live="polite"
  >
    <Md3LoadingIndicator size={64} class="text-primary" />

    <p class="text-2xl font-bold tracking-[0.22em] text-fg sm:text-3xl">FLAT447</p>

    <p class="text-xs text-muted sm:text-sm">{t('loading_koito')}</p>
  </div>
{/if}

<style>
  .site-preloader {
    background-color: var(--bg);
  }
</style>
