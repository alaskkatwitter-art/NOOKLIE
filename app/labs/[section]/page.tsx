import { notFound } from 'next/navigation';
import { experiments, labPaths, type Experiment } from '@/lib/community/nooklie-labs';
import Labs from '../Labs';
import '../labs.css';

type Props = { params: Promise<{ section:string }>; searchParams: Promise<{ documento?:string }> };
const sections = Object.fromEntries(Object.entries(labPaths).map(([key,path]) => [path,key])) as Record<string,Experiment>;

export async function generateMetadata({params}: Props) {
  const { section } = await params;
  return { title: section === 'sugestoes' ? 'Central de Sugestões' : (Object.hasOwn(sections,section) ? experiments[sections[section]].title : undefined) ?? 'Nooklie Labs',
    robots: { index: false, follow: false } };
}

export default async function LabSection({params,searchParams}: Props) {
  const [{ section }, { documento }] = await Promise.all([params,searchParams]);
  if (section !== 'sugestoes' && !Object.hasOwn(sections,section)) notFound();
  return <Labs section={section === 'sugestoes' ? 'suggestions' : sections[section]} document={documento} />;
}
