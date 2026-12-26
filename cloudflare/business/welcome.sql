CREATE TABLE IF NOT EXISTS nookbusiness_welcomed(user_id TEXT PRIMARY KEY REFERENCES auth_accounts(id) ON DELETE CASCADE) STRICT;
CREATE TRIGGER IF NOT EXISTS business_welcome AFTER INSERT ON nookbusiness_welcomed BEGIN
 INSERT INTO user_notifications(id,user_id,notification_type,title,body,href,source_key)
 VALUES(lower(hex(randomblob(4)))||'-'||lower(hex(randomblob(2)))||'-4'||substr(lower(hex(randomblob(2))),2)||'-8'||substr(lower(hex(randomblob(2))),2)||'-'||lower(hex(randomblob(6))),NEW.user_id,'nookbusiness','Parabéns, você agora tem o NookBusiness!','Obrigada por fazer parte da equipe. Seu acesso gratuito inclui o arquivo privado, relatórios das suas obras e ferramentas em pré-teste. Conheça seus benefícios.','/nookbusiness','nookbusiness:welcome');
END;
CREATE TRIGGER IF NOT EXISTS business_team_memberships_INSERT AFTER INSERT ON team_memberships BEGIN
 INSERT INTO nookbusiness_welcomed SELECT user_id FROM nookbusiness_members WHERE user_id=NEW.user_id AND user_id NOT IN (SELECT user_id FROM nookbusiness_welcomed) ON CONFLICT DO NOTHING;
END;
CREATE TRIGGER IF NOT EXISTS business_team_memberships_UPDATE AFTER UPDATE OF status,role_id,department_id,user_id ON team_memberships BEGIN
 INSERT INTO nookbusiness_welcomed SELECT user_id FROM nookbusiness_members WHERE user_id=NEW.user_id AND user_id NOT IN (SELECT user_id FROM nookbusiness_welcomed) ON CONFLICT DO NOTHING;
END;
CREATE TRIGGER IF NOT EXISTS business_platform_admins_INSERT AFTER INSERT ON platform_admins BEGIN
 INSERT INTO nookbusiness_welcomed SELECT user_id FROM nookbusiness_members WHERE user_id=NEW.user_id AND user_id NOT IN (SELECT user_id FROM nookbusiness_welcomed) ON CONFLICT DO NOTHING;
END;
CREATE TRIGGER IF NOT EXISTS business_platform_admins_UPDATE AFTER UPDATE OF user_id ON platform_admins BEGIN
 INSERT INTO nookbusiness_welcomed SELECT user_id FROM nookbusiness_members WHERE user_id=NEW.user_id AND user_id NOT IN (SELECT user_id FROM nookbusiness_welcomed) ON CONFLICT DO NOTHING;
END;
CREATE TRIGGER IF NOT EXISTS business_auth_accounts_UPDATE AFTER UPDATE OF account_status ON auth_accounts BEGIN
 INSERT INTO nookbusiness_welcomed SELECT user_id FROM nookbusiness_members WHERE user_id=NEW.id AND user_id NOT IN (SELECT user_id FROM nookbusiness_welcomed) ON CONFLICT DO NOTHING;
END;
CREATE TRIGGER IF NOT EXISTS business_team_roles_UPDATE AFTER UPDATE OF status ON team_roles BEGIN
 INSERT INTO nookbusiness_welcomed SELECT user_id FROM nookbusiness_members WHERE user_id NOT IN (SELECT user_id FROM nookbusiness_welcomed) ON CONFLICT DO NOTHING;
END;
CREATE TRIGGER IF NOT EXISTS business_departments_UPDATE AFTER UPDATE OF status ON departments BEGIN
 INSERT INTO nookbusiness_welcomed SELECT user_id FROM nookbusiness_members WHERE user_id NOT IN (SELECT user_id FROM nookbusiness_welcomed) ON CONFLICT DO NOTHING;
END;
INSERT INTO nookbusiness_welcomed SELECT user_id FROM nookbusiness_members WHERE user_id NOT IN (SELECT user_id FROM nookbusiness_welcomed) ON CONFLICT DO NOTHING;
