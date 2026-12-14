<script>
  let { id = undefined, title, action = undefined, children } = $props();
</script>

<section {id} class="mb-10 scroll-mt-28 sm:mb-12 sm:scroll-mt-24">
  <h2 class="mb-5 flex flex-wrap items-center gap-2.5 text-2xl font-bold tracking-tight text-fg sm:mb-6 sm:gap-3 sm:text-4xl">
    <span class="text-primary">#</span>
    <span class="min-w-0">{title}</span>
    <span class="hidden h-1 min-w-8 flex-1 rounded-full bg-surface-container-high sm:block"></span>
    {#if action}
      <span class="ml-auto shrink-0">{@render action()}</span>
    {/if}
  </h2>
  {@render children()}
</section>
