ALTER TABLE application_interviews ADD COLUMN phase INTEGER NOT NULL DEFAULT 2 CHECK(phase >= 2);
ALTER TABLE application_interviews ADD COLUMN title TEXT NOT NULL DEFAULT 'Atividade prática' CHECK(length(trim(title)) BETWEEN 3 AND 100);
ALTER TABLE application_interviews ADD COLUMN history TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(history) AND json_type(history)='array');
