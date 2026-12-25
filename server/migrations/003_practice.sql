-- Thêm loại bài "practice" (luyện tập trắc nghiệm, kiểm tra đáp án ngay)
ALTER TABLE assignments DROP CONSTRAINT assignments_kind_check;
ALTER TABLE assignments ADD CONSTRAINT assignments_kind_check CHECK (kind IN ('homework','test','practice'));
