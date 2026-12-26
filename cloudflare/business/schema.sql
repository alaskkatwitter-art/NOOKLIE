CREATE VIEW IF NOT EXISTS nookbusiness_members AS select a.id as user_id from auth_accounts a join (select user_id from platform_admins union select m.user_id from team_memberships m join team_roles r on r.id=m.role_id and r.department_id=m.department_id and r.status='active' join departments d on d.id=m.department_id and d.status='active' where m.status='active') t on t.user_id=a.id where a.account_status='active';
CREATE TABLE IF NOT EXISTS nookbusiness_files (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES auth_accounts(id) ON DELETE CASCADE,
 created TEXT DEFAULT CURRENT_TIMESTAMP, manuscript TEXT NOT NULL CHECK(length(cast(manuscript as blob))<=500000)
) STRICT;
CREATE INDEX IF NOT EXISTS business_files_owner ON nookbusiness_files(user_id);
