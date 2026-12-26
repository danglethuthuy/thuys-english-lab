-- Mở rộng khối: thêm tiểu học (1-5) và THCS (6-9) cùng THPT (10-12)
ALTER TABLE classes DROP CONSTRAINT IF EXISTS classes_grade_check; ALTER TABLE classes ADD CONSTRAINT classes_grade_check CHECK (grade BETWEEN 0 AND 12);
ALTER TABLE learning_materials DROP CONSTRAINT IF EXISTS learning_materials_grade_check; ALTER TABLE learning_materials ADD CONSTRAINT learning_materials_grade_check CHECK (grade BETWEEN 0 AND 12);
ALTER TABLE exams DROP CONSTRAINT IF EXISTS exams_grade_check; ALTER TABLE exams ADD CONSTRAINT exams_grade_check CHECK (grade BETWEEN 0 AND 12);
ALTER TABLE vocab_sets DROP CONSTRAINT IF EXISTS vocab_sets_grade_check; ALTER TABLE vocab_sets ADD CONSTRAINT vocab_sets_grade_check CHECK (grade BETWEEN 0 AND 12);
