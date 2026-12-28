<script>
  import LangToggle from '$lib/components/LangToggle.svelte';
  import MarqueeText from '$lib/components/MarqueeText.svelte';
  import ThemeToggle from '$lib/components/ThemeToggle.svelte';
  import { t } from '$lib/i18n.svelte.js';

  const links = [
    { href: '#now-playing', key: 'now_playing' },
    { href: '#projects', key: 'projects' },
    { href: '#socials', key: 'socials' },
    { href: '#support', key: 'support' }
  ];

  let open = $state(false);

  function close() {
    open = false;
  }

  /** @param {KeyboardEvent} e */
  function onKeydown(e) {
    if (e.key === 'Escape') close();
  }

  $effect(() => {
    if (typeof document === 'undefined' || !open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  });
</script>

<svelte:window onkeydown={onKeydown} />

<header class="sticky top-0 z-40 border-b border-border/60 bg-bg/85 backdrop-blur-xl">
  <div class="mx-auto flex w-full max-w-4xl items-center justify-between gap-3 px-4 py-3 sm:px-5">
    <div class="flex min-w-0 items-center gap-2 sm:gap-3">
      <button
        type="button"
        class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-surface-container-highest text-fg transition hover:border-primary hover:text-primary md:hidden"
        aria-label={open ? t('close_menu') : t('open_menu')}
        aria-expanded={open}
        aria-controls="mobile-drawer"
        onclick={() => (open = !open)}
      >
        {#if open}
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        {:else}
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        {/if}
      </button>

      <a
        href="#top"
        class="inline-flex min-w-0 shrink-0 items-center gap-2 text-xl font-bold tracking-tight text-fg transition hover:text-primary"
        onclick={close}
      >
        <span class="h-2.5 w-2.5 rounded-full bg-primary shadow-[0_0_12px_var(--primary)]"></span>
        <MarqueeText text="FLAT447" />
      </a>
    </div>

    <nav class="hidden items-center gap-1 md:flex" aria-label={t('sections')}>
      {#each links as link}
        <a
          href={link.href}
          class="whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium text-muted transition hover:bg-primary-container/40 hover:text-primary"
        >
          <span class="text-primary">#</span>{t(link.key)}
        </a>
      {/each}
    </nav>

    <div class="flex shrink-0 items-center gap-1 rounded-full border border-border bg-surface-container-highest p-1 elev-1">
      <LangToggle />
      <ThemeToggle />
    </div>
  </div>
</header>

<!-- Mobile drawer -->
<div class="md:hidden" aria-hidden={!open}>
  <button
    type="button"
    class="fixed inset-0 z-40 bg-black/45 backdrop-blur-[2px] transition-opacity duration-200 {open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'}"
    aria-label={t('close_menu')}
    tabindex={open ? 0 : -1}
    onclick={close}
  ></button>

  <aside
    id="mobile-drawer"
    class="fixed left-0 top-0 z-50 flex h-dvh w-[min(20rem,calc(100vw-3rem))] flex-col border-r border-border bg-surface-container-low/98 shadow-2xl backdrop-blur-xl transition-transform duration-200 ease-out {open ? 'translate-x-0' : '-translate-x-full'}"
    aria-label={t('sections')}
  >
    <div class="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-4">
      <div class="flex items-center gap-2 text-lg font-bold tracking-tight text-fg">
        <span class="h-2.5 w-2.5 rounded-full bg-primary shadow-[0_0_12px_var(--primary)]"></span>
        <span>FLAT447</span>
      </div>
      <button
        type="button"
        class="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface-container-highest text-fg transition hover:border-primary hover:text-primary"
        aria-label={t('close_menu')}
        onclick={close}
        tabindex={open ? 0 : -1}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </div>

    <nav class="flex flex-1 flex-col gap-2 overflow-y-auto p-4" aria-label={t('sections')}>
      <p class="px-2 pb-1 text-xs font-medium uppercase tracking-[0.18em] text-muted">{t('sections')}</p>
      {#each links as link}
        <a
          href={link.href}
          class="flex items-center gap-3 rounded-2xl border border-border bg-surface-container-high px-4 py-3 text-base font-medium text-fg transition hover:border-primary/60 hover:bg-primary-container/30 hover:text-primary"
          onclick={close}
          tabindex={open ? 0 : -1}
        >
          <span class="text-primary">#</span>
          <span>{t(link.key)}</span>
        </a>
      {/each}
    </nav>

    <div class="border-t border-border/70 px-4 py-4 text-sm text-muted">
      <a href="#top" class="transition hover:text-primary" onclick={close} tabindex={open ? 0 : -1}>flat447</a>
    </div>
  </aside>
</div>
