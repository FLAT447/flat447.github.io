<script>
  import { onMount } from 'svelte';
  import { fastfetch } from '$lib/data.js';
  import MarqueeText from '$lib/components/MarqueeText.svelte';

  const command = './show_profile.sh';
  let typed = $state('');
  let showOutput = $state(false);

  onMount(() => {
    let i = 0;
    const timer = setInterval(() => {
      typed = command.slice(0, ++i);
      if (i >= command.length) {
        clearInterval(timer);
        setTimeout(() => {
          showOutput = true;
        }, 350);
      }
    }, 90);
    return () => clearInterval(timer);
  });
</script>

<div class="terminal rounded-2xl border border-border bg-term-bg elev-2 sm:rounded-3xl">
  <div class="flex items-center gap-1.5 border-b border-border px-3 py-2 sm:gap-2 sm:px-4 sm:py-2.5">
    <span class="h-2.5 w-2.5 rounded-full bg-red sm:h-3 sm:w-3"></span>
    <span class="h-2.5 w-2.5 rounded-full bg-yellow sm:h-3 sm:w-3"></span>
    <span class="h-2.5 w-2.5 rounded-full bg-green sm:h-3 sm:w-3"></span>
    <MarqueeText class="ml-1.5 text-[11px] text-muted sm:ml-2 sm:text-xs" text="bash — ./show_profile.sh" />
  </div>

  <div class="overflow-x-auto p-3 text-[11px] leading-relaxed font-mono sm:p-5 sm:text-sm">
    <div class="whitespace-pre">
      <span class="text-green">root@flat</span><span class="text-fg">:</span><span class="text-blue">~</span><span class="text-fg">#</span>
      <span class="text-fg">{typed}</span>{#if !showOutput}<span class="ml-0.5 inline-block w-2 animate-pulse bg-fg align-middle" style="height:1em"></span>{/if}
    </div>

    {#if showOutput}
      <div class="mt-2 flex flex-col gap-2 sm:mt-1 sm:flex-row sm:items-center sm:gap-5">
        <pre class="select-none overflow-x-auto text-aqua text-[9px] leading-tight min-[380px]:text-[10px] min-[440px]:text-[11px] sm:text-sm">{fastfetch.logoArt}</pre>
        <div class="min-w-0 text-xs leading-snug sm:text-base sm:leading-normal">
          {#each fastfetch.info as row}
            <div>
              <span class="text-blue">{row.key}</span><span class="text-muted">:</span>
              <span class="text-fg">{row.value}</span>
            </div>
          {/each}
        </div>
      </div>
      <div class="whitespace-pre mt-2 sm:mt-2">
        <span class="text-green">root@flat</span><span class="text-fg">:</span><span class="text-blue">~</span><span class="text-fg">#</span>
        <span class="ml-0.5 inline-block w-2 animate-pulse bg-fg align-middle" style="height:1em"></span>
      </div>
    {/if}
  </div>
</div>
