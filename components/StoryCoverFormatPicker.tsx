import Link from 'next/link';
import { storyCoverFormats, type StoryCoverOrientation } from '@/lib/stories/cover-orientation';

export default function StoryCoverFormatPicker({value,onChange,disabled}: {
  value:StoryCoverOrientation;
  onChange:(value:StoryCoverOrientation)=>void;
  disabled?:boolean;
}) {
  return <fieldset className="space-y-2" disabled={disabled}>
    <legend className="mb-2 text-sm font-bold">Formato da capa</legend>
    {(Object.keys(storyCoverFormats) as StoryCoverOrientation[]).map(key=>{
      const format=storyCoverFormats[key];
      return <label key={key} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-white/15 p-3 text-sm has-checked:border-ui-accent has-checked:bg-ui-accent/10">
        <input className="accent-ui-accent" type="radio" name="cover-format-picker" checked={value===key} onChange={()=>onChange(key)} />
        <span><strong>{format.label} · {format.pixels}</strong><small className="mt-1 block text-white/70">{format.note}</small></span>
      </label>;
    })}
    <Link href="/medidas-de-imagens" className="inline-flex min-h-11 items-center text-sm font-semibold text-ui-accent underline">Ver medidas de imagens</Link>
  </fieldset>;
}
