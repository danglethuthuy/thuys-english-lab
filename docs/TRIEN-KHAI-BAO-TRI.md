# Triển khai và bảo trì THUY'S ENGLISH LAB

Website cần ba thứ: Node.js 20 trở lên, PostgreSQL **15 trở lên**, và nơi lưu file. Tài liệu này có ba cách chạy, chọn một.

| Cách | Hợp với | Chi phí | Lưu ý |
| --- | --- | --- | --- |
| A. Máy cá nhân | Dùng thử, trình chiếu | Không | Học sinh chỉ vào được khi cùng mạng và máy đang bật |
| B. Render + Neon | Một vài lớp | Có gói miễn phí | Gói miễn phí tự ngủ khi vắng, lần mở đầu chờ khoảng một phút |
| C. VPS + Docker | Dùng lâu dài, nhiều lớp | Thuê máy chủ và tên miền | Cần người biết quản trị máy chủ |

## A. Chạy trên máy cá nhân

1. Cài [Node.js](https://nodejs.org) bản LTS.
2. Giải nén mã nguồn. Trên Windows, bấm đúp `chay-thu-windows.bat`. Trên macOS hoặc Linux, mở Terminal trong thư mục và chạy:

       npm ci
       npm run build
       npm run local

3. Cửa sổ sẽ in **mã thiết lập** và địa chỉ `http://localhost:3000`. Mở địa chỉ đó, nhập mã để tạo tài khoản giáo viên.

Chế độ này tự chạy PostgreSQL kèm sẵn, không cần cài riêng. Toàn bộ dữ liệu nằm trong thư mục `data/`; đừng xoá thư mục này. Micro (luyện phát âm) chỉ hoạt động trên `localhost` hoặc địa chỉ HTTPS.

## B. Render và Neon

Giới hạn gói miễn phí tra cứu tháng 12/2026: web miễn phí của Render ngủ sau 15 phút không có người vào và không giữ file trên ổ đĩa; database miễn phí của Render hết hạn sau 30 ngày. Vì vậy cấu hình này đặt database ở Neon (gói miễn phí 1 GB) và lưu file ngay trong database. Hãy xem lại trang giá của hai dịch vụ trước khi bắt đầu.

1. Tạo tài khoản GitHub, tạo một repository **riêng tư (private)**, tải toàn bộ mã nguồn lên (không tải `node_modules`, `data`, `.env`).
2. Vào [neon.com](https://neon.com), tạo project, chọn vùng Singapore, PostgreSQL 17. Chép chuỗi kết nối dạng `postgresql://...?sslmode=require`.
3. Vào [render.com](https://render.com), chọn **New → Blueprint**, chọn repository. Render đọc file `render.yaml` và hỏi hai giá trị:
   - `DATABASE_URL`: chuỗi kết nối vừa chép.
   - `SETUP_KEY`: tự đặt một chuỗi dài, khó đoán. Cất lại để dùng ở bước sau.
4. Chờ dựng xong, mở địa chỉ `https://....onrender.com`, nhập `SETUP_KEY` để tạo tài khoản giáo viên.

**Trước giờ kiểm tra, nên mở website trước vài phút** để máy chủ thức dậy. Nếu dùng thường xuyên, nên nâng web service lên gói trả phí để không bị ngủ. 1 GB đủ cho đề và tài liệu dạng chữ; mỗi file nghe MP3 vài phút chiếm khoảng 3–8 MB. Gói miễn phí của Neon còn giới hạn lượng tải ra mỗi tháng (5 GB khi tra cứu), và website đọc file nghe từ database. Nếu lưu nhiều file âm thanh, hãy nâng gói Neon hoặc chuyển sang cách C.

## C. Máy chủ riêng với Docker

1. Trỏ tên miền về địa chỉ IP của máy chủ, mở cổng 80 và 443, cài Docker.
2. Chép mã nguồn lên máy chủ, tạo file `.env`:

       DOMAIN=tenmien-cua-ban.vn
       SETUP_KEY=chuoi-dai-kho-doan
       POSTGRES_PASSWORD=mat-khau-dai-chi-gom-chu-va-so

3. Chạy `docker compose up -d --build`. HTTPS được cấp tự động.

## Biến cấu hình

Xem chú thích trong `.env.example`. Ba biến hay cần đổi: `MAX_UPLOAD_MB`, `STORAGE_DRIVER` (`local` hoặc `db`), `TRUST_PROXY` (số lớp proxy; đặt sai thì giới hạn đăng nhập sai tính nhầm người).

## Cập nhật phiên bản

1. Tải bản sao lưu trong **Settings**.
2. Thay mã nguồn, **giữ nguyên thư mục `data`** và file `.env`. Cách A: xoá thư mục `dist` cũ, rồi chạy `npm ci`, `npm run build`, `npm run local`. Cách B: đẩy mã lên GitHub, Render tự dựng lại. Cách C: `docker compose up -d --build`.

Khi khởi động, website tự chạy các file mới trong `server/migrations`, mỗi file một lần, trong một giao dịch. **Không sửa file migration đã chạy**; muốn đổi cấu trúc database thì thêm file mới `002_...sql`.

## Sao lưu và khôi phục

- **Thủ công**: Settings → Tải bản sao lưu. File `.zip` gồm mọi bảng và mọi tài liệu.
- **Tự động**: với `STORAGE_DRIVER=local`, mỗi ngày một bản trong `data/backups`, giữ 14 bản gần nhất. Bản này nằm cùng máy, nên vẫn cần chép ra nơi khác định kỳ. Cách B **không** có sao lưu tự động dài ngày; hãy tải thủ công mỗi tuần.
- **Khôi phục** (chạy trên máy có mã nguồn và đặt `DATABASE_URL` trong `.env`):

      npm run restore -- duong-dan/tel-backup.zip

  Lệnh từ chối ghi đè nếu database đang có dữ liệu. Thêm `--force` để thay toàn bộ. Đặt `STORAGE_DRIVER` giống nơi đang chạy website trước khi khôi phục. Bản sao lưu dùng được giữa ba cách triển khai.

## Mất mật khẩu giáo viên

Dùng mã khôi phục ở màn hình đăng nhập. Nếu mất cả mã, chạy `npm run reset-teacher` với đúng `DATABASE_URL`, lệnh in ra mật khẩu tạm.

## Kiểm thử

    npm run typecheck
    npm test              # bộ nhận diện đề và API, chạy với PostgreSQL thật
    npm run build && npm run test:e2e   # trình duyệt thật, cần Chrome

Xem nhanh kết quả nhận diện một file Word: `npx tsx scripts/dump-exam.mts duong-dan/de.docx`.

## Cấu trúc mã nguồn

| Thư mục | Nội dung |
| --- | --- |
| `server/migrations` | Lược đồ PostgreSQL |
| `server/src/exam-import/docx.ts` | Đọc file .docx: chữ, định dạng, đánh số tự động, bảng, ảnh |
| `server/src/exam-import/parser.ts` | Nhận diện phần, câu hỏi, phương án, Reading, đáp án |
| `server/src/grading.ts` | Chấm điểm, chấm lại, tự nộp khi hết giờ |
| `server/src/routes` | API theo từng nhóm chức năng |
| `server/src/backup.ts` | Sao lưu và khôi phục |
| `web/src` | Giao diện React; `brand.tsx` chứa logo và Lumi |
| `scripts/draw-scene.py` | Vẽ lại khu rừng `web/public/scene.svg` |
| `tests` | Kiểm thử và bộ đề Word mẫu |

## Bảo mật

- Mật khẩu băm bằng scrypt kèm muối riêng. Phiên đăng nhập là cookie HttpOnly, database chỉ giữ mã băm của phiên.
- Mọi API kiểm tra quyền ở máy chủ. Đáp án không được gửi về trình duyệt học sinh khi đang làm bài.
- Đề Word gốc chỉ giáo viên tải được. Tài liệu kiểm tra quyền ở mỗi lần tải.
- Sai mật khẩu 8 lần trong 10 phút thì tạm khoá theo cặp địa chỉ mạng và tài khoản.
- Cập nhật thư viện: `npm audit` và `npm update` vài tháng một lần, rồi chạy lại kiểm thử.

## Giới hạn hiện tại

- Một tài khoản giáo viên cho mỗi website.
- Chạy một tiến trình máy chủ. Muốn chạy nhiều bản song song cần chuyển bộ đếm đăng nhập sai sang database.
- Không gửi email. Học sinh quên mật khẩu thì giáo viên cấp lại.
