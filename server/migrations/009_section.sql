-- Khu vực đặc biệt ngoài Unit 1–10 (dùng cho khối 12): 'grammar' = chuyên đề ngữ pháp, 'exams' = bộ đề luyện test.
ALTER TABLE learning_materials ADD COLUMN IF NOT EXISTS section text CHECK (section IN ('grammar', 'exams'));
ALTER TABLE exams ADD COLUMN IF NOT EXISTS section text CHECK (section IN ('grammar', 'exams'));
