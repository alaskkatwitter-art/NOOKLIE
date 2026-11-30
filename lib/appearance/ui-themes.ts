export const uiThemeStorageKey = 'nooklie:ui-theme';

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
  { id: 'minha-lua', name: 'Minha Lua', scheme: 'dark' },
  { id: 'crepusculo', name: 'Crepúsculo', scheme: 'dark' },
  { id: 'tirinhas-de-domingo', name: 'Tirinhas de Domingo', scheme: 'light' },
  { id: 'rosa-boneca', name: 'Rosa Boneca', scheme: 'light' },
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

export function getUiThemeBootScript() {
  const options = uiThemes.map(({ id, scheme }) => ({ id, scheme }));
  return `(function(){let value=null;try{value=localStorage.getItem(${JSON.stringify(uiThemeStorageKey)})}catch{};(${applyUiTheme.toString()})(document.documentElement,${JSON.stringify(options)},value)})()`;
}
