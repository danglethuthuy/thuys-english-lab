-- Cho phép dùng một đề làm trò chơi luyện ngữ pháp ("Cho cún ăn")
ALTER TABLE exams ADD COLUMN IF NOT EXISTS is_game boolean NOT NULL DEFAULT false;
