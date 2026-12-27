-- Cho phép loại câu "Điền từ dưới hình ảnh" (picture_word): học sinh gõ từ/tên dưới hình, chấm tự động như điền từ.
ALTER TABLE questions DROP CONSTRAINT IF EXISTS questions_type_check;
ALTER TABLE questions ADD CONSTRAINT questions_type_check CHECK (type IN ('multiple_choice', 'true_false', 'matching', 'fill_blank', 'error_identification', 'sentence_transformation', 'short_answer', 'essay', 'word_order', 'picture_word'));
