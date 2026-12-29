-- Đánh dấu loại trò chơi đặc biệt (vd 'synant' = Đồng nghĩa/Trái nghĩa) để tách khỏi trò ngữ pháp.
ALTER TABLE exams ADD COLUMN IF NOT EXISTS game_kind text;
