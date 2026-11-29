export const tr = (zh: string, en: string) =>
  document.documentElement.lang.startsWith("zh") ? zh : en;
