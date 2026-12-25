-- File nghe trong đề. section_id trống = dùng cho cả bài.
ALTER TABLE files DROP CONSTRAINT files_kind_check;
ALTER TABLE files ADD CONSTRAINT files_kind_check CHECK (kind IN ('material','exam_image','exam_source','vocab','exam_audio'));
CREATE TABLE exam_audios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id uuid NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  section_id uuid REFERENCES exam_sections(id) ON DELETE SET NULL,
  file_id uuid NOT NULL REFERENCES files(id),
  title text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX exam_audios_exam ON exam_audios(exam_id);
CREATE INDEX exam_audios_file ON exam_audios(file_id);
