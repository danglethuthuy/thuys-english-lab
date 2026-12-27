-- Thời khóa biểu dạng lưới: cấu hình khung giờ (dùng chung) + nội dung từng ô theo tuần.
CREATE TABLE IF NOT EXISTS schedule_config (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  rows jsonb NOT NULL DEFAULT '[]',          -- [[startMin,endMin], ...] theo thứ tự hiển thị
  start_min int NOT NULL DEFAULT 420,         -- 07:00
  end_min int NOT NULL DEFAULT 720,           -- 12:00
  interval_min int NOT NULL DEFAULT 30,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO schedule_config (id) VALUES (1) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS schedule_cells (
  week date NOT NULL,                         -- ngày Chủ Nhật đầu tuần
  day int NOT NULL CHECK (day BETWEEN 0 AND 6), -- 0 = Chủ Nhật ... 6 = Thứ Bảy
  slot_start int NOT NULL,                     -- phút bắt đầu của khung giờ
  content text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (week, day, slot_start)
);
