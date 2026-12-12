import { redirect } from '@sveltejs/kit';

export const prerender = true;
export const trailingSlash = 'always';

export function load() {
  redirect(307, 'https://navidrome-flat.tail3d2e88.ts.net/bot/');
}
