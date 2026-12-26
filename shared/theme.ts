import { site } from "../site/config";

export const SITE_THEME_KEY = `${site.id}-theme`;
export const EDITOR_THEME_KEY = `${site.id}-editor-theme`;

/** Inline script: applies a saved theme before first paint, so the wrong one never flashes. */
export const themeScript = (storageKey: string) =>
  `try{var t=localStorage.getItem(${JSON.stringify(storageKey)});if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;
