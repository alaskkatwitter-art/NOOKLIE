import type { Colors } from './NativeUI';
import type { ProfileTheme } from '../lib/profile/themes';

export const profileFontFamily: Record<ProfileTheme['font'],string> = {
  dm:'nkdmsans', outfit:'nkoutfit', georgia:'nkgelasio',
};

// Colors shared with the Nooklie appearance presets.
const presets = [
  ['dark', 'Preto e rosa', true, '#000000', '#100b0f', '#f7f2f5', '#ff82c3', '#210c17'],
  ['light', 'Branco e rosa', false, '#ffffff', '#fff9fc', '#281820', '#b91e68', '#ffffff'],
  ['nooklie-exe', 'Nooklie.exe', false, '#dedee6', '#c4c4c4', '#17172c', '#161960', '#ffffff'],
  ['casa-dos-dragoes', 'Casa dos Dragões', true, '#140a0c', '#231316', '#f5e9e4', '#c8102e', '#000000'],
  ['escola-de-magia', 'Escola de Magia', true, '#0e1226', '#1a2040', '#eef0fa', '#e0b84c', '#000000'],
  ['biblioteca-e-cha', 'Biblioteca e Chá', false, '#f6ecdc', '#fffaf0', '#3b2a20', '#a0522d', '#ffffff'],
  ['noite-sombria', 'Noite Sombria', true, '#0b0b0d', '#17171b', '#e6e6e8', '#8b1a1a', '#000000'],
  ['jardim-romantico', 'Jardim Romântico', false, '#fff0f3', '#ffffff', '#4a2030', '#e0587a', '#ffffff'],
  ['noite-de-natal', 'Noite de Natal', true, '#0f2a1f', '#173a2b', '#fdf3e7', '#d62839', '#000000'],
  ['arena', 'Arena', true, '#120d0a', '#221813', '#efe6dc', '#e8641b', '#000000'],
  ['biblioteca-classica', 'Biblioteca Clássica', true, '#1e1712', '#2c2118', '#f0e4d0', '#b8863b', '#000000'],
  ['quadrinhos', 'Quadrinhos', false, '#fff6d6', '#ffffff', '#1a1a2e', '#e23636', '#ffffff'],
  ['cosmos', 'Cosmos', true, '#070b1f', '#121a3a', '#e9edff', '#8f7bff', '#000000'],
  ['minha-lua', 'Minha Lua', true, '#0d1236', '#171e52', '#f3ecdc', '#f2dca0', '#000000'],
  ['crepusculo', 'Crepúsculo', true, '#151c19', '#202a26', '#e6eae4', '#b23a43', '#000000'],
  ['tirinhas-de-domingo', 'Tirinhas de Domingo', false, '#fff8e1', '#ffffff', '#2a2a2a', '#d93a2b', '#ffffff'],
  ['rosa-boneca', 'Rosa Boneca', false, '#ffe3f1', '#ffffff', '#4a1230', '#e0218a', '#ffffff'],
  ['papel-amassado', 'Papel Amassado', false, '#f1ece1', '#fbf8f1', '#3a3329', '#b9ad98', '#ffffff'],
  ['pagina-de-livro', 'Página de Livro', false, '#f2e3bf', '#fbf3dc', '#3b2c1a', '#c9b184', '#ffffff'],
  ['lilas', 'Lilás', false, '#f2eafc', '#ffffff', '#2f2145', '#a884e0', '#ffffff'],
  ['pastel', 'Pastel', false, '#fff9f3', '#ffffff', '#4b4458', '#f7b6c8', '#ffffff'],
  ['orgulho', 'Orgulho (Arco-íris)', true, '#171011', '#272122', '#f4eff6', '#ff8c00', '#000000'],
  ['lesbica', 'Lésbica', true, '#261a1d', '#352a2d', '#f4eff6', '#ff9a56', '#000000'],
  ['gay', 'Gay', true, '#192024', '#293033', '#f4eff6', '#26ceaa', '#000000'],
  ['bissexual', 'Bissexual', true, '#200d1e', '#301e2e', '#f4eff6', '#d60270', '#000000'],
  ['trans', 'Trans', true, '#1e242c', '#2e333b', '#f4eff6', '#f5a9b8', '#000000'],
  ['pansexual', 'Pansexual', true, '#281716', '#372726', '#f4eff6', '#ff218c', '#000000'],
  ['assexual', 'Assexual', true, '#1b191f', '#2b292f', '#f4eff6', '#b05cb0', '#000000'],
  ['nao-binario', 'Não-binário', true, '#221c1e', '#312c2e', '#f4eff6', '#fcf434', '#000000'],
  ['intersexo', 'Intersexo', true, '#201518', '#302528', '#f4eff6', '#ffd800', '#000000'],
] as const;

export const themes = presets.map(([id,label])=>({id,label}));

function channels(color: string) {
  return [1,3,5].map(index=>parseInt(color.slice(index,index+2),16));
}

function luminance(color: string) {
  const [r,g,b] = channels(color).map(value=>{
    const channel = value/255;
    return channel<=.04045 ? channel/12.92 : ((channel+.055)/1.055)**2.4;
  });
  return .2126*r+.7152*g+.0722*b;
}

function contrast(first: string, second: string) {
  const a=luminance(first), b=luminance(second);
  return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
}

function mix(first: string, second: string, weight: number) {
  const additional=channels(second);
  return '#'+channels(first).map((value,index)=>Math.round(value*(1-weight)+additional[index]*weight).toString(16).padStart(2,'0')).join('');
}

export function nativePalette(theme: string): Colors {
  const [id, , dark, bg, surface, fg, brand, ink] = presets.find(([option])=>option===theme) ?? presets[0];
  if(id==='nooklie-exe') return {retro:true,dark,bg,surface,fg,accent:brand,onAccent:ink,muted:'#444456',border:'#81818d',error:'#8b1438'};
  const accent = [0,.15,.3,.45,.6,.75,1].map(weight=>mix(brand,fg,weight))
    .find(color=>contrast(color,surface)>=4.5) ?? fg;
  const onAccent = contrast(ink,accent)>=4.5 ? ink : contrast('#000000',accent)>contrast('#ffffff',accent) ? '#000000' : '#ffffff';
  const muted = id==='dark' ? '#bcaab5' : id==='light' ? '#66525f' : mix(fg,surface,.25);
  return { dark,bg,surface,fg,accent,onAccent,muted,border:brand+'42',error:dark ? '#ffb5c4' : '#a32d48' };
}

export function bevel(inset=false) {
  const start=inset?'#444456':'#ffffff',end=inset?'#ffffff':'#262635';
  return {borderRadius:0,borderWidth:2,borderLeftColor:start,borderTopColor:start,borderBottomColor:end,borderRightColor:end};
}
export const paper={...bevel(true),backgroundColor:'#fafafa'};
