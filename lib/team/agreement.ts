export const agreementTitle = 'Acordo de participação e confidencialidade da equipe Nooklie';
export const agreementVersion = '1.0';

export const agreementClauses = [
  {
    title: '1. Participação e responsabilidades',
    text: 'A pessoa nomeada aceita colaborar no cargo e no departamento identificados neste acordo, executar as atividades descritas e comunicar à coordenação indisponibilidades, atrasos e dúvidas. A coordenação deve apresentar a rotina, combinar prazos e disponibilizar apenas os acessos necessários. Mudanças relevantes de atribuições, disponibilidade, remuneração ou reembolso devem ser combinadas por escrito antes de produzir efeito.',
  },
  {
    title: '2. Limites de atuação e conduta',
    text: 'Use as ferramentas da equipe dentro das permissões concedidas e siga as regras do Nooklie. Trate a comunidade e a equipe com respeito. Informe conflitos de interesse e encaminhe a decisão a outra pessoa quando houver vínculo pessoal com o caso. Publicações oficiais, sanções, alterações de regras e compromissos em nome do Nooklie dependem da aprovação e das permissões previstas para a tarefa. Encaminhe pedidos de orientação jurídica à administração para avaliação profissional.',
  },
  {
    title: '3. Informações confidenciais',
    text: 'Mantenha em sigilo denúncias, evidências, mensagens privadas, dados de usuários e candidatos, avaliações internas, credenciais, vulnerabilidades, decisões em discussão e materiais ainda não publicados. Use essas informações exclusivamente nas atividades autorizadas e compartilhe somente com pessoas da equipe que precisem delas. Preserve o sigilo durante e depois da participação enquanto as informações permanecerem protegidas. Isso preserva o direito de buscar orientação profissional sob sigilo, denunciar irregularidades e cumprir solicitações legítimas de autoridades, com divulgação limitada ao necessário.',
  },
  {
    title: '4. Dados pessoais e incidentes',
    text: 'Acesse somente o mínimo necessário, pelos canais autorizados. Preserve suas credenciais. Evite copiar dados para contas pessoais, enviar capturas por canais externos ou inserir material interno em ferramentas de IA. Se houver perda, exposição, acesso indevido ou erro de envio, avise imediatamente a administração pelo canal interno, descreva o ocorrido e siga as orientações de contenção e preservação de evidências. Encaminhe pedidos de titulares à administração.',
  },
  {
    title: '5. Textos, imagens e créditos',
    text: 'Use materiais próprios ou autorizados, respeite autoria, licenças e créditos e peça aprovação antes de reutilizar trabalho de terceiros. Peças, textos e regras preparados pela equipe seguem a finalidade e o fluxo de aprovação combinados. Qualquer licença ampla ou cessão de direitos autorais deve ser tratada por escrito em instrumento próprio.',
  },
  {
    title: '6. Encerramento e responsabilidade',
    text: 'A pessoa pode solicitar desligamento à administração e combinar a entrega das pendências. O Nooklie pode suspender acessos para proteger a comunidade ou apurar descumprimentos, ouvir a pessoa envolvida e registrar a decisão. No encerramento, devolva materiais de trabalho, encerre acessos e elimine cópias locais conforme orientação, preservando documentos cuja guarda seja exigida por lei ou necessária ao exercício de direitos.',
  },
  {
    title: '7. Aceite e anúncio público',
    text: 'O Nooklie guarda a versão exibida, a conta que assinou e a data do aceite para registrar a nomeação e disponibilizar uma cópia. A autorização para usar seu @ em matéria de boas-vindas é opcional e separada do aceite. Você pode retirar a autorização em Minhas candidaturas para impedir novos anúncios. Para solicitar ajustes em uma matéria já publicada, fale com a administração. O acordo, as respostas da seleção e as observações internas ficam restritos às pessoas autorizadas.',
  },
] as const;

export type AgreementDocument = {
  title: string;
  version: string;
  role: string;
  department: string;
  duties: string;
  clauses: ReadonlyArray<{ title: string; text: string }>;
};

export type CandidateAgreement = {
  document: AgreementDocument;
  accepted_at: string | null;
  declined_at: string | null;
  allow_announcement: number;
};

export function agreementText(document: AgreementDocument, signature?: { user: string; date: string }) {
  return [
    document.title, `Versão ${document.version}`,
    `Cargo — ${document.role}`, `Departamento — ${document.department}`,
    'Atribuições do cargo', document.duties,
    ...document.clauses.flatMap(({ title, text }) => [title, text]),
    ...(signature ? [`Aceite registrado em ${signature.date} pela conta @${signature.user}.`] : []),
  ].join('\n\n');
}
