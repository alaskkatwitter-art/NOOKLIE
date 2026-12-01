export const supportDepartments = ['moderacao', 'suporte', 'equipe-editorial', 'design', 'politicas-e-regras'];

export const roleGroups = {
  support: { label: 'Suporte', color: 'text-sky-400' },
  social: { label: 'Social', color: 'text-fuchsia-400' },
} as const;
export type RoleGroup = keyof typeof roleGroups;

export const departmentGuides: Record<string, string> = {
  moderacao: 'Analisa denúncias, orienta a comunidade e encaminha ocorrências conforme as regras e as permissões do cargo.',
  suporte: 'Orienta pessoas com dúvidas, registra problemas e acompanha seu encaminhamento à equipe responsável.',
  'equipe-editorial': 'Apoia autores com leitura crítica, revisão e orientações de escrita, respeitando as decisões de cada autor.',
  design: 'Cria e revisa materiais visuais, organiza briefings e cuida dos créditos e das autorizações de uso.',
  'politicas-e-regras': 'Redige e revisa as regras internas da plataforma e prepara explicações claras para a comunidade.',
  'jornal-nooklie': 'Apura pautas, escreve, revisa e publica notícias do Nooklie conforme a função de cada integrante.',
  eventos: 'Planeja atividades literárias, prepara regras e cronogramas e orienta quem participa.',
  comunidade: 'Acolhe quem chega, estimula a participação e encaminha dúvidas aos departamentos responsáveis.',
  'clube-de-leitura': 'Organiza leituras coletivas, rodas de conversa e atividades sobre as obras escolhidas.',
  'coordenador-de-redes-sociais': 'Planeja pautas e prepara publicações para os canais oficiais do Nooklie.',
};

const socialRoleNames = ['coordenador de redes sociais', 'coordenador de mídias sociais'];

export function roleGroup(departmentSlug: string, name: string): RoleGroup {
  if (socialRoleNames.includes(name.trim().toLocaleLowerCase('pt-BR'))) return 'social';
  return supportDepartments.includes(departmentSlug) ? 'support' : 'social';
}

// Used only with aliases chosen by the server.
export function staffGroupSql(profile: string) {
  const support = supportDepartments.map(slug => "'" + slug + "'").join(',');
  const social = socialRoleNames.map(name => "'" + name + "'").join(',');
  return `(SELECT CASE WHEN min(CASE WHEN d.slug IN (${support}) AND lower(trim(r.name)) NOT IN (${social}) THEN 0 ELSE 1 END)=0 THEN 'support'
      WHEN count(*)>0 THEN 'social' END
    FROM team_memberships m
    JOIN team_roles r ON r.id=m.role_id AND r.department_id=m.department_id AND r.status='active'
    JOIN departments d ON d.id=m.department_id AND d.status='active'
    WHERE m.user_id=${profile}.user_id AND m.status='active')`;
}
