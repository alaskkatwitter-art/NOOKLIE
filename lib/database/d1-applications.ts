import type { NooklieD1 } from './d1';

const permitted = (permission: string) => `(a.is_root OR EXISTS(SELECT 1 FROM d1_mod_grants g
  WHERE g.token_hash=a.token_hash AND g.department_id=o.department_id AND g.code='${permission}'))`;

export async function d1ApplicationCards(db: NooklieD1, hash: string, opportunityId: string | null) {
  const result = await db.prepare(`SELECT x.*,
    CASE WHEN p.id IS NOT NULL THEN json_object('user_id',p.user_id,'username',p.username,
      'display_name',p.display_name,'avatar_url',p.avatar_url) END AS applicant_json,
    CASE WHEN i.application_id IS NOT NULL THEN json_object('prompt',i.prompt,'due_at',i.due_at,
      'response',i.response,'submitted_at',i.submitted_at,
      'phase',i.phase,'title',i.title,'history',json(i.history)) END AS interview_json,
    json_object('id',o.id,'department_id',o.department_id,'title',o.title,'questions',json(o.questions),'department_slug',d.slug) AS opportunity_json
    FROM applications x JOIN opportunities o ON o.id=x.opportunity_id JOIN departments d ON d.id=o.department_id
    LEFT JOIN application_interviews i ON i.application_id=x.id
    JOIN d1_mod_actor a ON a.token_hash=?1 LEFT JOIN profiles p ON p.user_id=x.user_id
    WHERE (?2 IS NULL OR o.id=?2) AND (${permitted('applications.view')} OR ${permitted('applications.review')})
    ORDER BY julianday(x.created_at) DESC,x.id LIMIT 300`)
    .bind(hash,opportunityId).all<Record<string,unknown> & {answers:string;applicant_json:string|null;opportunity_json:string;interview_json:string|null}>();
  if (!result.success) throw Error('Applications unavailable');
  return result.results.map(({answers,applicant_json,opportunity_json,interview_json,...row})=>({
    ...row,answers:JSON.parse(answers),applicant:applicant_json ? JSON.parse(applicant_json) : null,
    opportunity:JSON.parse(opportunity_json),
    interview:interview_json ? JSON.parse(interview_json) : null,
  }));
}

export async function d1ReviewApplication(db: NooklieD1, hash: string, id: string,
  status: 'in_review' | 'approved' | 'rejected', notes: string, roleId: string | null) {
  const event = crypto.randomUUID();
  const membership = crypto.randomUUID();
  const audit = db.prepare(`INSERT INTO admin_audit_log(id,actor_user_id,action,subject_type,subject_id,details)
    SELECT ?6,a.user_id,CASE ?3 WHEN 'in_review' THEN 'application.review_started'
      WHEN 'approved' THEN 'application.approved' ELSE 'application.rejected' END,'application',x.id,
      json_object('opportunity_id',o.id,'user_id',x.user_id,'from_status',x.status,'to_status',?3,
        'role_id',?5,'membership_id',CASE WHEN ?3='approved' AND NOT EXISTS(SELECT 1 FROM team_memberships m
          WHERE m.user_id=x.user_id AND m.role_id=?5 AND m.status='active') THEN ?7 END,
        'notes_changed',json(CASE WHEN x.internal_notes IS NOT ?4 THEN 'true' ELSE 'false' END))
    FROM applications x JOIN opportunities o ON o.id=x.opportunity_id JOIN d1_mod_actor a ON a.token_hash=?1
    WHERE x.id=?2 AND x.status IN('submitted','in_review') AND ${permitted('applications.review')}
      AND (?3<>'approved' OR (a.user_id<>x.user_id
        AND NOT EXISTS(SELECT 1 FROM application_interviews i WHERE i.application_id=x.id AND i.response IS NULL)
        AND (SELECT count(*) FROM applications applied WHERE applied.opportunity_id=o.id AND applied.status='approved')<o.openings
        AND ${permitted('members.manage')} AND EXISTS(
        SELECT 1 FROM team_roles r WHERE r.id=?5 AND r.department_id=o.department_id AND r.status='active')))`)
    .bind(hash,id,status,notes,roleId,event,membership);
  const update = db.prepare(`UPDATE applications SET status=?3,internal_notes=?4,
    reviewer_id=(SELECT actor_user_id FROM admin_audit_log WHERE id=?2),
    reviewed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
    WHERE id=?1 AND EXISTS(SELECT 1 FROM admin_audit_log WHERE id=?2)`).bind(id,event,status,notes);
  const appointment = db.prepare(`INSERT INTO team_memberships(id,user_id,department_id,role_id,assigned_by,status)
    SELECT ?3,x.user_id,o.department_id,?4,x.reviewer_id,'active' FROM applications x
    JOIN opportunities o ON o.id=x.opportunity_id JOIN admin_audit_log b ON b.id=?2
    WHERE x.id=?1 AND x.status='approved' AND json_extract(b.details,'$.membership_id')=?3`).bind(id,event,membership,roleId);
  const notify = db.prepare(`INSERT INTO user_notifications(id,user_id,notification_type,title,body,href)
    SELECT ?3,x.user_id,CASE x.status WHEN 'approved' THEN 'team_appointment' ELSE 'application_rejected' END,
      CASE x.status WHEN 'approved' THEN 'Você entrou para a equipe do Nooklie' ELSE 'Atualização da sua candidatura' END,
      CASE x.status WHEN 'approved' THEN 'Você foi aprovada para '||r.name||' no departamento '||d.name||'.'
        ELSE 'Sua candidatura para '||o.title||' não foi aprovada desta vez.' END,
      CASE x.status WHEN 'approved' THEN '/perfil' ELSE '/oportunidades' END
    FROM applications x JOIN opportunities o ON o.id=x.opportunity_id JOIN departments d ON d.id=o.department_id
    LEFT JOIN team_roles r ON r.id=?4 WHERE x.id=?1 AND x.status IN('approved','rejected')
      AND EXISTS(SELECT 1 FROM admin_audit_log WHERE id=?2)
      AND coalesce((SELECT value FROM d1_runtime_flags WHERE key='suppress_notifications'),'0')='0'`)
    .bind(id,event,crypto.randomUUID(),roleId);
  const result = await db.batch([audit,update,appointment,notify]);
  if (result.some(row=>!row.success)) throw Error('Application review failed');
  return Boolean(result[1].meta.changes);
}

export async function d1InviteApplicationInterview(
  db: NooklieD1, hash: string, id: string, prompt: string, dueAt: string, notes: string, title: string, phase: number,
) {
  const auditId = crypto.randomUUID();
  const audit = db.prepare(`INSERT INTO admin_audit_log(id,actor_user_id,action,subject_type,subject_id,details)
    SELECT ?3,a.user_id,'application.interview_invited','application',x.id,
      json_object('opportunity_id',o.id,'due_at',?4,'phase',?5)
    FROM applications x JOIN opportunities o ON o.id=x.opportunity_id JOIN d1_mod_actor a ON a.token_hash=?1
    WHERE x.id=?2 AND x.user_id<>a.user_id AND x.status IN ('submitted','in_review')
      AND julianday(?4)>julianday('now') AND ${permitted('applications.review')}
      AND ?5=coalesce((SELECT i.phase + 1 FROM application_interviews i WHERE i.application_id=x.id),2)
      AND NOT EXISTS(SELECT 1 FROM application_interviews i WHERE i.application_id=x.id AND i.response IS NULL)`)
    .bind(hash,id,auditId,dueAt,phase);
  const invite = db.prepare(`INSERT INTO application_interviews(application_id,reviewer_id,prompt,due_at,title,phase)
    SELECT subject_id,actor_user_id,?2,?3,?4,?5 FROM admin_audit_log WHERE id=?1
    ON CONFLICT(application_id) DO UPDATE SET
      history=json_insert(application_interviews.history,'$[#]',json_object(
        'phase',application_interviews.phase,'title',application_interviews.title,
        'prompt',application_interviews.prompt,'due_at',application_interviews.due_at,
        'response',application_interviews.response,'submitted_at',application_interviews.submitted_at)),
      phase=excluded.phase,title=excluded.title,prompt=excluded.prompt,due_at=excluded.due_at,
      reviewer_id=excluded.reviewer_id,response=NULL,submitted_at=NULL,
      created_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')`).bind(auditId,prompt,dueAt,title,phase);
  const update = db.prepare(`UPDATE applications SET status='in_review',internal_notes=?2,
    updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
    WHERE id=(SELECT subject_id FROM admin_audit_log WHERE id=?1)`).bind(auditId,notes);
  const notification = db.prepare(`INSERT INTO user_notifications(id,user_id,notification_type,title,body,href)
    SELECT ?2,x.user_id,'application_interview','Você passou para a fase '||?3,
      'A fase “'||?4||'” está disponível em Minhas candidaturas. Confira as instruções e o prazo.',
      '/oportunidades#minhas-candidaturas' FROM applications x JOIN admin_audit_log b ON b.subject_id=x.id
    WHERE b.id=?1 AND coalesce((SELECT value FROM d1_runtime_flags WHERE key='suppress_notifications'),'0')='0'`)
    .bind(auditId,crypto.randomUUID(),phase,title);
  const result = await db.batch([audit,invite,update,notification]);
  if (result.some(row => !row.success)) throw Error('Interview invitation failed');
  return Boolean(result[1].meta.changes);
}

export async function d1SubmitApplicationInterview(db: NooklieD1, hash: string, id: string, response: string, phase: number) {
  const update = await db.prepare(`UPDATE application_interviews
    SET response=?3,submitted_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
    WHERE application_id=?2 AND phase=?4 AND response IS NULL AND julianday(due_at)>julianday('now')
      AND EXISTS(SELECT 1 FROM applications x JOIN d1_social_actors a ON a.user_id=x.user_id
        WHERE x.id=?2 AND x.status='in_review' AND a.token_hash=?1)
    RETURNING application_id`).bind(hash,id,response,phase).first();
  return Boolean(update);
}
