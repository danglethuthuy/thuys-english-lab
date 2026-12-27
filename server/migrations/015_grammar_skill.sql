-- Thêm "grammar" thành một kỹ năng (skill) riêng cho tài liệu và đề.
ALTER TABLE learning_materials DROP CONSTRAINT IF EXISTS learning_materials_skill_check;
ALTER TABLE learning_materials ADD CONSTRAINT learning_materials_skill_check CHECK (skill IN ('vocabulary','grammar','reading','speaking','listening','writing','review','test'));
ALTER TABLE exams DROP CONSTRAINT IF EXISTS exams_skill_check;
ALTER TABLE exams ADD CONSTRAINT exams_skill_check CHECK (skill IN ('vocabulary','grammar','reading','speaking','listening','writing','review','test'));
