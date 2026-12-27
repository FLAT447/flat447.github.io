<script>
  import { t } from '$lib/i18n.svelte.js';
  import { showToast } from '$lib/toast.svelte.js';
  let { item } = $props();
  let copied = $state(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(item.address);
      copied = true;
      showToast(t('copied_toast'));
      setTimeout(() => (copied = false), 1500);
    } catch (e) {}
  }
</script>

<div class="rounded-2xl border border-border bg-surface-container-high p-2.5 sm:p-4">
  <div class="flex items-center justify-between gap-2 sm:gap-3">
    <span class="min-w-0 text-sm font-bold text-tertiary sm:text-base">{item.label}</span>
    <button
      onclick={copy}
      class="shrink-0 rounded-full bg-primary-container px-3 py-1.5 text-xs font-medium text-on-primary-container transition hover:bg-primary hover:text-on-primary sm:px-5 sm:py-2 sm:text-sm"
      aria-label="Копировать {item.label} адрес"
    >
      {copied ? t('copied') : t('copy')}
    </button>
  </div>
  <code class="mt-1.5 block break-all text-xs text-muted sm:mt-2 sm:text-base" title={item.address}>{item.address}</code>
</div>
