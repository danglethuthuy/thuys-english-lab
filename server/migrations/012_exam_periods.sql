-- Khu vực kiểm tra định kỳ cho mọi khối: giữa kỳ I/II, cuối kỳ I/II (ngoài grammar/exams của khối 12)
ALTER TABLE learning_materials DROP CONSTRAINT IF EXISTS learning_materials_section_check;
ALTER TABLE learning_materials ADD CONSTRAINT learning_materials_section_check CHECK (section IN ('grammar', 'exams', 'mid1', 'mid2', 'final1', 'final2'));
ALTER TABLE exams DROP CONSTRAINT IF EXISTS exams_section_check;
ALTER TABLE exams ADD CONSTRAINT exams_section_check CHECK (section IN ('grammar', 'exams', 'mid1', 'mid2', 'final1', 'final2'));
