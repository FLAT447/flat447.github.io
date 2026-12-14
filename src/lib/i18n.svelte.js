/** @type {Record<string, Record<string, string>>} */
const translations = {
  ru: {
    projects: 'Проекты',
    github_profile: 'Мой GitHub',
    music: 'Музыка',
    archived: 'Архивирован',
    sections: 'Разделы',
    socials: 'Соц. сети',
    support: 'Поддержать',
    open_menu: 'Открыть меню',
    close_menu: 'Закрыть меню',
    copy: 'Копировать',
    copied: '✓',
    copied_toast: 'Скопировано!',
    themeDark: 'Тёмная',
    themeLight: 'Светлая',
    footer: 'собрано на SvelteKit',
    proj_v2ray_desc: 'Бесплатные VPN конфигурации и MTProxy.',
    proj_dns_desc: 'Android приложение для теста DNS резолверов.',
    proj_openflux_desc: 'Десктопный клиент для OpenFlux, написанный на Rust.',
    link_github: 'GitHub',
    link_site: 'Сайт',
    soc_tg_channel: 'Telegram канал',
    soc_tiktok: 'TikTok',
    soc_tg_pm: 'Telegram ЛС',
    soc_vk: 'VK',
    soc_openvk: 'OpenVK',
    now_playing: 'Сейчас слушаю',
    last_played: 'Последний трек',
    not_playing: 'Сейчас не играет',
    now_playing_loading: 'Загружаю...',
    now_playing_error: 'Не удалось загрузить статус',
    nothing_playing: 'Пока ничего не слушал',
  },
  en: {
    projects: 'Projects',
    github_profile: 'My GitHub',
    music: 'Music',
    archived: 'Archived',
    sections: 'Sections',
    socials: 'Socials',
    support: 'Support',
    open_menu: 'Open menu',
    close_menu: 'Close menu',
    copy: 'Copy',
    copied: '✓',
    copied_toast: 'Copied!',
    themeDark: 'Dark',
    themeLight: 'Light',
    footer: 'built with SvelteKit',
    proj_v2ray_desc: 'Free VPN configs and MTProxy.',
    proj_dns_desc: 'Android app for testing DNS resolvers.',
    proj_openflux_desc: 'Desktop client for OpenFlux, written in Rust.',
    link_github: 'GitHub',
    link_site: 'Website',
    soc_tg_channel: 'Telegram channel',
    soc_tiktok: 'TikTok',
    soc_tg_pm: 'Telegram DM',
    soc_vk: 'VK',
    soc_openvk: 'OpenVK',
    now_playing: 'Now playing',
    last_played: 'Last played',
    not_playing: 'Not playing now',
    now_playing_loading: 'Loading...',
    now_playing_error: 'Could not load status',
    nothing_playing: 'Nothing played yet',
  }
};

export const locales = ['ru', 'en'];

let locale = $state('ru');

if (typeof localStorage !== 'undefined') {
  const saved = localStorage.getItem('lang');
  if (saved === 'ru' || saved === 'en') locale = saved;
}

export function getLocale() {
  return locale;
}

/** @param {string} l */
export function setLocale(l) {
  if (l !== 'ru' && l !== 'en') return;
  locale = l;
  try {
    localStorage.setItem('lang', l);
  } catch (e) {}
}

/** @param {string} key */
export function t(key) {
  return translations[locale]?.[key] ?? translations.ru[key] ?? key;
}
