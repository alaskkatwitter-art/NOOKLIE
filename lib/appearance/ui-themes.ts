export const uiThemeStorageKey = 'nooklie:ui-theme';
export const uiThemeCookieKey = 'nooklie_ui_theme';

export const baseUiThemes = [
  { id: 'dark', name: 'Preto e rosa', scheme: 'dark' },
  { id: 'light', name: 'Branco e rosa', scheme: 'light' },
] as const;

export const decorativeUiThemes = [
  { id: 'casa-dos-dragoes', name: 'Casa dos Dragões', scheme: 'dark' },
  { id: 'escola-de-magia', name: 'Escola de Magia', scheme: 'dark' },
  { id: 'biblioteca-e-cha', name: 'Biblioteca e Chá', scheme: 'light' },
  { id: 'noite-sombria', name: 'Noite Sombria', scheme: 'dark' },
  { id: 'jardim-romantico', name: 'Jardim Romântico', scheme: 'light' },
  { id: 'noite-de-natal', name: 'Noite de Natal', scheme: 'dark' },
  { id: 'arena', name: 'Arena', scheme: 'dark' },
  { id: 'biblioteca-classica', name: 'Biblioteca Clássica', scheme: 'dark' },
  { id: 'quadrinhos', name: 'Quadrinhos', scheme: 'light' },
  { id: 'cosmos', name: 'Cosmos', scheme: 'dark' },
  { id: 'minha-lua', name: 'Minha Lua', scheme: 'dark', bannerExtension: 'jpg' },
  { id: 'crepusculo', name: 'Crepúsculo', scheme: 'dark', bannerExtension: 'jpg' },
  { id: 'tirinhas-de-domingo', name: 'Tirinhas de Domingo', scheme: 'light' },
  { id: 'rosa-boneca', name: 'Rosa Boneca', scheme: 'light' },
  { id: 'papel-amassado', name: 'Papel Amassado', scheme: 'light', bannerExtension: 'jpg' },
  { id: 'pagina-de-livro', name: 'Página de Livro', scheme: 'light', bannerExtension: 'jpg' },
  { id: 'lilas', name: 'Lilás', scheme: 'light', bannerExtension: 'jpg' },
  { id: 'pastel', name: 'Pastel', scheme: 'light', bannerExtension: 'jpg' },
  { id: 'orgulho', name: 'Orgulho (Arco-íris)', scheme: 'dark', bannerExtension: 'jpg' },
  { id: 'lesbica', name: 'Lésbica', scheme: 'dark', bannerExtension: 'jpg' },
  { id: 'gay', name: 'Gay', scheme: 'dark', bannerExtension: 'jpg' },
  { id: 'bissexual', name: 'Bissexual', scheme: 'dark', bannerExtension: 'jpg' },
  { id: 'trans', name: 'Trans', scheme: 'dark', bannerExtension: 'jpg' },
  { id: 'pansexual', name: 'Pansexual', scheme: 'dark', bannerExtension: 'jpg' },
  { id: 'assexual', name: 'Assexual', scheme: 'dark', bannerExtension: 'jpg' },
  { id: 'nao-binario', name: 'Não-binário', scheme: 'dark', bannerExtension: 'jpg' },
  { id: 'intersexo', name: 'Intersexo', scheme: 'dark', bannerExtension: 'jpg' },
] as const;

const uiThemes = [...baseUiThemes, ...decorativeUiThemes];

// This runs in both the client and the inline script before the page paints.
export function applyUiTheme(root: HTMLElement, themes: ReadonlyArray<{ id: string; scheme: string }>, value: string | null) {
  const theme = themes.find(option => option.id === value);
  root.dataset.uiTheme = theme?.scheme ?? 'dark';
  if (theme && theme.id !== theme.scheme) {
    root.dataset.uiPreset = theme.id;
  } else {
    delete root.dataset.uiPreset;
  }
}

export function getUiTheme(value: string | undefined) {
  return uiThemes.find(theme => theme.id === value) ?? baseUiThemes[0];
}

export function setDocumentUiTheme(value: string | null) {
  applyUiTheme(document.documentElement, uiThemes, value);
}

function readThemePreference(storageKey: string, cookieKey: string, themes: ReadonlyArray<{ id: string }>): string | null {
  try {
    const saved = localStorage.getItem(storageKey);
    if (themes.some(theme => theme.id === saved)) return saved;
  } catch {
    // A fresh WebView can temporarily deny DOM storage.
  }
  try {
    const prefix = cookieKey + '=';
    const entry = document.cookie.split(';').map(part => part.trim()).find(part => part.startsWith(prefix));
    const saved = entry?.slice(prefix.length);
    return themes.some(theme => theme.id === saved) ? saved ?? null : null;
  } catch {
    return null;
  }
}

export function restoreDocumentUiTheme() {
  const root = document.documentElement;
  const saved = readThemePreference(uiThemeStorageKey, uiThemeCookieKey, uiThemes);
  const theme = root.dataset.uiPreset || root.dataset.uiTheme;
  const next = getUiTheme(saved ?? theme);
  if (theme !== next.id || root.dataset.uiTheme !== next.scheme) setDocumentUiTheme(next.id);
}

export function rememberUiTheme(value: string) {
  const theme = getUiTheme(value).id;
  try { localStorage.setItem(uiThemeStorageKey, theme); } catch {}
  try {
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = uiThemeCookieKey + '=' + theme + '; Path=/; Max-Age=31536000; SameSite=Lax' + secure;
  } catch {}
  setDocumentUiTheme(theme);
  return readThemePreference(uiThemeStorageKey, uiThemeCookieKey, uiThemes) === theme;
}

export function getUiThemeBootScript() {
  const options = uiThemes.map(({ id, scheme }) => ({ id, scheme }));
  return `(function(){const themes=${JSON.stringify(options)};const value=(${readThemePreference.toString()})(${JSON.stringify(uiThemeStorageKey)},${JSON.stringify(uiThemeCookieKey)},themes);(${applyUiTheme.toString()})(document.documentElement,themes,value)})()`;
}
