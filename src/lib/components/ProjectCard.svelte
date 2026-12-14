<script>
  let { project } = $props();
  import { t } from '$lib/i18n.svelte.js';
</script>

<div class="flex h-full flex-col rounded-3xl border border-border bg-surface-container-high p-5 elev-1 transition hover:border-primary hover:bg-primary-container/30 sm:p-6">
  <div class="flex items-start justify-between gap-3">
    <h3 class="text-xl font-bold text-tertiary sm:text-2xl">{project.name}</h3>
    {#if project.archived}
      <span class="badge-archived shrink-0 rounded-full border px-3 py-1 text-xs font-medium uppercase tracking-wide">
        {t('archived')}
      </span>
    {/if}
  </div>
  <p class="mt-2 flex-1 text-sm text-muted sm:text-base">{t(project.descKey)}</p>
  <div class="mt-4 flex flex-wrap gap-2">
    {#each project.links as link}
      <a
        href={link.href}
        target="_blank"
        rel="noopener noreferrer"
        class="rounded-full border border-border px-4 py-2 text-sm text-fg transition hover:border-primary hover:bg-primary-container hover:text-on-primary-container"
      >
        {t(link.labelKey)} ↗
      </a>
    {/each}
  </div>
</div>
