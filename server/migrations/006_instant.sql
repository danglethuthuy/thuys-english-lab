-- Cho phép bài tập/kiểm tra hiện đáp án ngay sau mỗi câu (như luyện tập)
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS instant boolean NOT NULL DEFAULT false;
