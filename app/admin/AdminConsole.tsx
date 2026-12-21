'use client';

import { ArrowUpRight, Briefcase, Building2, ChevronDown, ClipboardList, HeartHandshake, History, LayoutDashboard, Plus, Search, Shield, UserRound, Users, type LucideIcon } from 'lucide-react';
import { StaffHeader, StaffMetric } from '@/components/StaffDashboard';
import OpportunityQuestions, { type OpportunityQuestion } from './OpportunityQuestions';
import DonationSupporters from './DonationSupporters';
import DonationMonth from './DonationMonth';
import {contentMediaUrl} from '@/lib/security/content-media';
import Link from 'next/link';
import InterviewReview from './InterviewReview';
import type { ApplicationInterview } from '@/lib/admin/interview';
import ModerationPanel from './ModerationPanel';
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';

type Department = {
  id: string; name: string; slug: string; description: string;
  sort_order: number; status: 'active' | 'archived';
};
type Permission = { code: string; name: string; description: string };
type Role = {
  id: string; department_id: string; name: string; description: string;
  badge_title: string | null; badge_description: string | null;
  status: 'active' | 'archived'; permission_codes: string[];
};
type Member = {
  id: string; user_id: string; department_id: string; role_id: string;
  status: 'active' | 'removed'; assigned_at: string; removed_at: string | null;
  removal_reason: string | null;
  profile: { username: string; display_name: string | null; avatar_url: string | null } | null;
  role: { name: string; badge_title: string | null } | null;
  department: { name: string } | null;
};
type Candidate = { user_id: string; username: string; display_name: string | null; avatar_url: string | null };
type AdminUser = { user_id: string; username: string; display_name: string | null; avatar_url: string | null; created_at: string; account_status: 'active' | 'suspended'; verified?: number };
type Opportunity = {
  id: string; department_id: string; title: string; description: string; requirements: string;
  openings: number; questions: OpportunityQuestion[]; opens_at: string; closes_at: string;
  status: 'draft' | 'open' | 'closed' | 'archived'; department: { name: string } | null;
};
type AdminApplication = {
  id: string; opportunity_id: string; user_id: string; answers: Record<string, string>;
  status: 'submitted' | 'in_review' | 'approved' | 'rejected' | 'cancelled';
  has_agreement?: number; agreement_role?: string | null; agreement_accepted_at?: string | null;
  agreement_declined_at?: string | null; can_announce?: number;
  internal_notes: string; created_at: string; interview?: ApplicationInterview | null;
  applicant: { username: string; display_name: string | null; avatar_url: string | null } | null;
  opportunity: { id: string; department_id: string; title: string; questions: OpportunityQuestion[]; department_slug?: string } | null;
};
type AuditEntry = {
  id: string; action: string; subject_type: string; subject_id: string | null;
  details: Record<string, unknown>; created_at: string;
  actor: { username: string; display_name: string | null } | null;
};

const tabs = [
  ['overview', 'Visão geral'],
  ['users', 'Usuários'],
  ['moderation', 'Moderação'],
  ['departments', 'Departamentos'],
  ['roles', 'Cargos e permissões'],
  ['members', 'Integrantes'],
  ['opportunities', 'Vagas'],
  ['applications', 'Candidaturas'],
  ['audit', 'Histórico'],
  ['donations', 'Doações'],
] as const;
type Tab = (typeof tabs)[number][0];
const tabIcons: Record<Tab, LucideIcon> = {
  overview: LayoutDashboard, users: UserRound, moderation: Shield, departments: Building2,
  roles: Shield, members: Users, opportunities: Briefcase, applications: ClipboardList,
  audit: History, donations: HeartHandshake,
};
const tabGroups: { label: string; keys: Tab[] }[] = [
  { label: 'Equipe', keys: ['overview', 'members', 'departments', 'roles'] },
  { label: 'Recrutamento', keys: ['opportunities', 'applications'] },
  { label: 'Plataforma', keys: ['users', 'moderation', 'audit', 'donations'] },
];

const applicationStates = {
  submitted: 'Novas',
  in_review: 'Em análise',
  awaiting: 'Aguardando resposta',
  answered: 'Resposta recebida',
  expired: 'Prazo encerrado',
  pending_agreement: 'Aguardando assinatura',
  appointed: 'Cargo confirmado',
  declined_agreement: 'Nomeação recusada',
  approved: 'Aprovadas',
  rejected: 'Recusadas',
  cancelled: 'Canceladas',
} as const;
type ApplicationStage = keyof typeof applicationStates;

function applicationStage(item: AdminApplication): ApplicationStage {
  if (item.agreement_declined_at) return 'declined_agreement';
  if (item.agreement_accepted_at) return 'appointed';
  if (item.has_agreement) return 'pending_agreement';
  if (item.status !== 'in_review' || !item.interview) return item.status;
  if (item.interview.submitted_at) return 'answered';
  return Date.parse(item.interview.due_at) <= Date.now() ? 'expired' : 'awaiting';
}

const inputClass = 'w-full rounded-xl border border-[var(--ui-border)] bg-[var(--ui-bg)] px-3 py-3 text-sm text-[var(--ui-text)] outline-none focus:border-ui-accent/60';
const primaryButton = 'rounded-xl bg-ui-action px-4 py-3 text-sm font-bold text-ui-on-action transition hover:brightness-110 disabled:opacity-50';
const secondaryButton = 'rounded-xl border border-[var(--ui-border)] bg-white/[0.03] px-4 py-3 text-sm font-semibold text-[var(--ui-text)] transition hover:border-ui-accent/40 disabled:opacity-50';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...options, cache: 'no-store', headers: { 'Content-Type': 'application/json' } });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Não foi possível concluir a ação.');
  return data as T;
}

function dateLabel(value: string | null) {
  if (!value) return '—';
  return new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

export default function AdminConsole({
  canPreviewAgreement, isPlatformAdmin, canManageMembers, manageableDepartmentIds,
  canManageOpportunities, manageableOpportunityDepartmentIds,
  canViewUsers, canManageUsers, canManageVerification, canViewModeration, canManageModeration, canViewOpportunities, canViewApplications, canReviewApplications,
  reviewableDepartmentIds, recruitmentScoped, recruitmentOnly,
}: {
  canPreviewAgreement: boolean; isPlatformAdmin: boolean; canManageMembers: boolean; manageableDepartmentIds: string[];
  canManageOpportunities: boolean; manageableOpportunityDepartmentIds: string[];
  canViewUsers: boolean; canManageUsers: boolean; canManageVerification: boolean; canViewModeration: boolean; canManageModeration: boolean; canViewOpportunities: boolean; canViewApplications: boolean; canReviewApplications: boolean;
  reviewableDepartmentIds: string[]; recruitmentScoped: boolean; recruitmentOnly: boolean;
}) {
  const firstRecruitmentTab = canViewOpportunities || canManageOpportunities ? 'opportunities' : 'applications';
  const [tab, setTab] = useState<Tab>(recruitmentOnly ? firstRecruitmentTab : 'overview');
  const [stats, setStats] = useState<{ users: number | null; departments: number; roles: number; members: number } | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [auditQuery, setAuditQuery] = useState('');
  const [memberQuery, setMemberQuery] = useState('');
  const [memberDepartment, setMemberDepartment] = useState('');
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [applications, setApplications] = useState<AdminApplication[]>([]);
  const [editingOpportunity, setEditingOpportunity] = useState<Opportunity | null>(null);
  const [opportunityDepartment, setOpportunityDepartment] = useState('');
  const [opportunityTitle, setOpportunityTitle] = useState('');
  const [opportunityDescription, setOpportunityDescription] = useState('');
  const [opportunityRequirements, setOpportunityRequirements] = useState('');
  const [opportunityOpenings, setOpportunityOpenings] = useState('1');
  const [opportunityOpensAt, setOpportunityOpensAt] = useState('');
  const [opportunityClosesAt, setOpportunityClosesAt] = useState('');
  const [opportunityStatus, setOpportunityStatus] = useState<'draft' | 'open' | 'closed' | 'archived'>('draft');
  const [opportunityQuestions, setOpportunityQuestions] = useState<OpportunityQuestion[]>([]);
  const [vacancyEditor, setVacancyEditor] = useState(false);
  const vacancyForm = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (vacancyEditor && tab === 'opportunities') vacancyForm.current?.focus();
  }, [vacancyEditor,tab]);
  const [vacancyStatus, setVacancyStatus] = useState<Opportunity['status'] | ''>('');
  const [applicationQuery, setApplicationQuery] = useState('');
  const [applicationStageFilter, setApplicationStageFilter] = useState<ApplicationStage | ''>('');
  const [applicationVacancy, setApplicationVacancy] = useState('');
  const [selectedApplication, setSelectedApplication] = useState<AdminApplication | null>(null);
  const [internalNotes, setInternalNotes] = useState('');
  const [applicationRoleId, setApplicationRoleId] = useState('');
  const [memberStatus, setMemberStatus] = useState<'active' | 'removed'>('active');
  const [search, setSearch] = useState('');
  const [selectedCandidate, setSelectedCandidate] = useState<Candidate | null>(null);
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [editingDepartment, setEditingDepartment] = useState<Department | null>(null);
  const [departmentName, setDepartmentName] = useState('');
  const [departmentSlug, setDepartmentSlug] = useState('');
  const [departmentDescription, setDepartmentDescription] = useState('');
  const [departmentOrder, setDepartmentOrder] = useState('0');
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [roleDepartment, setRoleDepartment] = useState('');
  const [roleName, setRoleName] = useState('');
  const [roleDescription, setRoleDescription] = useState('');
  const [badgeTitle, setBadgeTitle] = useState('');
  const [badgeDescription, setBadgeDescription] = useState('');
  const [permissionCodes, setPermissionCodes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadDepartments = useCallback(async () => {
    const data = await request<{ departments: Department[] }>('/api/admin/manage?resource=departments');
    setDepartments(data.departments);
  }, []);
  const loadRoles = useCallback(async () => {
    const data = await request<{ roles: Role[]; permissions: Permission[] }>('/api/admin/manage?resource=roles');
    setRoles(data.roles);
    setPermissions(data.permissions);
    if (!roleDepartment && data.roles[0]) setRoleDepartment(data.roles[0].department_id);
  }, [roleDepartment]);
  const loadMembers = useCallback(async () => {
    const data = await request<{ members: Member[] }>('/api/admin/manage?resource=members&status=' + memberStatus);
    setMembers(data.members);
  }, [memberStatus]);
  const loadOpportunities = useCallback(async () => {
    const data = await request<{ opportunities: Opportunity[] }>('/api/admin/manage?resource=opportunities');
    setOpportunities(data.opportunities);
  }, []);
  const loadApplications = useCallback(async (opportunityId?: string) => {
    const data = await request<{ applications: AdminApplication[] }>('/api/admin/applications' + (opportunityId ? '?opportunity_id=' + encodeURIComponent(opportunityId) : ''));
    setApplications(data.applications);
  }, []);
  async function changeUserVerification(user: AdminUser) {
    const verified = !user.verified;
    setBusy(true); setError(''); setMessage('');
    try {
      await request('/api/admin/manage', { method: 'POST', body: JSON.stringify({
        resource: 'user_verification', user_id: user.user_id, verified,
      }) });
      setAdminUsers((users) => users.map((item) =>
        item.user_id === user.user_id ? { ...item, verified: Number(verified) } : item));
      setMessage(verified ? `Selo concedido a @${user.username}.` : `Selo removido de @${user.username}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível atualizar o selo.');
    } finally {
      setBusy(false);
    }
  }

  async function changeUserStatus(user: AdminUser) {
    const status = user.account_status === 'active' ? 'suspended' : 'active';
    const label = user.display_name || user.username;
    if (!window.confirm(status === 'suspended'
      ? 'Suspender ' + label + '? As sessões atuais serão encerradas.'
      : 'Reativar ' + label + '? A pessoa poderá entrar novamente.')) return;
    const reason = status === 'suspended' ? (window.prompt('Motivo da suspensão:') || '') : '';
    setBusy(true); setError(''); setMessage('');
    try {
      await request('/api/admin/manage', { method: 'POST', body: JSON.stringify({
        resource: 'user_status', user_id: user.user_id, status, reason, confirm: true,
      }) });
      setMessage(status === 'suspended' ? 'Conta suspensa e sessões revogadas.' : 'Conta reativada.');
      await loadUsers(userSearch);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Não foi possível atualizar a conta.'); }
    finally { setBusy(false); }
  }

  const loadUsers = useCallback(async (search: string) => {
    if (search.trim().length < 2) { setAdminUsers([]); return; }
    const data = await request<{ users: AdminUser[] }>('/api/admin/manage?resource=users&q=' + encodeURIComponent(search));
    setAdminUsers(data.users);
  }, []);

  const loadAudit = useCallback(async () => {
    const data = await request<{ entries: AuditEntry[] }>('/api/admin/manage?resource=audit');
    setAudit(data.entries);
  }, []);
  const loadOverview = useCallback(async () => {
    const data = await request<{ stats: { users: number | null; departments: number; roles: number; members: number } }>('/api/admin/overview');
    setStats(data.stats);
  }, []);

  useEffect(() => {
    let active = true;
    setError('');
    const work = tab === 'overview' ? loadOverview()
      : tab === 'departments' ? loadDepartments()
      : tab === 'roles' ? Promise.all([loadDepartments(), loadRoles()]).then(() => undefined)
      : tab === 'members' ? Promise.all([loadDepartments(), loadRoles(), loadMembers()]).then(() => undefined)
      : tab === 'opportunities' ? Promise.all([loadDepartments(), loadOpportunities()]).then(() => undefined)
      : tab === 'applications' ? Promise.all([loadDepartments(), loadRoles(), loadApplications()]).then(() => undefined)
      : tab === 'users' ? loadUsers(userSearch)
      : tab === 'moderation' || tab === 'donations' ? Promise.resolve()
      : loadAudit();
    work.catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Falha ao carregar o painel.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [tab, memberStatus, loadOverview, loadDepartments, loadRoles, loadMembers, loadOpportunities, loadApplications, loadUsers, loadAudit, userSearch]);


  function resetDepartmentForm() {
    setEditingDepartment(null);
    setDepartmentName('');
    setDepartmentSlug('');
    setDepartmentDescription('');
    setDepartmentOrder('0');
  }

  function editDepartment(department: Department) {
    setEditingDepartment(department);
    setDepartmentName(department.name);
    setDepartmentSlug(department.slug);
    setDepartmentDescription(department.description);
    setDepartmentOrder(String(department.sort_order));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function saveDepartment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(''); setMessage('');
    try {
      const body = {
        resource: 'department',
        id: editingDepartment?.id,
        name: departmentName,
        slug: departmentSlug,
        description: departmentDescription,
        sort_order: Number(departmentOrder) || 0,
        status: editingDepartment?.status || 'active',
      };
      await request('/api/admin/manage', { method: editingDepartment ? 'PATCH' : 'POST', body: JSON.stringify(body) });
      setMessage(editingDepartment ? 'Departamento atualizado.' : 'Departamento criado.');
      resetDepartmentForm();
      await loadDepartments();
      await loadOverview();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Falha ao salvar departamento.'); }
    finally { setBusy(false); }
  }

  async function toggleDepartment(department: Department) {
    if (!window.confirm((department.status === 'active' ? 'Arquivar' : 'Reativar') + ' o departamento ' + department.name + '?')) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await request('/api/admin/manage', { method: 'PATCH', body: JSON.stringify({
        resource: 'department', id: department.id, name: department.name, slug: department.slug,
        description: department.description, sort_order: department.sort_order,
        status: department.status === 'active' ? 'archived' : 'active',
      }) });
      setMessage('Status do departamento atualizado.');
      await loadDepartments(); await loadOverview();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Falha ao atualizar.'); }
    finally { setBusy(false); }
  }

  function editRole(role: Role) {
    setEditingRole(role);
    setRoleDepartment(role.department_id);
    setRoleName(role.name);
    setRoleDescription(role.description);
    setBadgeTitle(role.badge_title || '');
    setBadgeDescription(role.badge_description || '');
    setPermissionCodes(role.permission_codes);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function resetRoleForm() {
    setEditingRole(null); setRoleName(''); setRoleDescription('');
    setBadgeTitle(''); setBadgeDescription(''); setPermissionCodes([]);
  }

  async function saveRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(''); setMessage('');
    try {
      const body = {
        resource: 'role', id: editingRole?.id, department_id: roleDepartment, name: roleName,
        description: roleDescription, badge_title: badgeTitle, badge_description: badgeDescription,
        status: editingRole?.status || 'active', permission_codes: permissionCodes,
      };
      await request('/api/admin/manage', { method: editingRole ? 'PATCH' : 'POST', body: JSON.stringify(body) });
      setMessage(editingRole ? 'Cargo atualizado.' : 'Cargo criado.');
      resetRoleForm(); await loadRoles(); await loadOverview();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Falha ao salvar cargo.'); }
    finally { setBusy(false); }
  }

  async function toggleRole(role: Role) {
    if (!window.confirm((role.status === 'active' ? 'Arquivar' : 'Reativar') + ' o cargo ' + role.name + '?')) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await request('/api/admin/manage', { method: 'PATCH', body: JSON.stringify({
        resource: 'role', id: role.id, name: role.name, description: role.description,
        badge_title: role.badge_title || '', badge_description: role.badge_description || '',
        status: role.status === 'active' ? 'archived' : 'active', permission_codes: role.permission_codes,
      }) });
      setMessage('Status do cargo atualizado.'); await loadRoles(); await loadOverview();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Falha ao atualizar cargo.'); }
    finally { setBusy(false); }
  }

  function canManageInDepartment(departmentId: string) {
    return isPlatformAdmin || manageableDepartmentIds.includes(departmentId);
  }

  function canManageOpportunitiesInDepartment(departmentId: string) {
    return (!recruitmentScoped && isPlatformAdmin) || manageableOpportunityDepartmentIds.includes(departmentId);
  }

  function canReviewInDepartment(departmentId: string) {
    return (!recruitmentScoped && isPlatformAdmin) || reviewableDepartmentIds.includes(departmentId);
  }

  function localDateValue(daysFromNow: number) {
    const value = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
    value.setMinutes(value.getMinutes() - value.getTimezoneOffset());
    return value.toISOString().slice(0, 16);
  }

  function resetOpportunityForm() {
    setEditingOpportunity(null); setOpportunityDepartment('');
    setOpportunityTitle(''); setOpportunityDescription(''); setOpportunityRequirements('');
    setOpportunityOpenings('1'); setOpportunityStatus('draft'); setOpportunityQuestions([]);
    setOpportunityOpensAt(localDateValue(0)); setOpportunityClosesAt(localDateValue(7));
  }

  function editOpportunity(item: Opportunity) {
    setVacancyEditor(true);
    setEditingOpportunity(item); setOpportunityDepartment(item.department_id);
    setOpportunityTitle(item.title); setOpportunityDescription(item.description);
    setOpportunityRequirements(item.requirements); setOpportunityOpenings(String(item.openings));
    setOpportunityStatus(item.status); setOpportunityQuestions(item.questions || []);
    const toLocal = (value: string) => {
      const date = new Date(value); date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
      return date.toISOString().slice(0, 16);
    };
    setOpportunityOpensAt(toLocal(item.opens_at)); setOpportunityClosesAt(toLocal(item.closes_at));
  }

  async function saveOpportunity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try {
      const body = {
        resource: 'opportunity', id: editingOpportunity?.id, department_id: opportunityDepartment,
        title: opportunityTitle, description: opportunityDescription, requirements: opportunityRequirements,
        openings: Number(opportunityOpenings), questions: opportunityQuestions.map(question => ({ ...question, prompt: question.prompt.trim() })),
        opens_at: new Date(opportunityOpensAt).toISOString(),
        closes_at: new Date(opportunityClosesAt).toISOString(), status: opportunityStatus,
      };
      await request('/api/admin/manage', { method: editingOpportunity ? 'PATCH' : 'POST', body: JSON.stringify(body) });
      setMessage(editingOpportunity ? 'Vaga atualizada.' : 'Vaga criada.');
      resetOpportunityForm(); setVacancyEditor(false); await loadOpportunities();
      if (!recruitmentOnly) await loadOverview();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Falha ao salvar vaga.'); }
    finally { setBusy(false); }
  }

  async function changeOpportunityStatus(item: Opportunity, status: Opportunity['status']) {
    const action = status === 'open' ? 'publicar' : status === 'closed' ? 'encerrar' : status === 'archived' ? 'arquivar' : 'reativar';
    if (!window.confirm('Deseja ' + action + ' a vaga “' + item.title + '”?')) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await request('/api/admin/manage', { method: 'PATCH', body: JSON.stringify({
        resource: 'opportunity', id: item.id, department_id: item.department_id,
        title: item.title, description: item.description, requirements: item.requirements,
        openings: item.openings, questions: item.questions,
        opens_at: item.opens_at, closes_at: item.closes_at, status,
      }) });
      setMessage('Status da vaga atualizado.'); await loadOpportunities();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Falha ao atualizar vaga.'); }
    finally { setBusy(false); }
  }

  const [expandedVacancy,setExpandedVacancy]=useState('');
  async function toggleVacancyApplications(id: string) {
    setSelectedApplication(null);
    if (expandedVacancy === id) { setExpandedVacancy(''); return; }
    setBusy(true); setError('');
    try {
      await Promise.all([loadApplications(id), loadRoles()]);
      setExpandedVacancy(id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Falha ao carregar candidaturas.');
    } finally { setBusy(false); }
  }

  function openApplication(item: AdminApplication) {
    setSelectedApplication(selectedApplication?.id === item.id ? null : item);
    setInternalNotes(item.internal_notes || '');
    const matches = roles.filter(role => role.status === 'active' && role.department_id === item.opportunity?.department_id);
    const matchingTitle = matches.find(role => role.name.toLocaleLowerCase('pt-BR') === item.opportunity?.title.toLocaleLowerCase('pt-BR'));
    setApplicationRoleId(matchingTitle?.id ?? (matches.length === 1 ? matches[0].id : ''));
  }

  async function reviewApplication(status: 'in_review' | 'approved' | 'rejected' | 'interview', prompt?: string, dueAt?: string, title?: string, phase?: number) {
    if (!selectedApplication) return;
    if ((status === 'approved' || status === 'rejected') &&
        !window.confirm(status === 'approved' ? 'Aprovar e enviar o acordo do cargo selecionado?' : 'Recusar esta candidatura?')) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await request('/api/admin/applications', { method: 'PATCH', body: JSON.stringify({
        id: selectedApplication.id, status, internal_notes: internalNotes, prompt, due_at: dueAt, title, phase,
        role_id: status === 'approved' ? applicationRoleId : null,
        confirm: status === 'approved' || status === 'rejected',
      }) });
      setMessage(status === 'approved' ? 'Candidatura aprovada. O acordo foi enviado para assinatura.' : status === 'rejected' ? 'Candidatura recusada.' : status === 'interview' ? `Convite para a fase ${phase} enviado.` : 'Candidatura movida para análise.');
      setSelectedApplication(null); await loadApplications(tab === 'opportunities' ? expandedVacancy : undefined);
      if (!recruitmentOnly) await loadOverview();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Falha ao analisar candidatura.'); }
    finally { setBusy(false); }
  }

  function renderApplication(item: AdminApplication) {
              const departmentId = item.opportunity?.department_id || '';
              const canReview = canReviewInDepartment(departmentId);
              const canAppoint = recruitmentScoped ? canReview : canManageInDepartment(departmentId);
              const totalPhases = recruitmentScoped && item.opportunity?.department_slug === 'moderacao' ? 5 : undefined;
              const canDecide = canReview && ['submitted', 'in_review'].includes(item.status);
              const opened = selectedApplication?.id === item.id;
              const stage = applicationStage(item);
              const questions = new Map(item.opportunity?.questions?.map(question => [question.id,question.prompt]));
              const answers = Object.entries(item.answers || {});
              const order = [...questions.keys(), ...answers.map(([id]) => id).filter(id => !questions.has(id))];
              return <article key={item.id} className="rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4 sm:p-5">
                <button type="button" aria-expanded={opened} onClick={() => openApplication(item)} className="flex w-full flex-wrap items-center justify-between gap-3 text-left">
                  <span className="flex min-w-0 flex-1 items-center gap-3">
                    {item.applicant?.avatar_url ? <img src={contentMediaUrl(item.applicant.avatar_url)} alt="" className="size-10 shrink-0 rounded-full object-cover" /> :
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-ui-accent/10 text-ui-accent"><Users size={17} aria-hidden /></span>}
                    <span className="min-w-0"><span className="block break-words font-bold">{item.applicant?.display_name || item.applicant?.username || 'Candidata/o'}</span>
                      <span className="mt-1 block text-xs text-[var(--ui-muted)]">@{item.applicant?.username || 'usuário'} · {item.opportunity?.title || 'Oportunidade'} · {dateLabel(item.created_at)}</span></span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="rounded-full bg-ui-accent/10 px-3 py-2 text-xs font-semibold text-ui-accent">
                      {item.status === 'in_review' && item.interview && `Fase ${item.interview.phase} · `}{applicationStates[stage]}
                    </span>
                    <ChevronDown size={17} className={opened ? 'rotate-180' : ''} aria-hidden />
                  </span>
                </button>
                {opened && <div className="mt-5 space-y-4 border-t border-[var(--ui-border)] pt-4">
                  <details className="space-y-3 rounded-xl border border-[var(--ui-border)] p-4" open><summary className="cursor-pointer font-semibold">Respostas da inscrição</summary><div className="space-y-3">{order.filter(id => Object.hasOwn(item.answers || {},id)).map(id => <div key={id} className="rounded-xl bg-[var(--ui-bg)] p-4">
                    <p className="text-xs font-bold text-ui-accent">{questions.get(id) || 'Resposta de uma pergunta anterior'}</p>
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-[var(--ui-text)]">{item.answers[id]}</p>
                  </div>)}{!answers.length && <p className="mt-3 text-sm text-[var(--ui-muted)]">Nenhuma resposta registrada.</p>}</div></details>
                  <InterviewReview interview={item.interview} department={item.opportunity?.department_slug || ''}
                    canInvite={canDecide && Boolean(item.opportunity?.department_slug)} totalPhases={totalPhases} busy={busy}
                    onInvite={(prompt,due,title,phase) => void reviewApplication('interview',prompt,due,title,phase)} />
                  <label className="block text-xs font-semibold text-[var(--ui-muted)]">Observações internas<textarea maxLength={8000} rows={4} className={inputClass + ' mt-2'} value={internalNotes} onChange={(event) => setInternalNotes(event.target.value)} /></label>
                  {canDecide && <div className="space-y-3 border-t border-[var(--ui-border)] pt-4">
                    {canAppoint && <label className="block text-sm text-[var(--ui-muted)]">Cargo para nomeação
                      <select className={inputClass + ' mt-1'} value={applicationRoleId} onChange={event => setApplicationRoleId(event.target.value)}>
                        <option value="">Escolha um cargo no departamento</option>
                        {roles.filter(role => role.status === 'active' && role.department_id === departmentId).map(role => <option key={role.id} value={role.id}>{role.name}</option>)}
                      </select>
                    </label>}
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={busy} className={secondaryButton} onClick={() => void reviewApplication('in_review')}>Salvar análise</button>
                      {canAppoint && <button type="button" disabled={busy || !applicationRoleId || Boolean(item.interview && !item.interview.submitted_at)} className={primaryButton} onClick={() => void reviewApplication('approved')}>Aprovar e enviar acordo</button>}
                      <button type="button" disabled={busy} className={secondaryButton} onClick={() => void reviewApplication('rejected')}>Recusar</button>
                    </div>
                  </div>}
                  {!!item.has_agreement && <div className="rounded-xl border border-[var(--ui-border)] p-4 text-sm">
                    <p className="font-bold">{item.agreement_role} · {applicationStates[stage]}</p>
                    {item.agreement_accepted_at && <p className="mt-1 text-[var(--ui-muted)]">Acordo assinado em {dateLabel(item.agreement_accepted_at)}.</p>}
                    {!!item.can_announce && isPlatformAdmin && <Link prefetch={false}
                      href={`/equipe/central?area=jornal-nooklie&nomeacao=${item.id}#editor-de-trabalho`}
                      className="mt-2 inline-block font-semibold text-ui-accent hover:underline">Preparar anúncio no Jornal</Link>}
                  </div>}
                  {!canDecide && !item.has_agreement && <p className="text-xs text-[var(--ui-muted)]">Esta candidatura já recebeu uma decisão final ou foi cancelada.</p>}
                </div>}
              </article>;
            }

  const applicationVacancies = new Map(applications.map(item => [item.opportunity_id,item.opportunity?.title ?? 'Oportunidade']));
  const normalizedQuery = applicationQuery.trim().toLocaleLowerCase('pt-BR').replace(/^@/,'');
  const filteredApplications = applications.filter(item =>
    (!applicationStageFilter || applicationStage(item) === applicationStageFilter)
    && (!applicationVacancy || item.opportunity_id === applicationVacancy)
    && (!normalizedQuery || [item.applicant?.username,item.applicant?.display_name,item.opportunity?.title]
      .some(field => field?.toLocaleLowerCase('pt-BR').includes(normalizedQuery))));

  const visibleTabs = tabs.filter(([key]) =>
    (!recruitmentOnly || key === 'opportunities' || key === 'applications') &&
    (key !== 'users' || canViewUsers) &&
    (key !== 'moderation' || canViewModeration) &&
    ((key !== 'audit' && key !== 'donations') || isPlatformAdmin) &&
    (key !== 'opportunities' || canViewOpportunities || canManageOpportunities) &&
    (key !== 'applications' || canViewApplications || canReviewApplications)
  );

  const memberNeedle = memberQuery.trim().toLocaleLowerCase('pt-BR').replace(/^@/, '');
  const visibleMembers = members.filter(member =>
    (!memberDepartment || member.department_id === memberDepartment) &&
    [member.profile?.username, member.profile?.display_name, member.role?.name, member.role?.badge_title]
      .some(value => !memberNeedle || value?.toLocaleLowerCase('pt-BR').includes(memberNeedle)));
  const auditNeedle = auditQuery.trim().toLocaleLowerCase('pt-BR').replace(/^@/, '');
  const visibleAudit = audit.filter(entry => [entry.action, entry.subject_type, entry.subject_id, entry.actor?.username, entry.actor?.display_name]
    .some(value => !auditNeedle || value?.toLocaleLowerCase('pt-BR').includes(auditNeedle)));

  function openTab(key: Tab) {
    if (tab === key) return;
    setSelectedApplication(null);
    setExpandedVacancy('');
    setError('');
    setMessage('');
    setLoading(true);
    setTab(key);
  }

  async function searchCandidates(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const data = await request<{ candidates: Candidate[] }>('/api/admin/manage?resource=candidates&q=' + encodeURIComponent(search));
      setCandidates(data.candidates);
      setSelectedCandidate(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Falha na busca.'); }
    finally { setBusy(false); }
  }

  async function appointMember() {
    if (!selectedCandidate || !selectedRoleId) return;
    if (!window.confirm('Nomear ' + (selectedCandidate.display_name || selectedCandidate.username) + ' para este cargo e enviar a notificação?')) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await request('/api/admin/manage', { method: 'POST', body: JSON.stringify({
        resource: 'member', user_id: selectedCandidate.user_id, role_id: selectedRoleId,
      }) });
      setMessage('Nomeação realizada e notificação enviada.');
      setSelectedCandidate(null); setCandidates([]); setSearch('');
      await loadMembers(); await loadOverview();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Falha ao nomear integrante.'); }
    finally { setBusy(false); }
  }

  async function removeMember(member: Member) {
    const label = member.profile?.display_name || member.profile?.username || 'este integrante';
    if (!window.confirm('Remover ' + label + ' do cargo ' + (member.role?.name || '') + '? O histórico será mantido.')) return;
    const reason = window.prompt('Motivo da remoção (opcional):') || '';
    setBusy(true); setError(''); setMessage('');
    try {
      await request('/api/admin/manage', { method: 'DELETE', body: JSON.stringify({
        resource: 'member', id: member.id, reason, confirm: true,
      }) });
      setMessage('Integrante removido. O histórico foi preservado.');
      await loadMembers(); await loadOverview();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Falha ao remover integrante.'); }
    finally { setBusy(false); }
  }

  return (
    <main className="staff-dashboard">
      <StaffHeader title="Administração da equipe" description={recruitmentOnly ? 'Vagas e candidaturas dos seus departamentos.' : 'Integrantes, recrutamento e gestão do Nooklie.'} icon={Building2}>
        {isPlatformAdmin && <Link className="staff-link" href="/equipe/central?area=acessos">Acessos à Central <ArrowUpRight size={16} aria-hidden="true" /></Link>}
      </StaffHeader>
      <div className="staff-layout">
        <nav aria-label="Seções administrativas" className="staff-nav">
          {tabGroups.map(group => {
            const links = visibleTabs.filter(([key]) => group.keys.includes(key));
            if (!links.length) return null;
            return <div className="staff-nav-group" key={group.label}>
              <p className="staff-nav-label">{group.label}</p>
              {links.map(([key, label]) => {
                const Icon = tabIcons[key];
                return <button key={key} type="button" aria-pressed={tab === key} onClick={() => openTab(key)}>
                  <Icon size={17} aria-hidden="true" />{label}
                </button>;
              })}
            </div>;
          })}
        </nav>
        <div className="min-w-0">
        {tab === 'donations' && isPlatformAdmin && <div className="space-y-4"><DonationMonth /><DonationSupporters /></div>}
        {error && <div role="alert" className="mb-4 rounded-2xl border border-red-400/20 bg-red-400/5 p-4 text-sm text-red-200">{error}</div>}
        {message && <div role="status" className="mb-4 rounded-2xl border border-green-400/20 bg-green-400/5 p-4 text-sm text-green-200">{message}</div>}
        {loading && <p className="mb-4 text-sm text-[var(--ui-muted)]">Carregando…</p>}

        {tab === 'moderation' && canViewModeration && <ModerationPanel canManage={canManageModeration} />}

        {tab === 'users' && canViewUsers && (
          <section className="space-y-4">
            <div className="rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4 sm:p-6">
              <h2 className="text-xl font-bold">Gerenciar usuários</h2>
              <p className="mb-4 mt-1 text-sm text-[var(--ui-muted)]">Consulte contas pelo nome de usuário ou nome de exibição. Dados de autenticação permanecem privados.</p>
              <form onSubmit={(event) => { event.preventDefault(); setLoading(true); void loadUsers(userSearch).finally(() => setLoading(false)); }} className="flex flex-col gap-2 sm:flex-row">
                <input className={inputClass} minLength={2} maxLength={40} value={userSearch} onChange={(event) => setUserSearch(event.target.value)} placeholder="Buscar usuário" />
                <button className={secondaryButton} disabled={busy || userSearch.trim().length < 2}>Buscar</button>
              </form>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {adminUsers.map((item) => (
                <article key={item.user_id} className="flex items-center gap-3 rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4">
                  {item.avatar_url ? <img src={contentMediaUrl(item.avatar_url)} alt="" className="h-11 w-11 rounded-full object-cover" /> : <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10">✦</span>}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{item.display_name || item.username}</p>
                    <p className="truncate text-xs text-[var(--ui-muted)]">@{item.username}</p>
                    <p className="mt-1 text-[10px] text-[var(--ui-muted)]">Criada em {dateLabel(item.created_at)} · {item.account_status === 'active' ? 'Ativa' : 'Suspensa'}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-stretch gap-2">
                    {canManageVerification && (
                      <button type="button" disabled={busy} onClick={() => void changeUserVerification(item)}
                        className="rounded-lg border border-ui-accent/30 px-3 py-2 text-xs font-semibold text-ui-accent disabled:opacity-50"
                        aria-label={item.verified ? `Remover selo de @${item.username}` : `Verificar @${item.username}`}>
                        {item.verified ? 'Remover selo' : 'Verificar conta'}
                      </button>
                    )}
                    {canManageUsers && <button type="button" disabled={busy} onClick={() => void changeUserStatus(item)} className={item.account_status === 'active' ? 'rounded-lg border border-red-400/20 px-3 py-2 text-xs font-semibold text-red-200 disabled:opacity-50' : 'rounded-lg border border-green-400/20 px-3 py-2 text-xs font-semibold text-green-200 disabled:opacity-50'}>{item.account_status === 'active' ? 'Suspender' : 'Reativar'}</button>}
                  </div>
                </article>
              ))}
              {!loading && userSearch.trim().length >= 2 && adminUsers.length === 0 && <p className="text-sm text-[var(--ui-muted)]">Nenhum usuário encontrado.</p>}
            </div>
          </section>
        )}

        {tab === 'overview' && (
          <section>
            <h2 className="mb-4 text-xl font-bold">Visão geral</h2>
            <div className="staff-metrics">
              {canViewUsers && <button type="button" onClick={() => openTab('users')}><StaffMetric label="Usuários" value={stats?.users ?? '—'} icon={UserRound} /></button>}
              <button type="button" onClick={() => openTab('departments')}><StaffMetric label="Departamentos ativos" value={stats?.departments ?? '—'} icon={Building2} /></button>
              <button type="button" onClick={() => openTab('roles')}><StaffMetric label="Cargos ativos" value={stats?.roles ?? '—'} icon={Shield} /></button>
              <button type="button" onClick={() => openTab('members')}><StaffMetric label="Integrantes ativos" value={stats?.members ?? '—'} icon={Users} /></button>
            </div>
            <h2 className="mb-3 mt-6 text-lg font-bold">Ações rápidas</h2>
            <div className="flex flex-wrap gap-2">
              {canManageMembers && <button className="staff-link" type="button" onClick={() => openTab('members')}><Plus size={17} aria-hidden="true" /> Nomear integrante</button>}
              {(canViewOpportunities || canManageOpportunities) && <button className="staff-link" type="button" onClick={() => openTab('opportunities')}><Briefcase size={17} aria-hidden="true" /> Acompanhar vagas</button>}
              {(canViewApplications || canReviewApplications) && <button className="staff-link" type="button" onClick={() => openTab('applications')}><ClipboardList size={17} aria-hidden="true" /> Consultar candidaturas</button>}
              {canViewModeration && <button className="staff-link" type="button" onClick={() => openTab('moderation')}><Shield size={17} aria-hidden="true" /> Ver denúncias</button>}
            </div>
          </section>
        )}

        {tab === 'departments' && (
          <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(280px,0.8fr)]">
            <div className="rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4 sm:p-6">
              <h2 className="text-xl font-bold">Departamentos</h2>
              <p className="mb-4 mt-1 text-sm text-[var(--ui-muted)]">Crie novos grupos ou reative departamentos arquivados.</p>
              <div className="space-y-3">
                {departments.map((department) => (
                  <article key={department.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-bg)] p-4">
                    <div className="min-w-0">
                      <p className="font-bold">{department.name} <span className="ml-1 text-[10px] uppercase text-[var(--ui-muted)]">{department.status === 'active' ? 'Ativo' : 'Arquivado'}</span></p>
                      <p className="mt-1 break-all text-xs text-[var(--ui-muted)]">/{department.slug} · {department.description || 'Sem descrição'}</p>
                    </div>
                    {isPlatformAdmin && <div className="flex gap-2">
                      <button type="button" className={secondaryButton} onClick={() => editDepartment(department)}>Editar</button>
                      <button type="button" disabled={busy} className={secondaryButton} onClick={() => toggleDepartment(department)}>{department.status === 'active' ? 'Arquivar' : 'Reativar'}</button>
                    </div>}
                  </article>
                ))}
                {!departments.length && <p className="rounded-xl border border-dashed border-[var(--ui-border)] p-5 text-sm text-[var(--ui-muted)]">Nenhum departamento disponível para seu acesso.</p>}
              </div>
            </div>
            {isPlatformAdmin && <form onSubmit={saveDepartment} className="h-fit space-y-3 rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4 sm:p-6">
              <h2 className="text-xl font-bold">{editingDepartment ? 'Editar departamento' : 'Novo departamento'}</h2>
              <label className="block text-xs text-[var(--ui-muted)]">Nome<input className={inputClass + ' mt-1'} required maxLength={80} value={departmentName} onChange={(event) => setDepartmentName(event.target.value)} /></label>
              <label className="block text-xs text-[var(--ui-muted)]">Identificador da URL<input className={inputClass + ' mt-1'} required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={80} value={departmentSlug} onChange={(event) => setDepartmentSlug(event.target.value)} placeholder="equipe-editorial" /></label>
              <label className="block text-xs text-[var(--ui-muted)]">Descrição<textarea className={inputClass + ' mt-1'} rows={3} maxLength={1000} value={departmentDescription} onChange={(event) => setDepartmentDescription(event.target.value)} /></label>
              <label className="block text-xs text-[var(--ui-muted)]">Ordem de exibição<input className={inputClass + ' mt-1'} type="number" value={departmentOrder} onChange={(event) => setDepartmentOrder(event.target.value)} /></label>
              <div className="flex gap-2"><button disabled={busy} className={primaryButton}>{busy ? 'Salvando…' : editingDepartment ? 'Salvar mudanças' : 'Criar departamento'}</button>{editingDepartment && <button type="button" onClick={resetDepartmentForm} className={secondaryButton}>Cancelar</button>}</div>
            </form>}
          </section>
        )}

        {tab === 'roles' && (
          <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(300px,0.9fr)]">
            <div className="rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4 sm:p-6">
              <h2 className="text-xl font-bold">Cargos</h2><p className="mb-4 mt-1 text-sm text-[var(--ui-muted)]">Os selos e permissões acompanham o cargo cadastrado.</p>
              <div className="space-y-3">
                {roles.map((role) => <article key={role.id} className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-bg)] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div><p className="font-bold">{role.name} <span className="ml-1 text-[10px] uppercase text-[var(--ui-muted)]">{role.status === 'active' ? 'Ativo' : 'Arquivado'}</span></p>
                      <p className="mt-1 text-xs text-ui-accent">{departments.find((department) => department.id === role.department_id)?.name || 'Departamento'}</p>
                      <p className="mt-2 text-xs text-[var(--ui-muted)]">{role.description || 'Sem descrição'}</p>
                      {role.badge_title && <p className="mt-2 text-xs text-[var(--ui-muted)]">Selo: {role.badge_title}{role.badge_description ? ' · ' + role.badge_description : ''}</p>}
                      <p className="mt-2 text-[10px] text-[var(--ui-muted)]">{role.permission_codes.length} permissões</p>
                    </div>
                    {isPlatformAdmin && <div className="flex gap-2">
                      <button type="button" className={secondaryButton} onClick={() => editRole(role)}>Editar</button>
                      <button type="button" disabled={busy} className={secondaryButton} onClick={() => toggleRole(role)}>{role.status === 'active' ? 'Arquivar' : 'Reativar'}</button>
                    </div>}
                  </div>
                </article>)}
                {!roles.length && <p className="rounded-xl border border-dashed border-[var(--ui-border)] p-5 text-sm text-[var(--ui-muted)]">Nenhum cargo disponível para seu acesso.</p>}
              </div>
            </div>
            {isPlatformAdmin && <form onSubmit={saveRole} className="h-fit space-y-3 rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4 sm:p-6">
              <h2 className="text-xl font-bold">{editingRole ? 'Editar cargo' : 'Novo cargo'}</h2>
              <label className="block text-xs text-[var(--ui-muted)]">Departamento<select className={inputClass + ' mt-1'} required value={roleDepartment} onChange={(event) => setRoleDepartment(event.target.value)}><option value="">Selecione</option>{departments.filter((item) => item.status === 'active').map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              <label className="block text-xs text-[var(--ui-muted)]">Nome do cargo<input className={inputClass + ' mt-1'} required maxLength={80} value={roleName} onChange={(event) => setRoleName(event.target.value)} /></label>
              <label className="block text-xs text-[var(--ui-muted)]">Descrição pública e atribuições<textarea className={inputClass + ' mt-1'} rows={2} maxLength={1000} value={roleDescription} onChange={(event) => setRoleDescription(event.target.value)} /></label>
              <label className="block text-xs text-[var(--ui-muted)]">Texto do selo<input className={inputClass + ' mt-1'} maxLength={80} value={badgeTitle} onChange={(event) => setBadgeTitle(event.target.value)} placeholder="Moderador do Nooklie" /></label>
              <label className="block text-xs text-[var(--ui-muted)]">Descrição do selo<input className={inputClass + ' mt-1'} maxLength={120} value={badgeDescription} onChange={(event) => setBadgeDescription(event.target.value)} /></label>
              <fieldset className="rounded-xl border border-[var(--ui-border)] p-3">
                <legend className="px-1 text-xs font-bold text-[var(--ui-text)]">Permissões deste cargo</legend>
                <div className="max-h-56 space-y-2 overflow-y-auto">
                  {permissions.map((permission) => <label key={permission.code} className="flex cursor-pointer items-start gap-2 rounded-lg p-2 hover:bg-white/[0.03]">
                    <input type="checkbox" checked={permissionCodes.includes(permission.code)} onChange={(event) => setPermissionCodes((current) => event.target.checked ? [...current, permission.code] : current.filter((code) => code !== permission.code))} />
                    <span><span className="block text-xs font-semibold">{permission.name}</span><span className="block text-[10px] text-[var(--ui-muted)]">{permission.description}</span></span>
                  </label>)}
                  {!permissions.length && <p className="text-xs text-[var(--ui-muted)]">Nenhuma permissão de departamento disponível.</p>}
                </div>
              </fieldset>
              <div className="flex gap-2"><button disabled={busy || !roleDepartment} className={primaryButton}>{busy ? 'Salvando…' : editingRole ? 'Salvar mudanças' : 'Criar cargo'}</button>{editingRole && <button type="button" onClick={resetRoleForm} className={secondaryButton}>Cancelar</button>}</div>
            </form>}
          </section>
        )}

        {tab === 'members' && (
          <section className="space-y-5">
            {canManageMembers && <form onSubmit={searchCandidates} className="rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4 sm:p-6">
              <h2 className="text-xl font-bold">Nomear integrante</h2><p className="mb-4 mt-1 text-sm text-[var(--ui-muted)]">Busque pelo nome de usuário. A nomeação envia uma notificação e fica no histórico.</p>
              <div className="flex flex-col gap-2 sm:flex-row"><input className={inputClass} minLength={2} maxLength={40} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar usuário" /><button className={secondaryButton} disabled={busy || search.trim().length < 2}>Buscar</button></div>
              {candidates.length > 0 && <div className="mt-3 grid gap-2 sm:grid-cols-2">{candidates.map((candidate) => <button key={candidate.user_id} type="button" onClick={() => setSelectedCandidate(candidate)} className={selectedCandidate?.user_id === candidate.user_id ? 'flex items-center gap-3 rounded-xl border border-ui-accent/60 bg-ui-accent/10 p-3 text-left' : 'flex items-center gap-3 rounded-xl border border-[var(--ui-border)] p-3 text-left'}>
                {candidate.avatar_url ? <img src={contentMediaUrl(candidate.avatar_url)} alt="" className="h-10 w-10 rounded-full object-cover" /> : <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10">✦</span>}
                <span><span className="block text-sm font-bold">{candidate.display_name || candidate.username}</span><span className="block text-xs text-[var(--ui-muted)]">@{candidate.username}</span></span>
              </button>)}</div>}
              {selectedCandidate && <div className="mt-4 flex flex-col gap-2 sm:flex-row"><select required className={inputClass} value={selectedRoleId} onChange={(event) => setSelectedRoleId(event.target.value)}><option value="">Selecione o cargo</option>{roles.filter((role) => role.status === 'active' && (isPlatformAdmin || manageableDepartmentIds.includes(role.department_id))).map((role) => <option key={role.id} value={role.id}>{role.name} · {departments.find((item) => item.id === role.department_id)?.name || ''}</option>)}</select><button type="button" disabled={busy || !selectedRoleId} className={primaryButton} onClick={() => { if (selectedCandidate && selectedRoleId) void appointMember(); }}>Confirmar nomeação</button></div>}
            </form>}
            <div className="rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold">Integrantes e histórico</h2><p className="mt-1 text-sm text-[var(--ui-muted)]">Remoções preservam o registro da participação.</p></div><div className="flex gap-2"><button type="button" aria-pressed={memberStatus === 'active'} onClick={() => { if (memberStatus !== 'active') setLoading(true); setMemberStatus('active'); }} className={memberStatus === 'active' ? primaryButton : secondaryButton}>Ativos</button><button type="button" aria-pressed={memberStatus === 'removed'} onClick={() => { if (memberStatus !== 'removed') setLoading(true); setMemberStatus('removed'); }} className={memberStatus === 'removed' ? primaryButton : secondaryButton}>Histórico</button></div></div>
              <div className="staff-controls mb-4">
                <label className="staff-control">Buscar integrante ou cargo
                  <input type="search" value={memberQuery} onChange={event => setMemberQuery(event.target.value)} placeholder="Nome, @ ou cargo" />
                </label>
                <label className="staff-control">Departamento
                  <select value={memberDepartment} onChange={event => setMemberDepartment(event.target.value)}>
                    <option value="">Todos os departamentos</option>
                    {departments.map(department => <option key={department.id} value={department.id}>{department.name}</option>)}
                  </select>
                </label>
              </div>
              {!loading && <p className="mb-3 text-xs text-[var(--ui-muted)]" role="status">{visibleMembers.length} de {members.length} registros</p>}
              <div className="space-y-3">
                {!loading && visibleMembers.map((member) => <article key={member.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-bg)] p-4">
                  <div className="flex min-w-0 items-center gap-3">
                    {member.profile?.avatar_url ? <img src={contentMediaUrl(member.profile.avatar_url)} alt="" className="h-10 w-10 rounded-full object-cover" /> : <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10">✦</span>}
                    <div className="min-w-0"><p className="truncate text-sm font-bold">{member.profile?.display_name || member.profile?.username || 'Conta'}{member.profile?.username ? <span className="ml-1 text-xs font-normal text-[var(--ui-muted)]">@{member.profile.username}</span> : null}</p>
                      <p className="mt-1 text-xs text-ui-accent">{member.role?.badge_title || member.role?.name} · {member.department?.name}</p>
                      <p className="mt-1 text-[10px] text-[var(--ui-muted)]">Desde {dateLabel(member.assigned_at)}{member.removed_at ? ' · removido ' + dateLabel(member.removed_at) : ''}{member.removal_reason ? ' · ' + member.removal_reason : ''}</p>
                    </div>
                  </div>
                  {(isPlatformAdmin || manageableDepartmentIds.includes(member.department_id)) && member.status === 'active' && <button type="button" disabled={busy} className={secondaryButton} onClick={() => void removeMember(member)}>Remover</button>}
                </article>)}
                {!loading && !visibleMembers.length && <p className="rounded-xl border border-dashed border-[var(--ui-border)] p-5 text-sm text-[var(--ui-muted)]">{memberNeedle || memberDepartment ? 'Nenhum integrante corresponde aos filtros.' : memberStatus === 'active' ? 'Nenhum integrante ativo.' : 'Nenhuma participação anterior.'}</p>}
              </div>
            </div>
          </section>
        )}


        {tab === 'opportunities' && (
          <section className="space-y-5">
            <header className="flex flex-wrap items-end justify-between gap-4 rounded-3xl border border-ui-accent/20 bg-linear-to-br from-ui-accent/15 to-transparent p-5 sm:p-7">
              <div><Briefcase size={23} className="mb-2 text-ui-accent" aria-hidden /><h2 className="text-2xl font-bold">Vagas da equipe</h2>
                <p className="mt-1 text-sm text-[var(--ui-muted)]">Organize as inscrições e acompanhe as candidaturas de cada vaga.</p>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm font-semibold text-ui-accent">
                  <Link href="/oportunidades/cargos" className="hover:underline">Ver guia público de cargos</Link>
                  {canPreviewAgreement && <Link href="/admin/termo-de-nomeacao" className="hover:underline">Ver exemplo do acordo de nomeação</Link>}
                  {isPlatformAdmin && <Link href="/equipe/central?area=jornal-nooklie&modelo=cargos#editor-de-trabalho" className="hover:underline">Preparar matéria sobre os cargos</Link>}
                </div></div>
              {canManageOpportunities && <button type="button" className="nook-primary" onClick={() => { resetOpportunityForm(); setVacancyEditor(true); }}><Plus size={17} aria-hidden /> Nova vaga</button>}
            </header>
            <div className={vacancyEditor ? 'grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(23rem,1fr)]' : 'grid gap-5'}>
            <div className={`rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4 sm:p-6 ${vacancyEditor ? 'order-2 xl:order-0' : ''}`}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-bold">Vagas cadastradas</h3>
                <label className="text-sm">
                  <span className="sr-only">Filtrar vagas por situação</span>
                  <select className="nook-input !py-2" value={vacancyStatus} onChange={event => setVacancyStatus(event.target.value as typeof vacancyStatus)}>
                    <option value="">Todas as situações</option><option value="open">Abertas</option>
                    <option value="draft">Rascunhos</option><option value="closed">Encerradas</option><option value="archived">Arquivadas</option>
                  </select>
                </label>
              </div>
              <div className="space-y-3">
                {opportunities.filter(item => !vacancyStatus || item.status === vacancyStatus).map((item) => <article key={item.id} className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-bg)] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0"><p className="font-bold">{item.title}</p>
                      <p className="mt-1 text-xs text-ui-accent">{item.department?.name || 'Departamento'} · {item.openings} vaga(s)</p>
                      <p className="mt-1 text-xs text-[var(--ui-muted)]">{item.status === 'open' ? 'Aberta' : item.status === 'draft' ? 'Rascunho' : item.status === 'closed' ? 'Encerrada' : 'Arquivada'} · até {dateLabel(item.closes_at)}</p>
                    </div>
                    {canManageOpportunitiesInDepartment(item.department_id) && <div className="flex flex-wrap gap-2">
                      <button type="button" className={secondaryButton} onClick={() => editOpportunity(item)}>Editar</button>
                      {item.status !== 'archived' && <button type="button" disabled={busy} className={secondaryButton} onClick={() => void changeOpportunityStatus(item, item.status === 'open' ? 'closed' : item.status === 'closed' ? 'archived' : 'open')}>
                        {item.status === 'open' ? 'Encerrar' : item.status === 'closed' ? 'Arquivar' : 'Publicar'}
                      </button>}
                    </div>}
                  </div>
                  {item.description && <p className="mt-3 line-clamp-3 whitespace-pre-wrap text-xs leading-5 text-[var(--ui-muted)]">{item.description}</p>}
                  {(canViewApplications || canReviewInDepartment(item.department_id)) && (
                    <div className="mt-4">
                      <button type="button" disabled={busy} aria-expanded={expandedVacancy === item.id} className={secondaryButton} onClick={() => void toggleVacancyApplications(item.id)}>
                        {expandedVacancy === item.id ? 'Ocultar candidaturas' : (recruitmentScoped || canManageInDepartment(item.department_id)) && canReviewInDepartment(item.department_id) ? 'Ver candidaturas e nomear' : 'Ver candidaturas'}
                      </button>
                      {expandedVacancy === item.id && <div className="mt-4 space-y-3">
                        {applications.filter(candidate => candidate.opportunity_id === item.id).map(renderApplication)}
                        {!applications.some(candidate => candidate.opportunity_id === item.id) && <p className="text-sm text-[var(--ui-muted)]">Nenhuma candidatura nesta vaga.</p>}
                      </div>}
                    </div>
                  )}
                </article>)}
                {!opportunities.some(item => !vacancyStatus || item.status === vacancyStatus) && <p className="rounded-xl border border-dashed border-[var(--ui-border)] p-5 text-sm text-[var(--ui-muted)]">Nenhuma vaga nesta situação.</p>}
              </div>
            </div>

            {canManageOpportunities && vacancyEditor && <form onSubmit={saveOpportunity} className="h-fit space-y-3 rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4 sm:p-6">
              <h2 ref={vacancyForm} tabIndex={-1} className="scroll-mt-24 text-xl font-bold">{editingOpportunity ? 'Editar vaga' : 'Nova vaga'}</h2>
              <label className="block text-xs text-[var(--ui-muted)]">Departamento<select required className={inputClass + ' mt-1'} value={opportunityDepartment} onChange={(event) => setOpportunityDepartment(event.target.value)}><option value="">Selecione</option>{departments.filter((item) => item.status === 'active' && canManageOpportunitiesInDepartment(item.id)).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              <label className="block text-xs text-[var(--ui-muted)]">Nome do cargo/vaga<input required maxLength={120} className={inputClass + ' mt-1'} value={opportunityTitle} onChange={(event) => setOpportunityTitle(event.target.value)} placeholder="Jornalista do Nooklie" /></label>
              <label className="block text-xs text-[var(--ui-muted)]">Descrição<textarea rows={4} maxLength={12000} className={inputClass + ' mt-1'} value={opportunityDescription} onChange={(event) => setOpportunityDescription(event.target.value)} /></label>
              <label className="block text-xs text-[var(--ui-muted)]">Requisitos<textarea rows={3} maxLength={8000} className={inputClass + ' mt-1'} value={opportunityRequirements} onChange={(event) => setOpportunityRequirements(event.target.value)} /></label>
              <label className="block text-xs text-[var(--ui-muted)]">Quantidade de vagas<input type="number" min="1" max="1000" required className={inputClass + ' mt-1'} value={opportunityOpenings} onChange={(event) => setOpportunityOpenings(event.target.value)} /></label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs text-[var(--ui-muted)]">Abertura<input type="datetime-local" required className={inputClass + ' mt-1'} value={opportunityOpensAt} onChange={(event) => setOpportunityOpensAt(event.target.value)} /></label>
                <label className="block text-xs text-[var(--ui-muted)]">Encerramento<input type="datetime-local" required className={inputClass + ' mt-1'} value={opportunityClosesAt} onChange={(event) => setOpportunityClosesAt(event.target.value)} /></label>
              </div>
              <label className="block text-xs text-[var(--ui-muted)]">Status<select className={inputClass + ' mt-1'} value={opportunityStatus} onChange={(event) => setOpportunityStatus(event.target.value as Opportunity['status'])}>
                <option value="draft">Rascunho</option><option value="open">Aberta/publicada</option><option value="closed">Encerrada</option><option value="archived">Arquivada</option>
              </select></label>
              <OpportunityQuestions questions={opportunityQuestions} onChange={setOpportunityQuestions} />
              <div className="flex flex-wrap gap-2">
                <button disabled={busy || !opportunityDepartment} className={primaryButton}>{busy ? 'Salvando…' : editingOpportunity ? 'Salvar vaga' : 'Criar vaga'}</button>
                <button type="button" className={secondaryButton} onClick={() => { resetOpportunityForm(); setVacancyEditor(false); }}>Cancelar</button>
              </div>
            </form>}
            </div>
          </section>
        )}

        {tab === 'applications' && (
          <section className="space-y-4">
            <header className="rounded-3xl border border-ui-accent/20 bg-linear-to-br from-ui-accent/15 to-transparent p-5 sm:p-7">
              <Users size={24} className="mb-2 text-ui-accent" aria-hidden />
              <h2 className="text-2xl font-bold">Candidaturas</h2>
              <p className="mt-1 text-sm text-[var(--ui-muted)]">Abra uma candidatura para consultar respostas, enviar a próxima fase ou registrar uma decisão.</p>
            </header>
            <div className="grid gap-3 rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4 md:grid-cols-[2fr_1fr_1fr]">
              <label className="nook-field"><span className="flex items-center gap-2"><Search size={15} aria-hidden /> Buscar candidaturas</span>
                <input type="search" className="nook-input" value={applicationQuery} onChange={event => setApplicationQuery(event.target.value)} placeholder="Nome, @ ou vaga" />
              </label>
              <label className="nook-field">Vaga
                <select className="nook-input" value={applicationVacancy} onChange={event => setApplicationVacancy(event.target.value)}>
                  <option value="">Todas as vagas</option>{[...applicationVacancies].map(([id,title]) => <option value={id} key={id}>{title}</option>)}
                </select>
              </label>
              <label className="nook-field">Situação
                <select className="nook-input" value={applicationStageFilter} onChange={event => setApplicationStageFilter(event.target.value as typeof applicationStageFilter)}>
                  <option value="">Todas as situações</option>{Object.entries(applicationStates).map(([id,label]) => <option value={id} key={id}>{label}</option>)}
                </select>
              </label>
            </div>
            {!loading && <p className="text-sm text-[var(--ui-muted)]">{filteredApplications.length} de {applications.length} candidaturas</p>}
            {!loading && filteredApplications.map(renderApplication)}
            {!loading && !filteredApplications.length && <p className="rounded-2xl border border-dashed border-[var(--ui-border)] p-8 text-center text-sm text-[var(--ui-muted)]">Nenhuma candidatura encontrada.</p>}
          </section>
        )}

        {tab === 'audit' && (
          <section className="rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4 sm:p-6">
            <h2 className="text-xl font-bold">Histórico administrativo</h2><p className="mb-4 mt-1 text-sm text-[var(--ui-muted)]">Registro somente para consulta; ações e alterações são preservadas.</p>
            <label className="staff-control mb-4 max-w-md">Buscar no histórico exibido
              <input type="search" value={auditQuery} onChange={event => setAuditQuery(event.target.value)} placeholder="Ação, responsável ou registro" />
            </label>
            <div className="space-y-3">{!loading && visibleAudit.map((entry) => <article key={entry.id} className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-bg)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-bold">{entry.action}</p><time className="text-xs text-[var(--ui-muted)]">{dateLabel(entry.created_at)}</time></div>
              <p className="mt-1 text-xs text-[var(--ui-muted)]">{entry.actor?.display_name || entry.actor?.username || 'Sistema'} · {entry.subject_type}{entry.subject_id ? ' · ' + entry.subject_id : ''}</p>
              <details className="mt-2">
                <summary className="cursor-pointer text-xs font-semibold text-ui-accent">Detalhes técnicos</summary>
                <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-words text-xs text-[var(--ui-muted)]">{JSON.stringify(entry.details, null, 2)}</pre>
              </details>
            </article>)}{!loading && !visibleAudit.length && <p className="rounded-xl border border-dashed border-[var(--ui-border)] p-5 text-sm text-[var(--ui-muted)]">{auditNeedle ? 'Nenhuma ação corresponde à busca.' : 'Ainda não há ações registradas.'}</p>}</div>
          </section>
        )}
        </div>
      </div>
    </main>
  );
}
