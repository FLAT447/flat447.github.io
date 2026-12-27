<script>
  let { project } = $props();
  import { t } from '$lib/i18n.svelte.js';
</script>

<div class="flex h-full flex-col rounded-2xl border border-border bg-surface-container-high p-3.5 elev-1 transition hover:border-primary hover:bg-primary-container/30 sm:rounded-3xl sm:p-6">
  <div class="flex items-start justify-between gap-2 sm:gap-3">
    <h3 class="text-lg font-bold text-tertiary sm:text-2xl">{project.name}</h3>
    {#if project.archived}
      <span class="badge-archived shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide sm:px-3 sm:py-1 sm:text-xs">
        {t('archived')}
      </span>
    {/if}
  </div>
  <p class="mt-1.5 flex-1 text-xs text-muted sm:mt-2 sm:text-base">{t(project.descKey)}</p>
  <div class="mt-3 flex flex-wrap gap-1.5 sm:mt-4 sm:gap-2">
    {#each project.links as link}
      <a
        href={link.href}
        target="_blank"
        rel="noopener noreferrer"
        class="rounded-full border border-border px-2.5 py-1 text-xs text-fg transition hover:border-primary hover:bg-primary-container hover:text-on-primary-container sm:px-4 sm:py-2 sm:text-sm"
      >
        {t(link.labelKey)} ↗
      </a>
    {/each}
  </div>
</div>
