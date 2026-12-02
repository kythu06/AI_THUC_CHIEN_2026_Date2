# RoomBook MVP — Tài liệu thiết kế tổng thể

**Ngày:** 02/12/2026  
**Phạm vi:** Dự án MVP đầy đủ (7 module)  
**Trạng thái:** Bản nháp chờ rà soát & khách hàng duyệt (chưa viết code)

---

## 1. Mục tiêu và lý do (Intent & Why)

RoomBook hiện mới là bản starter React + TypeScript + Vite ([src/App.tsx](../../../src/App.tsx), [src/data.ts](../../../src/data.ts)) với giao diện giới thiệu và lịch mẫu cố định ngày `02/12/2026` khung `08:00–12:00` cho 3 phòng (`Phòng A`, `Phòng B`, `Phòng C`). Chưa có đăng nhập, API, database hay lưu trữ thật.

Mục tiêu của MVP là biến RoomBook thành ứng dụng đặt phòng học/họp chạy thật cho tình huống sử dụng bình thường lẫn quản trị (`User` và `Admin`), **giữ nguyên ngôn ngữ và bố cục UI hiện tại**, đảm bảo dữ liệu bền vững, chống trùng lịch tuyệt đối khi đặt đồng thời, phân quyền chặt chẽ ở server và triển khai công khai trên cloud để nghiệm thu đầy đủ.

## 2. Goals, Non-goals và Anti-goals

### Goals (Mục tiêu phải đạt)
1. **Auth:** Đăng ký và đăng nhập bằng Email + Mật khẩu; xác thực danh tính và vai trò (`user` / `admin`) ở server/database.
2. **Xem lịch:** Hiển thị lịch thực tế theo ngày (múi giờ `Asia/Ho_Chi_Minh`), khung giờ tròn `07:00–21:00`, lọc theo phòng và tìm kiếm.
3. **Đặt phòng trống:** Người dùng đã đăng nhập đặt phòng đang hoạt động theo đơn vị **1 giờ** (đặt 1 giờ hoặc nhiều giờ liên tiếp, tối thiểu 1 giờ) kèm mục đích sử dụng; đặt xong xác nhận ngay (`active`).
4. **Chống trùng:** Áp dụng khoảng nửa mở `[start_at, end_at)`; cho phép lịch liền kề (`09:00–10:00` và `10:00–11:00`); chặn trùng một phần, trùng hoàn toàn, bao chứa và 2 yêu cầu đồng thời tại tầng database (`409 Conflict`).
5. **Lịch của tôi:** Người dùng xem lại các lịch sắp tới (`active`) và lịch sử (`cancelled` / đã qua).
6. **Hủy và quyền sở hữu:** `User` chỉ hủy được lịch `active` của chính mình trước giờ bắt đầu (hủy bằng đổi trạng thái `cancelled`, cho phép đặt lại khung giờ đó). `Admin` hủy được mọi lịch `active` (tùy chọn kèm lý do) và quản lý phòng (thêm, sửa, tạm khóa/mở khóa). Cố tình hủy lịch người khác bị từ chối `403 Forbidden`.
7. **Nghiệm thu và Deploy:** Deploy Frontend (Vercel) + Backend/DB/Auth (Supabase Cloud) có URL công khai, kèm bộ kiểm thử/bằng chứng nghiệm thu theo các ca thực tế và công việc chia tách rõ ràng để theo dõi trên/ngoài GitHub.

### Non-goals (Ngoài phạm vi MVP)
- Luồng duyệt yêu cầu đặt phòng (`pending` → `approved` / `rejected`).
- Đặt khung giờ lẻ 30 phút (ví dụ `09:30–10:30`).
- Giới hạn phạt/khóa hủy sát giờ (ví dụ cấm hủy trước 60 phút).
- Đăng nhập OAuth (Google/GitHub) trong giai đoạn MVP.
- Đặt lịch lặp định kỳ, thanh toán, gửi email/SMS nhắc lịch, check-in QR tại phòng.

### Anti-goals (Điều bị coi là thất bại dù app chạy được)
- Phá vỡ hoặc thiết kế lại hoàn toàn giao diện starter hiện có.
- Tin `userId` hoặc `role` gửi từ client để phân quyền hủy/admin.
- Chỉ kiểm tra trùng giờ ở React state/UI dẫn đến 2 request đồng thời vẫn ghi đè hoặc tạo 2 lịch trùng nhau trong database.
- Xóa cứng bản ghi khi hủy làm mất dấu vết đối soát, hoặc giữ lịch `cancelled` vẫn chiếm phòng.

## 3. Ràng buộc (Constraints)

- **Giữ UI hiện có:** Tái sử dụng tối đa cấu trúc `rb-header`, `rb-toolbar`, `rb-table-card`, `rb-panel-grid` và phong cách thiết kế trong [src/App.tsx](../../../src/App.tsx) và [src/App.css](../../../src/App.css).
- **Chưa viết code trong giai đoạn brainstorming:** Chỉ chốt thiết kế và danh sách công việc (backlog/GitHub issues) trước khi lập kế hoạch triển khai.
- **Múi giờ & thời gian:** Toàn bộ quy tắc nghiệp vụ tính theo `Asia/Ho_Chi_Minh` (`UTC+7`); lưu `timestamptz` trong PostgreSQL.
- **Bảo mật cấu hình:** Không commit token, service-role key hay mật khẩu Admin vào mã nguồn hoặc file công khai.

---

## 4. Các phương án kiến trúc đã cân nhắc (Approaches)

| Phương án | Mô tả tóm tắt | Được / Mất | Trạng thái |
|---|---|---|---|
| **Phương án 1: React (Vercel) + Supabase (Auth + PostgreSQL RPC/Constraint)** | Giữ React/Vite trên Vercel; dùng Supabase Auth (Email/Password), PostgreSQL `EXCLUDE USING gist` chống trùng `[start_at, end_at)` ở tầng DB, RLS + RPC kiểm tra quyền `user`/`admin`. | **Được:** Khớp tài liệu Supabase của lớp; không phải nuôi server Node riêng (không cold-start); Postgres `EXCLUDE` chặn race condition đồng thời chuẩn mực; deploy nhanh. **Mất:** Cần ánh xạ mã lỗi Postgres/RPC sang `403`/`409` rõ ràng khi kiểm thử HTTP. | **ĐÃ CHỌN** |
| **Phương án 2: React (Vercel) + Node.js/TypeScript API + PostgreSQL** | Viết thêm server Express/Fastify riêng deploy trên Render/Railway nối Postgres. | **Được:** Kiểm soát trực tiếp HTTP status `401`/`403`/`409` bằng TypeScript. **Mất:** Tốn công vận hành 2 dịch vụ riêng, dính cold-start ở gói miễn phí. | Đã loại |
| **Phương án 3: React + Firebase (Auth + Firestore + Cloud Functions)** | Lưu phòng và lịch trên Firestore, dùng Cloud Functions để kiểm tra trùng giờ. | **Được:** Cùng hệ sinh thái Google/Firebase. **Mất:** NoSQL không tự nhiên cho truy vấn giao khoảng thời gian `[start, end)`; Cloud Functions thường yêu cầu gói Blaze trả phí khi deploy. | Đã loại |

**Lý do chọn Phương án 1:** Đáp ứng chắc chắn nhất yêu cầu **chống trùng đồng thời** ở tầng dữ liệu bằng `EXCLUDE USING gist`, triển khai cloud gọn nhất với chi phí 0đ ở mức MVP, và không cần bảo trì thêm backend server riêng.

---

## 5. Thiết kế chi tiết các module đã chốt

### 5.1. Auth & Vai trò (`auth`)
- **Xác thực:** Sử dụng **Supabase Auth** với `Email + Mật khẩu`.
- **Đăng ký & Vai trò:** Người dùng tự đăng ký tài khoản mới và tự động nhận `role = 'user'` trong bảng `public.profiles` (tạo qua database trigger trên `auth.users`).
- **Tài khoản Admin:** Chỉ được gán `role = 'admin'` trực tiếp trong database (seed/migration hoặc SQL quản trị). RLS chặn tuyệt đối user tự sửa cột `role` của chính mình.
- **Tích hợp UI hiện tại:**
  - Nút avatar `RB` trên header hiện trạng thái đăng nhập (mở modal `Đăng nhập / Đăng ký` nếu chưa đăng nhập; hiện menu tài khoản, badge `Admin` nếu là admin, và nút `Đăng xuất` nếu đã đăng nhập).
  - Nếu chưa đăng nhập mà bấm `Đặt phòng ngay` hoặc bấm vào ô trống để đặt → mở modal đăng nhập trước, đăng nhập xong giữ nguyên ngữ cảnh quay lại đặt phòng.

### 5.2. Dữ liệu & Mô hình bảng (PostgreSQL / Supabase)
1. **`profiles`**
   - `id uuid PRIMARY KEY REFERENCES auth.users(id)`
   - `email text NOT NULL`
   - `display_name text` *(quyết định đề xuất bởi kiến trúc sư: lấy mặc định từ phần trước `@` của email nếu người dùng chưa nhập tên hiển thị)*
   - `role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin'))`
   - `created_at timestamptz NOT NULL DEFAULT now()`

2. **`rooms`**
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()` (hoặc `slug/code` duy nhất + seed sẵn 3 phòng `Phòng A` 6 chỗ Tầng 2, `Phòng B` 10 chỗ Tầng 2, `Phòng C` 4 chỗ Tầng 3 từ [src/data.ts](../../../src/data.ts))
   - `name text NOT NULL UNIQUE`
   - `capacity integer NOT NULL CHECK (capacity > 0)`
   - `location text NOT NULL`
   - `is_active boolean NOT NULL DEFAULT true` (Admin có thể tạm khóa `false` để bảo trì)
   - `created_at timestamptz NOT NULL DEFAULT now()`

3. **`bookings`**
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `room_id uuid NOT NULL REFERENCES rooms(id)`
   - `user_id uuid NOT NULL REFERENCES profiles(id)`
   - `title text NOT NULL` (mục đích sử dụng, không rỗng sau `trim()`)
   - `start_at timestamptz NOT NULL`
   - `end_at timestamptz NOT NULL`
   - `status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled'))`
   - `cancelled_by uuid REFERENCES profiles(id)`
   - `cancelled_at timestamptz`
   - `cancel_reason text` *(tùy chọn, dùng khi Admin hủy hoặc ghi chú hủy)*
   - `created_at timestamptz NOT NULL DEFAULT now()`
   - **Ràng buộc dữ liệu:**
     - `CHECK (end_at > start_at)`
     - `CHECK` giờ bắt đầu/kết thúc theo giờ tròn từ `07:00` đến `21:00` theo `Asia/Ho_Chi_Minh` và thuộc cùng một ngày dương lịch *(quyết định đề xuất để giữ khớp bảng lịch theo ngày 07:00–21:00)*.
     - **Chống trùng cốt lõi:**
       `EXCLUDE USING gist (room_id WITH =, tstzrange(start_at, end_at, '[)') WITH &&) WHERE (status = 'active')`

### 5.3. Xem lịch & Đặt phòng trống & Chống trùng
- **Xem lịch (`Lịch phòng`):**
  - Giữ nguyên cấu trúc `rb-toolbar` và `rb-table-card` trong [src/App.tsx](../../../src/App.tsx).
  - Thêm bộ chọn **Ngày** trên toolbar (mặc định là ngày hôm nay theo `Asia/Ho_Chi_Minh`). *(Quyết định đề xuất: cho phép xem lại lịch quá khứ ở chế độ chỉ đọc, không cho đặt mới vào quá khứ.)*
  - Giữ chip lọc phòng (`Tất cả phòng` + danh sách phòng từ DB) và thanh tìm kiếm phòng trên header.
  - Mở rộng cột giờ trong bảng từ `08:00–12:00` thành **14 khung giờ tròn mỗi ngày (`07:00` đến `20:00`, tương ứng `07:00–08:00` tới `20:00–21:00`)**.
  - Các phòng bị Admin khóa (`is_active = false`) hiển thị nhãn `Đang bảo trì / Tạm khóa` và không cho đặt mới.
  - Khách chưa đăng nhập vẫn xem được lịch trống/bận tổng quan; **chỉ hiển thị tên/email người đặt cho `Admin` (hoặc chính chủ lịch)** để bảo vệ quyền riêng tư *(quyết định đề xuất)*.
- **Đặt phòng trống:**
  - Người dùng bấm vào ô trống `—` trong bảng (tự điền sẵn phòng, ngày, giờ bắt đầu = ô đã bấm, giờ kết thúc = +1h) hoặc bấm `Đặt phòng ngay` để mở form/modal đặt phòng.
  - Cho phép chọn giờ kết thúc lớn hơn giờ bắt đầu theo bội số **1 giờ** (tối đa tới `21:00` cùng ngày). Một lịch nhiều giờ (ví dụ `09:00–11:00`) hiển thị phủ qua các ô `09:00` và `10:00` tương ứng trên bảng.
  - Kiểm tra hợp lệ ở cả UI lẫn server:
    - Chưa đăng nhập → từ chối (`401`).
    - Phòng không tồn tại hoặc `is_active = false` → từ chối (`400` / `409`).
    - `start_at < now()` (giờ đã trôi qua theo `Asia/Ho_Chi_Minh`) → từ chối (`400`).
    - `title` rỗng hoặc `end_at <= start_at` hoặc không đúng giờ tròn `07:00–21:00` → từ chối (`400`).
- **Chống trùng & Đồng thời:**
  - Thực thi qua ràng buộc `EXCLUDE USING gist` trên PostgreSQL cho mọi bản ghi `status = 'active'`.
  - Hai lịch liền kề (`09:00–10:00` và `10:00–11:00`) thỏa mãn `[start_at, end_at)` nên được lưu bình thường.
  - Hai yêu cầu đặt cùng phòng, giao khoảng thời gian gửi đồng thời: database chỉ cho phép **tối đa 1 giao dịch commit**, giao dịch còn lại nhận lỗi xung đột (`409 Conflict`) và không làm thay đổi dữ liệu.

### 5.4. Lịch của tôi, Hủy và Quyền sở hữu & Quản trị phòng
- **Lịch của tôi:**
  - Thêm mục điều hướng `Lịch của tôi` trên header (cùng phong cách `rb-nav-link`, chỉ hiện hoặc yêu cầu đăng nhập khi mở).
  - Chia 2 nhóm rõ ràng: **Lịch sắp tới** (`status = 'active'` và `end_at > now()`) và **Lịch sử** (`status = 'cancelled'` hoặc `end_at <= now()`).
  - Với lịch bị Admin hủy hộ, hiển thị rõ trạng thái `Đã hủy bởi Admin` (kèm `cancel_reason` nếu có).
- **Hủy & Quyền sở hữu:**
  - `User` chỉ hủy được lịch của mình (`user_id = auth.uid()`) khi `status = 'active'` và `start_at > now()`.
  - `Admin` hủy được bất kỳ lịch `active` nào (của mình hoặc của user khác, kèm `cancel_reason` tùy chọn) miễn lịch chưa kết thúc hoặc chưa hủy.
  - Nếu người không phải chủ lịch và không phải `admin` gọi trực tiếp API hủy → server từ chối **`403 Forbidden`**, dữ liệu không đổi.
  - Khi hủy thành công: cập nhật `status = 'cancelled'`, ghi `cancelled_by` và `cancelled_at`. Vì điều kiện `EXCLUDE` chỉ áp dụng với `status = 'active'`, khung giờ đó lập tức trống để đặt lại.
- **Quản lý phòng (Admin):**
  - Khi đăng nhập bằng `Admin`, trên `rb-toolbar` của màn `Lịch phòng` hiện nút `Quản lý phòng` mở modal/drawer thêm phòng mới, sửa tên/sức chứa/vị trí, hoặc bật/tắt `is_active`.
  - *(Quyết định đề xuất)* Khi Admin tạm khóa phòng (`is_active = false`), các lịch `active` đã đặt trước đó vẫn giữ nguyên hiển thị để Admin chủ động liên hệ/hủy nếu cần, không tự động xóa hàng loạt âm thầm.

### 5.5. Nghiệm thu & Deploy & Quản lý công việc
- **Deploy:**
  - Supabase Cloud: chạy SQL migrations (`supabase/migrations/`), bật RLS, seed 3 phòng mặc định và tạo tài khoản test (`User A`, `User B`, `Admin`).
  - Vercel: kết nối repo GitHub, cấu hình biến môi trường `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY`, deploy bản production công khai.
- **Nghiệm thu (Verification):**
  - Kiểm tra build (`npm run lint`, `npm run build`).
  - Kiểm tra nghiệm thu tự động + thực tế trên môi trường deploy đối chiếu [docs/05-verification-checklist.md](../../05-verification-checklist.md) (điều chỉnh ca test trùng giờ theo đơn vị 1 giờ của MVP: `09:00–11:00` vs `10:00–12:00` bị chặn `409`, `09:00–10:00` vs `10:00–11:00` hợp lệ, reload giữ dữ liệu, hủy lịch người khác bị `403`, Admin hủy hộ & khóa phòng, 2 request đồng thời chỉ 1 thành công, hủy xong đặt lại được).
- **Quản lý công việc:**
  - Tách danh sách công việc theo 7 module với tiêu chí nghiệm thu (AC) cụ thể cho từng task để theo dõi trên/ngoài GitHub.

---

## 6. Những phần để lại cho người lập kế hoạch / triển khai (Left to the Builder)

- Cấu trúc chi tiết các component/hook React mới (modal Auth, modal Đặt phòng, panel Lịch của tôi, modal Quản lý phòng) sao cho dùng lại tối đa CSS class `rb-*` trong [src/App.css](../../../src/App.css).
- Cơ chế ánh xạ mã lỗi HTTP chính xác (`401`, `403`, `409`, `400`) giữa client và Supabase (dùng Supabase Edge Function mỏng cho các thao tác mutate, hoặc PostgREST RPC với mã lỗi chuẩn hóa đã kiểm chứng status code).
- Thiết lập công cụ kiểm thử tự động (integration test gọi Supabase API/RPC cho concurrency, 403, 409 và E2E/smoke check sau deploy).
- Cấu trúc chi tiết file `supabase/migrations/` và cấu hình `vercel.json` (nếu cần SPA fallback).
