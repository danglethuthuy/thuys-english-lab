-- Nét bút giáo viên chú thích/sửa trực tiếp lên bài làm của học sinh
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS annotations jsonb;
