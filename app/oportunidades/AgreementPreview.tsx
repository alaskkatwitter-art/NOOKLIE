import type { AgreementDocument } from '@/lib/team/agreement';

export default function AgreementPreview({ document, example = false }: { document: AgreementDocument; example?: boolean }) {
  return <article className="mx-auto max-w-3xl border border-[var(--ui-border)] bg-[var(--ui-bg)] p-4 text-[var(--ui-text)] sm:p-8">
    <header className="border-b-2 border-ui-accent pb-4">
      <p className="text-xs font-semibold uppercase tracking-widest text-ui-accent">Nooklie · Equipe</p>
      <h3 className="mt-2 text-xl font-bold leading-snug sm:text-2xl">{document.title}</h3>
      <p className="mt-2 text-sm text-[var(--ui-muted)]">Versão {document.version}{example ? ' · Exemplo para revisão' : ''}</p>
    </header>
    <dl className="my-5 grid gap-3 border-b border-[var(--ui-border)] pb-4 sm:grid-cols-2">
      <div><dt className="text-sm text-[var(--ui-muted)]">Cargo</dt><dd className="font-semibold">{document.role}</dd></div>
      <div><dt className="text-sm text-[var(--ui-muted)]">Departamento</dt><dd className="font-semibold">{document.department}</dd></div>
    </dl>
    <section className="space-y-1">
      <h4 className="font-bold">Atribuições do cargo</h4>
      <p className="whitespace-pre-wrap break-words text-sm leading-6">{document.duties}</p>
    </section>
    {document.clauses.map(clause => <section key={clause.title} className="mt-5 border-t border-[var(--ui-border)] pt-4">
      <h4 className="mb-1 font-bold">{clause.title}</h4>
      <p className="text-sm leading-6">{clause.text}</p>
    </section>)}
    {example && <footer className="mt-6 space-y-2 border-t-2 border-ui-accent pt-4">
      <h4 className="font-bold">Aceite da pessoa nomeada</h4>
      <label className="flex gap-2 text-sm"><input type="checkbox" disabled /> Li o acordo e concordo em assiná-lo com a minha conta.</label>
      <label className="flex gap-2 text-sm"><input type="checkbox" disabled /> Autorizo o uso opcional do meu @ em uma matéria de boas-vindas.</label>
    </footer>}
  </article>;
}
