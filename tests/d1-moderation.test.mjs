import assert from 'node:assert/strict';
import { readFileSync,readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { d1Moderation } from '../lib/database/d1-moderation.ts';
import { verifyD1Moderation } from './fixtures/d1-moderation-scenarios.mjs';
import { d1Chat } from '../lib/database/d1-chat.ts';
import { verifyD1Chat } from './fixtures/d1-chat-scenarios.mjs';

function fixture(){const sqlite=new DatabaseSync(':memory:');sqlite.exec('PRAGMA foreign_keys=ON');
 for(const file of readdirSync(new URL('../d1/migrations',import.meta.url)).filter(f=>f.endsWith('.sql')).sort())sqlite.exec(readFileSync(new URL('../d1/migrations/'+file,import.meta.url),'utf8'));
 const db={prepare(sql){let params=[];return{bind(...p){params=p;return this;},async first(){return sqlite.prepare(sql).get(...params)??null;},async all(){return{success:true,results:sqlite.prepare(sql).all(...params)};},async run(){const s=sqlite.prepare(sql);if(s.columns().length)return{success:true,meta:{changes:0},results:s.all(...params)};const r=s.run(...params);return{success:true,meta:{changes:Number(r.changes)}};}};},async batch(statements){sqlite.exec('BEGIN');try{const r=[];for(const s of statements)r.push(await s.run());sqlite.exec('COMMIT');return r;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};return{sqlite,db};}

test('D1 administrative decisions, scoped moderation and permanent audit',async()=>{const{sqlite,db}=fixture();try{
 const result=await verifyD1Moderation(db,d1Moderation);assert.ok(result.passed>=35);assert.deepEqual(sqlite.prepare('PRAGMA foreign_key_check').all(),[]);
}finally{sqlite.close();}});
test('D1 administrative schema preserves encrypted chat scenarios',async()=>{const{sqlite,db}=fixture();try{
 assert.equal((await verifyD1Chat(db,d1Chat,30)).passed,48);assert.deepEqual(sqlite.prepare('PRAGMA foreign_key_check').all(),[]);
}finally{sqlite.close();}});

test('an interview invitation and response are private and respect the approval limit', async () => {
 const { d1ApplicationCards, d1InviteApplicationInterview, d1ReviewApplication, d1SubmitApplicationInterview } =
   await import('../lib/database/d1-applications.ts');
 const { respondToApplicationAgreement } = await import('../lib/database/d1-application-agreements.ts');
 const { sqlite, db } = fixture();
 const token = { admin: 'a'.repeat(64), candidate: 'b'.repeat(64), other: 'c'.repeat(64) };
 try {
   for (const [id, hash] of Object.entries(token)) {
     sqlite.prepare("INSERT INTO auth_accounts(id,username,password_hash,recovery_key_hash) VALUES(?,?,'p',?)").run(id,id,id);
     sqlite.prepare('INSERT INTO profiles(id,user_id,username) VALUES(?,?,?)').run(id,id,id);
     sqlite.prepare("INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,'2099-01-01')").run(id,id,hash);
   }
   sqlite.exec(`INSERT INTO platform_admins(user_id) VALUES('other');
     INSERT INTO departments(id,name,slug) VALUES('department','Editorial','equipe-editorial');
     INSERT INTO recruitment_access(department_id,user_id) VALUES('department','admin');
     INSERT INTO team_roles(id,department_id,name) VALUES('role','department','Editor');
     INSERT INTO opportunities(id,department_id,title,openings,opens_at,closes_at,status)
       VALUES('vacancy','department','Editorial',1,'2020-01-01','2099-01-01','open');
     INSERT INTO applications(id,opportunity_id,user_id) VALUES('one','vacancy','candidate'),('two','vacancy','other');`);
   const prompt = 'Descreva sua proposta para a equipe editorial.';
   const answer = 'Minha proposta para a equipe editorial seria revisar sinopses com os autores.';
   const due = '2099-01-01T00:00:00Z';
   assert.equal(await d1InviteApplicationInterview(db, token.other, 'one', prompt, due, '', 'Atividade prática', 2), false);
   assert.equal(await d1InviteApplicationInterview(db, token.admin, 'one', prompt, due, 'Interno', 'Atividade prática', 2), true);
   assert.equal(await d1InviteApplicationInterview(db, token.admin, 'one', prompt, due, '', 'Atividade prática', 2), false);
   assert.equal(await d1ReviewApplication(db, token.admin, 'one', 'approved', '', 'role'), false);
   assert.equal(await d1SubmitApplicationInterview(db, token.other, 'one', answer, 2), false);
   assert.equal(await d1SubmitApplicationInterview(db, token.candidate, 'one', answer, 2), true);
   assert.equal(await d1SubmitApplicationInterview(db, token.candidate, 'one', answer, 2), false);
   const application = (await d1ApplicationCards(db, token.admin, 'vacancy')).find(row => row.id === 'one');
   assert.equal(application.interview.response, answer);
   assert.equal(application.internal_notes, 'Interno');
   assert.equal((await d1ApplicationCards(db, token.other, 'vacancy')).length, 0);
   assert.equal(await d1InviteApplicationInterview(db, token.admin, 'one', prompt, due, '', 'Portfólio', 3), true);
   assert.equal(await d1InviteApplicationInterview(db, token.admin, 'one', prompt, due, '', 'Etapa fora da ordem', 5), false);
   const next = (await d1ApplicationCards(db, token.admin, 'vacancy')).find(row => row.id === 'one').interview;
   assert.equal(next.phase, 3);
   assert.equal(next.title, 'Portfólio');
   assert.equal(next.history[0].response, answer);
   assert.equal(next.response, null);
   assert.equal(await d1SubmitApplicationInterview(db, token.candidate, 'one', answer, 2), false);
   assert.equal(await d1ReviewApplication(db, token.admin, 'one', 'approved', '', 'role'), false);
   assert.equal(await d1SubmitApplicationInterview(db, token.candidate, 'one', answer, 3), true);
   assert.equal(await d1ReviewApplication(db, token.admin, 'one', 'approved', '', 'role'), true);
   assert.equal(await d1ReviewApplication(db, token.admin, 'two', 'approved', '', 'role'), false);
   assert.equal(await respondToApplicationAgreement(db, token.candidate, 'one', '1.0', 'decline', false), true);
   assert.equal(sqlite.prepare("SELECT status FROM applications WHERE id='one'").get().status,'cancelled');
   assert.equal(await respondToApplicationAgreement(db, token.candidate, 'one', '1.0', 'accept', false), false);
   assert.equal(await d1ReviewApplication(db, token.admin, 'two', 'approved', '', 'role'), true);
   assert.equal(sqlite.prepare("SELECT count(*) AS n FROM user_notifications WHERE user_id='candidate' AND notification_type='application_interview'").get().n, 2);
   sqlite.exec(`UPDATE departments SET slug='moderacao' WHERE id='department';
     INSERT INTO opportunities(id,department_id,title,opens_at,closes_at,status)
       VALUES('moderation','department','Moderação','2020-01-01','2099-01-01','open'),
             ('moderation-early','department','Moderação','2020-01-01','2099-01-01','open'),
             ('moderation-direct','department','Moderação','2020-01-01','2099-01-01','open');
     INSERT INTO applications(id,opportunity_id,user_id) VALUES
       ('three','moderation','candidate'),('four','moderation-early','candidate'),('five','moderation-direct','candidate');`);
   assert.equal(await d1ReviewApplication(db, token.admin, 'five', 'approved', '', 'role'), true);
   assert.equal(await d1InviteApplicationInterview(db, token.admin, 'four', prompt, due, '', 'Análise de caso', 2), true);
   assert.equal(await d1ReviewApplication(db, token.admin, 'four', 'approved', '', 'role'), false);
   assert.equal(await d1SubmitApplicationInterview(db, token.candidate, 'four', answer, 2), true);
   assert.equal(await d1ReviewApplication(db, token.admin, 'four', 'approved', '', 'role'), true);
   assert.equal(sqlite.prepare("SELECT count(*) AS n FROM application_agreements WHERE application_id IN ('four','five')").get().n, 2);
   for (const phase of [2, 3, 4, 5]) {
     assert.equal(await d1InviteApplicationInterview(db, token.admin, 'three', prompt, due, '', 'Análise de caso', phase), true);
     assert.equal(await d1ReviewApplication(db, token.admin, 'three', 'approved', '', 'role'), false);
     assert.equal(await d1SubmitApplicationInterview(db, token.candidate, 'three', answer, phase), true);
   }
   assert.equal(await d1InviteApplicationInterview(db, token.admin, 'three', prompt, due, '', 'Fase extra', 6), false);
   assert.equal(await d1ReviewApplication(db, token.admin, 'three', 'approved', '', 'role'), true);
   assert.deepEqual(sqlite.prepare('PRAGMA foreign_key_check').all(), []);
 } finally { sqlite.close(); }
});
