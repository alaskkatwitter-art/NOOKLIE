import type { Metadata } from 'next';
import { Camera, Frame, Image, Images } from 'lucide-react';
import { storyCoverFormats } from '@/lib/stories/cover-orientation';

export const metadata: Metadata = {
  title:'Medidas de imagens | Nooklie',
  description:'Dimensões em pixels para preparar fotos, capas e banners no Nooklie.',
};

const imageGroups = [
  {title:'Perfil e grupos', icon:Camera, rows:[
    ['Foto de perfil', '512 × 512', '1:1. O avatar é exibido em círculo.'],
    ['Foto de perfil em GIF', '320 × 320', '1:1. Centralize rosto, texto ou logo.'],
    ['Capa do perfil', '1500 × 500', '3:1. Mantenha o texto perto do centro para a versão móvel.'],
    ['Capa do perfil em GIF', '1200 × 400', '3:1. Use o centro para os elementos principais.'],
    ['Foto de grupo', '512 × 512', '1:1. A foto é exibida em círculo.'],
  ]},
  {title:'Histórias e capítulos', icon:Frame, rows:[
    ['Capa vertical de fanfic ou original', storyCoverFormats.portrait.pixels.replace(' px',''), '2:3. Capas de 400 × 600 px do Spirit também encaixam.'],
    ['Capa horizontal de fanfic ou original', storyCoverFormats.landscape.pixels.replace(' px',''), '3:2. Use esta opção para a capa horizontal do Spirit.'],
    ['Banner de capítulo', '1280 × 720', '16:9 como referência para imagens e vídeos. Fotos de outras proporções também são aceitas.'],
    ['Imagem dentro do capítulo', '1200 × 800 ou 800 × 1200', 'Paisagem ou retrato. A largura se adapta ao leitor.'],
    ['Capa de lista de leitura', '640 × 640', '1:1. Reserve o centro para os detalhes principais.'],
  ]},
  {title:'Comunidade', icon:Images, rows:[
    ['Imagem do feed, mural ou resposta', '1200 × 675, 1080 × 1080 ou 1080 × 1350', 'Paisagem, quadrada ou retrato. Escolha conforme a composição.'],
    ['Capa de evento literário', '1200 × 675', '16:9 recomendado para a primeira imagem do evento.'],
    ['Imagem do portfólio de serviços', '1200 × 900', '4:3 para encaixar no cartão de apresentação.'],
    ['Figurinha', '512 × 512', '1:1. Use fundo transparente se quiser recortar a silhueta.'],
    ['Foto em mensagem privada', '1600 px no lado maior', 'Use a proporção original da foto.'],
  ]},
] as const;

export default function ImageDimensionsPage() {
  return <main className="mx-auto max-w-5xl px-4 py-7 text-[var(--ui-text)] sm:px-7 sm:py-12">
    <header className="rounded-3xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-6 sm:p-10">
      <Image className="mb-4 text-ui-accent" size={32} aria-hidden="true" />
      <h1 className="text-4xl font-black tracking-tight sm:text-5xl">Medidas de imagens</h1>
      <p className="mt-4 max-w-2xl leading-7 text-[var(--ui-muted)]">Crie sua arte com as medidas abaixo, em <strong>largura × altura</strong>. Os valores são em pixels e servem como referência de proporção para o envio.</p>
    </header>
    {imageGroups.map(({title,icon:Icon,rows},index)=><section key={title} aria-labelledby={`image-group-${index}`} className="mt-7 overflow-hidden rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)]">
      <h2 id={`image-group-${index}`} className="flex items-center gap-3 px-4 py-5 text-xl font-bold sm:px-6"><Icon className="text-ui-accent" size={22} aria-hidden="true" />{title}</h2>
      <table className="w-full table-fixed border-collapse text-left text-sm">
        <thead><tr className="border-y border-[var(--ui-border)]">
          <th scope="col" className="w-[43%] px-4 py-3 sm:px-6">Onde aparece</th>
          <th scope="col" className="px-4 py-3 sm:px-6">Medidas em pixels</th>
        </tr></thead>
        <tbody>{rows.map(([label,size,note])=><tr key={label} className="border-b border-[var(--ui-border)] last:border-b-0">
          <th scope="row" className="px-4 py-4 align-top font-semibold sm:px-6">{label}</th>
          <td className="px-4 py-4 sm:px-6"><strong className="block text-ui-accent tabular-nums">{size.replace(' px no lado maior',' no lado maior')}</strong><span className="mt-1 block leading-5 text-[var(--ui-muted)]">{note}</span></td>
        </tr>)}</tbody>
      </table>
    </section>)}
  </main>;
}
