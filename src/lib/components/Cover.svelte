<script>
  import Md3LoadingIndicator from '$lib/components/Md3LoadingIndicator.svelte';

  let { src, alt, class: className = '', onerror, ...rest } = $props();

  let loadedSrc = $state(null);
  const loaded = $derived(loadedSrc === src);
</script>

<div class="relative overflow-hidden {className}">
  {#if !loaded}
    <span class="shimmer absolute inset-0 bg-surface-container-highest" aria-hidden="true"></span>
    <span class="absolute inset-0 flex items-center justify-center text-primary/80" aria-hidden="true">
      <Md3LoadingIndicator size={18} />
    </span>
  {/if}

  <img
    {src}
    {alt}
    {...rest}
    decoding="async"
    class="h-full w-full object-cover transition-opacity duration-500 {loaded
      ? 'opacity-100'
      : 'opacity-0'}"
    onload={() => (loadedSrc = src)}
    onerror={(e) => onerror?.(e)}
  />
</div>
