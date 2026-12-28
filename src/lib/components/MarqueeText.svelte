<script>
  import { onMount } from 'svelte';

  let { text = '', class: className = '', tag = 'span' } = $props();

  const PAUSE_MS = 3000;
  const SPEED = 22; // px per second
  const GAP = 32; // px between the repeated copies

  /** @type {HTMLElement | null} */
  let el = $state(null);
  /** @type {HTMLSpanElement | null} */
  let track = $state(null);
  /** @type {HTMLSpanElement | null} */
  let first = $state(null);

  let overflow = $state(false);
  let distance = $state(0);
  let reducedMotion = $state(false);

  const animating = $derived(overflow && !reducedMotion);

  function measure() {
    if (!el || !first) return;
    const containerWidth = el.getBoundingClientRect().width;
    if (containerWidth <= 0) {
      overflow = false;
      return;
    }
    const textWidth = first.getBoundingClientRect().width;
    const nextOverflow = textWidth > containerWidth + 0.5;
    overflow = nextOverflow;
    distance = nextOverflow ? textWidth + GAP : 0;
  }

  $effect(() => {
    text;
    measure();
  });

  $effect(() => {
    if (!animating || !track || !distance) return;
    const scrollMs = Math.max(1200, (distance / SPEED) * 1000);
    const duration = PAUSE_MS + scrollMs;
    const animation = track.animate(
      [
        { transform: 'translateX(0)', offset: 0 },
        { transform: 'translateX(0)', offset: PAUSE_MS / duration },
        { transform: `translateX(-${distance}px)`, offset: 1 }
      ],
      { duration, iterations: Infinity, easing: 'linear' }
    );
    return () => animation.cancel();
  });

  onMount(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updateMotion = () => (reducedMotion = media.matches);
    updateMotion();
    media.addEventListener('change', updateMotion);

    const observer = new ResizeObserver(measure);
    if (el) observer.observe(el);
    if (first) observer.observe(first);
    measure();

    document.fonts?.ready.then(measure);

    return () => {
      media.removeEventListener('change', updateMotion);
      observer.disconnect();
    };
  });
</script>

<svelte:element
  this={tag}
  bind:this={el}
  class="marquee {className}"
  class:marquee--animating={animating}
>
  <span class="marquee-track" bind:this={track}>
    <span class="marquee-item" bind:this={first}>{text}</span>
    {#if animating}
      <span class="marquee-item marquee-clone" aria-hidden="true">{text}</span>
    {/if}
  </span>
</svelte:element>

<style>
  .marquee {
    display: block;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .marquee-track {
    display: inline;
    white-space: nowrap;
  }

  .marquee-item {
    white-space: nowrap;
  }

  .marquee--animating .marquee-track {
    display: inline-flex;
    align-items: baseline;
    gap: 32px;
    will-change: transform;
  }

  .marquee--animating .marquee-item {
    display: inline-block;
  }
</style>
