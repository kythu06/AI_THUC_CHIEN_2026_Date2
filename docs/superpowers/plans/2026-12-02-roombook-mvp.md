# RoomBook MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Triển khai trọn bộ 7 module RoomBook MVP (`auth`, `xem lịch`, `đặt phòng trống`, `chống trùng`, `lịch của tôi`, `hủy và quyền sở hữu`, `nghiệm thu và deploy`) trên nền React/Vite hiện có kết hợp Supabase Cloud và Vercel.

**Architecture:** Tái sử dụng giao diện và CSS `rb-*` trong [src/App.tsx](../../../src/App.tsx) và [src/App.css](../../../src/App.css), thay thế dữ liệu tĩnh bằng Supabase Auth (Email/Mật khẩu) và PostgreSQL (bảng `profiles`, `rooms`, `bookings`). Nghiệp vụ ghi và kiểm tra quyền/chống trùng chạy ở server thông qua PostgreSQL `EXCLUDE USING gist` trên `tstzrange(start_at, end_at, '[)')` + SQL RPC được bọc bởi Supabase Edge Functions để trả mã HTTP tường minh (`401`, `403`, `409`, `400`), không dùng `localStorage` giả lập persistence.

**Tech Stack:** React 19, TypeScript 7, Vite 8, GSAP ScrollTrigger, `@supabase/supabase-js`, Supabase (Auth, PostgreSQL + `btree_gist`, RLS, Edge Functions/Deno), Vercel Hosting, Vitest + Testing Library.

**Spec:** [2026-12-02-roombook-mvp-design.md](../specs/2026-12-02-roombook-mvp-design.md)

---

## Global Constraints

- Tái sử dụng bố cục và hệ class `rb-*` hiện có trong [src/App.tsx](../../../src/App.tsx) và [src/App.css](../../../src/App.css); không thiết kế lại landing page.
- Không dùng dữ liệu mẫu hoặc `localStorage`/`sessionStorage` để thay thế persistence thật từ PostgreSQL.
- Toàn bộ thời gian hiển thị và kiểm tra hợp lệ dùng múi giờ `Asia/Ho_Chi_Minh` (`UTC+7`), khung giờ tròn từ `07:00` đến `21:00`, đơn vị tối thiểu `1 giờ`, cùng ngày dương lịch.
- Chống trùng dùng khoảng nửa mở `[start_at, end_at)` cho bản ghi `status = 'active'`; liền kề được phép, trùng/bao chứa/đồng thời bị từ chối `409 Conflict` ở tầng DB.
- Không tin `userId` hoặc `role` gửi từ trình duyệt; danh tính lấy từ JWT đã xác thực và `role` lấy từ `public.profiles`.
- Hủy lịch là soft-delete (`status = 'cancelled'`, lưu `cancelled_by`, `cancelled_at`, `cancel_reason`), không xóa cứng; khung đã hủy đặt lại được.
- Không commit secret, service-role key, hay mật khẩu admin vào repo.
- Chỉ chuyển sang viết code sau khi khách hàng duyệt plan và chốt các quyết định còn thiếu; chưa tạo GitHub issues khi chưa có yêu cầu/quyền ghi.

---

## Review Focus

1. **Biên múi giờ `Asia/Ho_Chi_Minh` quanh `20:00–21:00` và nửa đêm (`23:30 UTC+7`):** Đặt khung `20:00–21:00` không được quy đổi nhầm sang ngày hôm sau theo UTC làm fail check cùng ngày; kiểm tra trong `tests/time.test.ts` (Task `RB-T3`).
2. **Token hết hạn ngay trước khi bấm đặt/hủy (`401`):** Client gửi request với session hết hạn/không hợp lệ phải nhận `401`, không ghi vào DB và mở lại modal đăng nhập mà không báo thành công giả; kiểm tra trong `tests/supabase-rules.integration.test.ts` và `tests/ui-flow.test.tsx` (Task `RB-T4`).
3. **Đặt lại đúng khung giờ vừa bị hủy (`cancelled` → `active`):** Tạo mới đúng phòng/ngày/giờ sau khi User hoặc Admin hủy phải thành công `201`, chứng minh `EXCLUDE` chỉ áp dụng `WHERE (status = 'active')`; kiểm tra trong `tests/supabase-rules.integration.test.ts` (Task `RB-T5`).
4. **Admin khóa phòng trong lúc User đang mở form đặt phòng đó:** Request đặt phòng vào phòng có `is_active = false` phải bị server từ chối (`409 Conflict`), dữ liệu không đổi, UI thông báo phòng tạm khóa; kiểm tra trong `tests/supabase-rules.integration.test.ts` (Task `RB-T5`).
5. **Hai request đặt trùng gửi đồng thời (`Promise.all`):** Bắn 2 yêu cầu song song vào cùng phòng và khoảng giờ giao nhau phải cho kết quả chính xác 1 bản ghi `201` và 1 lỗi `409 Conflict`, tổng bản ghi `active` = `1`; kiểm tra trong `tests/supabase-rules.integration.test.ts` (Task `RB-T4`).

---

## Quyền dịch vụ ngoài cần chuẩn bị (External Permissions)

| Dịch vụ | Quyền / Tài nguyên cần có | Dùng ở Task | Ghi chú bảo mật |
|---|---|---|---|
| **Supabase Cloud** | Tài khoản đã vào Organization/Project nhóm, `PROJECT_REF`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (chỉ dùng cho script test/seed ở local, không đưa vào frontend), quyền chạy migration SQL & deploy Edge Functions (`supabase login` / Dashboard SQL Editor). | `RB-T1` → `RB-T6` | Không commit `.env` hay `SERVICE_ROLE_KEY`. Nếu dùng Supabase MCP, phải cấu hình `PROJECT_REF` đúng project nhóm. |
| **Vercel** | Tài khoản Vercel có quyền import GitHub repo, cấu hình Environment Variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) và trigger production deploy. | `RB-T6` | Chỉ cấp biến `VITE_*` công khai cho client. |
| **GitHub** *(khi chuyển sang tạo issue)* | Tài khoản có quyền Write/Issues/Projects trên repo nhóm; nếu dùng GitHub MCP để tự động tạo task, cần bỏ `X-MCP-Readonly: "true"` và cấp token/OAuth có scope `public_repo`/`repo` + `project`. | Sau khi review plan | Hiện GitHub MCP trong cấu hình máy đang ở chế độ chỉ đọc. |

---

## Những quyết định còn thiếu (Unresolved Decisions & Temporary Defaults)

Ba câu hỏi từ vòng rà soát thiết kế chưa được khách hàng chốt dứt điểm. Kế hoạch đang ghi **mặc định tạm áp dụng** để giữ thiết kế thống nhất; nếu bạn chọn phương án khác trước khi code, chỉ cần cập nhật đúng task tương ứng:

1. **Xác nhận email khi tự đăng ký (Supabase Auth `Confirm email`)** — *Mặc định tạm áp dụng:* **Tắt (`Auto-confirm`)** để người dùng đăng ký xong có session đặt phòng ngay và tránh giới hạn ~2–4 email/giờ của SMTP mặc định. *Nếu bật:* Task `RB-T2` phải thêm trạng thái UI chờ xác minh email và cấu hình Redirect URL trên Supabase Auth.
2. **Hiển thị `bookings.title` (mục đích đặt phòng) trên bảng `Lịch phòng` chung** — *Mặc định tạm áp dụng:* **Hiển thị `title` công khai** (giống UI mẫu hiện tại), chỉ ẩn tên/email người đặt với khách và user khác. *Nếu muốn ẩn cả `title`:* Task `RB-T3` sửa SQL projection của RPC `get_public_schedule` trả `"Đã đặt"` khi `auth.uid() <> user_id` và không phải `admin`.
3. **Vị trí tab `Lộ trình` & menu mobile (`<= 1024px`)** — *Mặc định tạm áp dụng:* **Giữ tab `Lộ trình` ở Footer + thêm `Lịch của tôi` trên Header**, đồng thời thêm menu gọn trên mobile để không mất điều hướng khi `.rb-nav` ẩn ở `<= 1024px`. *Nếu muốn giữ nguyên `Lộ trình` trên Header cạnh `Lịch của tôi`:* điều chỉnh danh sách link trong Task `RB-T3`/`RB-T5`.
4. **Nơi lưu công việc chính thức sau khi duyệt plan:** Cần xác nhận xuất **GitHub Issues/Project** (sau khi mở quyền ghi) hay giữ **backlog Markdown ngoài GitHub**.

---

## Kiến trúc file dự kiến (File Structure)

- **Database & Edge Functions:**
  - `supabase/migrations/001_roombook_schema.sql` — Extension `btree_gist`, bảng `profiles`, `rooms`, `bookings`, ràng buộc `EXCLUDE USING gist`, trigger tạo profile, RLS policies, hàm SQL `get_public_schedule`, `create_booking_atomic`, `cancel_booking_atomic`, `admin_upsert_room`, seed 3 phòng (`Phòng A`, `Phòng B`, `Phòng C`).
  - `supabase/functions/_shared/http.ts` — Helper CORS, parse JWT user, trả JSON kèm HTTP status chuẩn (`200`, `201`, `400`, `401`, `403`, `409`).
  - `supabase/functions/create-booking/index.ts` — Endpoint nhận đặt phòng, gọi `create_booking_atomic` và map lỗi sang `400`/`401`/`409`.
  - `supabase/functions/cancel-booking/index.ts` — Endpoint hủy phòng, gọi `cancel_booking_atomic` và map lỗi quyền/trạng thái sang `400`/`401`/`403`/`404`.
  - `supabase/functions/admin-rooms/index.ts` — Endpoint cho Admin thêm/sửa/khóa phòng, map lỗi sang `400`/`401`/`403`/`409`.
- **Frontend (`src/`):**
  - `src/types/roombook.ts` — Kiểu dữ liệu `Room`, `PublicScheduleSlot`, `MyBooking`, `UserProfile`, `RoomBookError`.
  - `src/lib/supabase.ts` — Khởi tạo Supabase client từ `import.meta.env`, throw lỗi rõ ràng nếu thiếu env.
  - `src/lib/time.ts` — Xử lý ngày/giờ tròn `07:00–21:00` theo `Asia/Ho_Chi_Minh`.
  - `src/services/roombookApi.ts` — Layer gọi Supabase Auth, `get_public_schedule`, `my_bookings`, `create-booking`, `cancel-booking`, `admin-rooms`.
  - `src/components/AuthModal.tsx` — Modal đăng nhập / đăng ký Email + Mật khẩu.
  - `src/components/BookingModal.tsx` — Modal chọn phòng, ngày, giờ bắt đầu/kết thúc (bước 1h), mục đích.
  - `src/components/MyBookingsPanel.tsx` — Màn `Lịch của tôi` (Sắp tới + Lịch sử `cancelled`/đã qua).
  - `src/components/AdminRoomsModal.tsx` — Modal Admin thêm/sửa/khóa mở phòng.
  - `src/App.tsx`, `src/App.css`, `src/data.ts` — Gắn dữ liệu thật và các module trên vào khung UI starter hiện có.
- **Kiểm thử, Cấu hình & Bằng chứng:**
  - `.env.example`, `vercel.json`, `vitest.config.ts`
  - `tests/time.test.ts`, `tests/supabase-rules.integration.test.ts`, `tests/ui-flow.test.tsx`
  - `docs/superpowers/evidence/roombook-mvp-evidence.md`

---

## Chi tiết từng Task

### Task 1 (`RB-T1`): Nền tảng Supabase Cloud, Schema CSDL & Smoke Test đọc phòng thật

- **ID:** `RB-T1`
- **Mục tiêu:** Thiết lập kết nối Supabase Cloud thật, triển khai schema PostgreSQL (`profiles`, `rooms`, `bookings` kèm `EXCLUDE USING gist`), seed 3 phòng mẫu từ starter vào DB thật và xác minh ứng dụng đọc được dữ liệu thật mà không dùng `localStorage` hay hằng số giả.
- **AC:**
  - `AC-T1.1`: Database trên Supabase Cloud có đủ 3 bảng `profiles`, `rooms`, `bookings`, extension `btree_gist`, ràng buộc `EXCLUDE USING gist` trên `bookings` cho `status = 'active'`, và 3 bản ghi phòng (`Phòng A` 6 chỗ Tầng 2, `Phòng B` 10 chỗ Tầng 2, `Phòng C` 4 chỗ Tầng 3).
  - `AC-T1.2`: Frontend có `getSupabaseClient()` kết nối trực tiếp tới `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY`, ném lỗi tường minh khi thiếu biến môi trường và không fallback sang `localStorage`.
  - `AC-T1.3`: Hàm `fetchRooms()` trả về danh sách `Room[]` lấy trực tiếp từ bảng `public.rooms` trên Supabase Cloud; khi thêm/sửa trên DB và chạy lại, kết quả thay đổi theo DB.
- **Input / Output:**
  - *Input:* Biến môi trường `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`; SQL migration `001_roombook_schema.sql`.
  - *Output:*
    - Schema Postgres hoạt động trên Supabase Cloud.
    - `src/types/roombook.ts`: export `UserRole`, `UserProfile`, `Room`, `BookingStatus`, `PublicScheduleSlot`, `MyBooking`, `ApiErrorPayload`.
    - `src/lib/supabase.ts`: export `getSupabaseClient(): SupabaseClient`.
    - `src/services/roombookApi.ts`: export `fetchRooms(): Promise<Room[]>`.
- **File dự kiến:**
  - Create: `.env.example`, `vitest.config.ts`, `supabase/migrations/001_roombook_schema.sql`, `src/types/roombook.ts`, `src/lib/supabase.ts`, `src/services/roombookApi.ts`, `tests/supabase-rules.integration.test.ts`
  - Modify: `package.json` (thêm `@supabase/supabase-js`, `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`)
- **Phụ thuộc:** Cần Supabase Cloud Project đã tạo (`PROJECT_REF`, keys) và quyền chạy SQL migration lên Supabase.

- [ ] **Step 1: Khai báo dependencies và cấu hình Vitest + `.env.example`**
  - Cập nhật `package.json` thêm `@supabase/supabase-js` và devDependencies test (`vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`); tạo `.env.example` chứa `VITE_SUPABASE_URL=` và `VITE_SUPABASE_ANON_KEY=`.
- [ ] **Step 2: Viết SQL schema `supabase/migrations/001_roombook_schema.sql`**
  - Định nghĩa `CREATE EXTENSION IF NOT EXISTS btree_gist;`, 3 bảng `profiles`, `rooms`, `bookings` (đúng constraint `CHECK (end_at > start_at)` và `EXCLUDE USING gist (room_id WITH =, tstzrange(start_at, end_at, '[)') WITH &&) WHERE (status = 'active')`), RLS bật trên cả 3 bảng, policy đọc `rooms` công khai, và seed `Phòng A`, `Phòng B`, `Phòng C`.
- [ ] **Step 3: Viết test thất bại trước cho kết nối & đọc `rooms` thật**

```ts
// tests/supabase-rules.integration.test.ts
it("RB-T1: fetchRooms reads seeded rooms directly from Supabase Cloud", async () => {
  const rooms = await fetchRooms();
  expect(rooms.map((r) => r.name)).toEqual(["Phòng A", "Phòng B", "Phòng C"]);
});
```

- [ ] **Step 4: Chạy test để xác nhận fail trước khi cài client/service**
  - Run: `npx vitest run tests/supabase-rules.integration.test.ts -t "RB-T1"`
  - Expected: FAIL (`fetchRooms` chưa được định nghĩa hoặc module chưa tồn tại).
- [ ] **Step 5: Tạo `src/types/roombook.ts`, `src/lib/supabase.ts`, implement `fetchRooms()` trong `src/services/roombookApi.ts` và đẩy migration lên Supabase Cloud**
  - `getSupabaseClient()` kiểm tra `import.meta.env.VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` (hoặc `process.env` khi chạy test Node) và throw `Error` nếu thiếu.
- [ ] **Step 6: Chạy test để xác nhận pass**
  - Run: `npx vitest run tests/supabase-rules.integration.test.ts -t "RB-T1"`
  - Expected: PASS với 3 phòng đọc từ DB thật.

- **Bằng chứng:** File SQL migration đã chạy thành công trên Supabase; output lệnh `vitest` cho `RB-T1` (PASS) hiển thị 3 phòng lấy từ Supabase Cloud.
- **Điều kiện chuyển nghiệm thu:** Test `RB-T1` pass trên DB thật, `npm run build` không lỗi TypeScript, không còn dữ liệu phòng/lịch giả lưu ở `localStorage`.

---

### Task 2 (`RB-T2`): Module `auth` — Đăng ký/Đăng nhập Email + Mật khẩu & Bảo vệ Role

- **ID:** `RB-T2`
- **Mục tiêu:** Cho phép người dùng tự đăng ký/đăng nhập bằng Email + Mật khẩu qua modal gắn vào header hiện tại của [src/App.tsx](../../../src/App.tsx); server tự gán `role = 'user'` qua trigger và chặn mọi thao tác tự nâng quyền lên `admin` từ client.
- **AC:**
  - `AC-T2.1`: Người dùng đăng ký tài khoản mới bằng Email + Mật khẩu → có `profiles` với `role = 'user'` và hiển thị trạng thái đã đăng nhập trên header (avatar/tên).
  - `AC-T2.2`: Khi reload trang, phiên đăng nhập vẫn được giữ từ Supabase Auth session hợp lệ; bấm `Đăng xuất` xóa phiên và trả giao diện về trạng thái khách.
  - `AC-T2.3`: Người dùng thường gọi trực tiếp API update `profiles.role = 'admin'` bị RLS từ chối; DB giữ nguyên `role = 'user'`.
  - `AC-T2.4`: Khi chưa đăng nhập mà bấm `Đặt phòng ngay` hoặc bấm avatar `RB`, hệ thống mở `AuthModal` (giữ nguyên bố cục header hiện có).
- **Input / Output:**
  - *Input:* `{ email: string, password: string, displayName?: string }`.
  - *Output:*
    - `src/services/roombookApi.ts`: export `signUpWithEmail(email, password, displayName?)`, `signInWithEmail(email, password)`, `signOut()`, `getCurrentProfile(): Promise<UserProfile | null>`.
    - `src/components/AuthModal.tsx`: component modal Đăng nhập / Đăng ký nhận `{ isOpen, onClose, onAuthenticated }`.
- **File dự kiến:**
  - Modify: `supabase/migrations/001_roombook_schema.sql` (trigger `handle_new_user()` + RLS `profiles`), `src/services/roombookApi.ts`, `src/App.tsx`, `src/App.css`
  - Create: `src/components/AuthModal.tsx`, `tests/ui-flow.test.tsx`
  - Modify: `tests/supabase-rules.integration.test.ts`
- **Phụ thuộc:** `RB-T1`; cần quyết định #1 (*Confirm email* tắt/bật — mặc định tạm áp dụng: **tắt**).

- [ ] **Step 1: Thêm trigger tạo profile và RLS chống tự nâng quyền trong migration SQL**
  - Trigger `AFTER INSERT ON auth.users` tạo bản ghi `public.profiles` luôn ép `role = 'user'`; RLS chỉ cho phép user đọc profile của mình (hoặc Admin đọc tất cả) và cấm client update cột `role`.
- [ ] **Step 2: Viết integration test & UI test thất bại trước cho `auth`**

```ts
// tests/supabase-rules.integration.test.ts
it("RB-T2: blocks non-admin user from escalating role in profiles", async () => {
  // Sign in as User A, attempt supabase.from("profiles").update({ role: "admin" }).eq("id", userA.id)
  // Assert error returned and getCurrentProfile().role === "user"
});
```

```tsx
// tests/ui-flow.test.tsx
it("RB-T2 UI: opens AuthModal when clicking Đặt phòng ngay while signed out", async () => {
  // Render App with signed-out state, click "Đặt phòng ngay", assert AuthModal visible
});
```

- [ ] **Step 3: Chạy test xác nhận fail**
  - Run: `npx vitest run tests/supabase-rules.integration.test.ts tests/ui-flow.test.tsx -t "RB-T2"`
  - Expected: FAIL.
- [ ] **Step 4: Cài đặt `signUpWithEmail`, `signInWithEmail`, `signOut`, `getCurrentProfile` và xây `AuthModal.tsx` gắn vào header `src/App.tsx`**
  - Dùng class `.rb-panel`, `.rb-btn`, `.rb-btn-navy` hiện có trong `src/App.css` để giữ đồng bộ UI.
- [ ] **Step 5: Chạy lại test để xác nhận pass**
  - Run: `npx vitest run tests/supabase-rules.integration.test.ts tests/ui-flow.test.tsx -t "RB-T2"`
  - Expected: PASS.

- **Bằng chứng:** Log chạy `vitest` (`RB-T2` integration + UI pass), ảnh/output profile trên DB chứng minh role mặc định `user` và response từ chối khi user thường thử đổi `role`.
- **Điều kiện chuyển nghiệm thu:** Đăng ký, đăng nhập, reload giữ phiên, đăng xuất hoạt động với Supabase Auth thật; test chặn leo thang quyền pass.

---

### Task 3 (`RB-T3`): Module `xem lịch` — Lịch phòng thật theo ngày (`07:00–21:00`, `Asia/Ho_Chi_Minh`) & Bộ lọc

- **ID:** `RB-T3`
- **Mục tiêu:** Thay thế dữ liệu mẫu cố định ngày `02/12/2026` trong [src/App.tsx](../../../src/App.tsx) bằng lịch thật đọc từ PostgreSQL theo ngày chọn (`Asia/Ho_Chi_Minh`), mở rộng bảng lưới giờ tròn `07:00–21:00`, hỗ trợ lọc phòng, tìm kiếm tại chỗ và hiển thị rõ phòng bị khóa.
- **AC:**
  - `AC-T3.1`: Hàm SQL `get_public_schedule(target_date date)` trả đúng các lịch `active` trong ngày theo múi giờ `Asia/Ho_Chi_Minh`; chỉ trả `booker_email`/`booker_name` khi caller là chính chủ lịch hoặc `admin` (ẩn thông tin cá nhân với người khác/khách).
  - `AC-T3.2`: Trên màn `Lịch phòng`, chọn ngày khác nhau hoặc bấm chip lọc phòng (`Tất cả phòng`, `Phòng A`, ...) cập nhật đúng bảng 14 cột giờ (`07:00` đến `20:00`, hiển thị cả lịch nhiều giờ liên tiếp như `09:00–11:00` phủ 2 ô); không lẫn lịch của ngày/phòng khác.
  - `AC-T3.3`: Nhập từ khóa trên thanh tìm kiếm `rb-search` lọc đúng danh sách phòng mà không đá người dùng ra khỏi màn `Lịch phòng`. Phòng `is_active = false` hiện nhãn `Tạm khóa`.
  - `AC-T3.4`: Khi `schedule` đang tải hoặc lỗi mạng, UI hiển thị rõ trạng thái loading/error/empty theo phong cách `.rb-notice` / `.rb-table-card`.
- **Input / Output:**
  - *Input:* `targetDate: string` (`YYYY-MM-DD` theo `Asia/Ho_Chi_Minh`), `roomId?: string`, `searchQuery?: string`.
  - *Output:*
    - `src/lib/time.ts`: export `HOURS_OF_DAY` (`[7..20]`), `getTodayHcmDate()`, `toHcmIsoRange(dateStr, startHour, endHour)`, `formatUtcToHcmHour(isoString)`, `isSlotInPast(dateStr, startHour, now?)`.
    - `src/services/roombookApi.ts`: export `fetchPublicSchedule(dateStr: string): Promise<PublicScheduleSlot[]>`.
- **File dự kiến:**
  - Modify: `supabase/migrations/001_roombook_schema.sql` (thêm SQL RPC `get_public_schedule(target_date date)`), `src/services/roombookApi.ts`, `src/App.tsx`, `src/App.css`, `src/data.ts`
  - Create: `src/lib/time.ts`, `tests/time.test.ts`
  - Modify: `tests/supabase-rules.integration.test.ts`, `tests/ui-flow.test.tsx`
- **Phụ thuộc:** `RB-T1`, `RB-T2`; liên quan quyết định #2 (hiển thị `title` công khai hay ẩn) và #3 (giữ/chuyển tab `Lộ trình` & nav mobile).

- [ ] **Step 1: Viết unit test thất bại trước cho `src/lib/time.ts` (gồm Review Focus #1: biên `20:00–21:00` và `23:30 UTC+7`)**

```ts
// tests/time.test.ts
it("RB-T3: converts 20:00-21:00 Asia/Ho_Chi_Minh to exact UTC timestamps without shifting date", () => {
  const { startAt, endAt } = toHcmIsoRange("2026-12-02", 20, 21);
  expect(startAt).toBe("2026-12-02T13:00:00.000Z");
  expect(endAt).toBe("2026-12-02T14:00:00.000Z");
});
```

- [ ] **Step 2: Viết integration & UI test thất bại trước cho `get_public_schedule` và lọc trên `Lịch phòng`**
  - Kiểm tra: guest đọc lịch thấy slot `active`, `bookerEmail` bị `null` với người khác nhưng hiện với chủ lịch/Admin; lọc ngày/phòng không lẫn lịch; gõ search giữ nguyên `schedule` view.
- [ ] **Step 3: Chạy test xác nhận fail**
  - Run: `npx vitest run tests/time.test.ts tests/supabase-rules.integration.test.ts tests/ui-flow.test.tsx -t "RB-T3"`
  - Expected: FAIL.
- [ ] **Step 4: Cài đặt `src/lib/time.ts`, SQL RPC `get_public_schedule`, `fetchPublicSchedule`, và cập nhật màn `Tổng quan` + `Lịch phòng` trong `src/App.tsx` / `src/App.css`**
  - Đồng bộ danh sách phòng thật từ `fetchRooms()` lên cả card nổi bật ở `Tổng quan` lẫn bảng `Lịch phòng`; thêm bộ chọn ngày và mở rộng bảng `07:00–20:00`.
- [ ] **Step 5: Chạy lại toàn bộ test của `RB-T3` để xác nhận pass**
  - Run: `npx vitest run tests/time.test.ts tests/supabase-rules.integration.test.ts tests/ui-flow.test.tsx -t "RB-T3"`
  - Expected: PASS.

- **Bằng chứng:** Output `vitest` pass cho `time.test.ts`, `supabase-rules.integration.test.ts` (`RB-T3`), `ui-flow.test.tsx` (`RB-T3`); kết quả JSON trả về từ `get_public_schedule` chứng minh ẩn danh tính người khác với guest.
- **Điều kiện chuyển nghiệm thu:** Lịch hiển thị dữ liệu thật từ DB theo ngày/phòng đúng `Asia/Ho_Chi_Minh`, tìm kiếm & lọc không rò thông tin cá nhân, loading/error/empty hoạt động đủ.

---

### Task 4 (`RB-T4`): Module `đặt phòng trống` & `chống trùng` — Tạo lịch 1h+ & Chặn xung đột/đồng thời (`409`)

- **ID:** `RB-T4`
- **Mục tiêu:** Cho phép người dùng đã đăng nhập đặt phòng trống theo đơn vị 1 giờ (1 giờ hoặc nhiều giờ liên tiếp trong `07:00–21:00`) qua `BookingModal`, và thực thi chống trùng `[start_at, end_at)` + chống race condition tại tầng DB + Edge Function.
- **AC:**
  - `AC-T4.1`: Đặt lịch hợp lệ (`Phòng A`, `09:00–11:00`, mục đích không rỗng) trả `201`, lưu đúng `room_id`, `user_id` lấy từ JWT (không nhận từ body), `start_at`, `end_at`, `status = 'active'`; reload trang vẫn hiển thị ở cả 2 ô `09:00` và `10:00`.
  - `AC-T4.2`: Đặt liền kề (`11:00–12:00` ngay sau `09:00–11:00` cùng phòng) được phép (`201`).
  - `AC-T4.3`: Đặt giao nhau (`10:00–12:00`), trùng hoàn toàn (`09:00–11:00`), hoặc bao chứa (`08:00–12:00`) cùng phòng bị server từ chối **`409 Conflict`**, dữ liệu DB không đổi; đặt khác phòng cùng giờ được phép (`201`).
  - `AC-T4.4`: Hai request đặt trùng gửi đồng thời (`Promise.all`) → chính xác 1 request trả `201`, 1 request trả `409`, tổng số lịch `active` trùng khung đó trong DB = `1`.
  - `AC-T4.5`: Chưa đăng nhập/token hết hạn bị trả `401`; dữ liệu sai (`start >= end`, mục đích rỗng, giờ quá khứ, ngoài `07:00–21:00`) bị server trả `400` và UI giải thích rõ bằng thông báo lỗi.
- **Input / Output:**
  - *Input (`createBooking` body):* `{ roomId: string, date: string, startHour: number, endHour: number, title: string }`.
  - *Output:*
    - `201`: `{ booking: MyBooking }`
    - `400 | 401 | 409`: `{ code: string, message: string }`
    - `src/services/roombookApi.ts`: export `createBooking(input: CreateBookingInput): Promise<MyBooking>`.
    - `src/components/BookingModal.tsx`: export `BookingModal`.
- **File dự kiến:**
  - Modify: `supabase/migrations/001_roombook_schema.sql` (hàm `create_booking_atomic`)
  - Create: `supabase/functions/_shared/http.ts`, `supabase/functions/create-booking/index.ts`, `src/components/BookingModal.tsx`
  - Modify: `src/services/roombookApi.ts`, `src/App.tsx`, `src/App.css`, `tests/supabase-rules.integration.test.ts`, `tests/ui-flow.test.tsx`
- **Phụ thuộc:** `RB-T1`, `RB-T2`, `RB-T3`; cần quyền deploy Edge Function `create-booking` lên Supabase Cloud (hoặc chạy Supabase CLI local/cloud).

- [ ] **Step 1: Viết các test thất bại trước cho toàn bộ ca `RB-T4` (bao gồm Review Focus #2 và #5)**

```ts
// tests/supabase-rules.integration.test.ts
it("RB-T4: allows adjacent [09-10) & [10-11), rejects overlap/containment with 409, and enforces 1 winner on concurrent Promise.all", async () => {
  // 1. Create [09, 10) -> 201; Create [10, 11) -> 201
  // 2. Create [09, 11) or [09, 10) -> 409 Conflict
  // 3. Promise.all([createBooking(userA, slotX), createBooking(userB, slotX)]) -> statuses.sort() === [201, 409]
  // 4. Invalid token -> 401; past hour or startHour >= endHour -> 400
});
```

- [ ] **Step 2: Chạy test xác nhận fail**
  - Run: `npx vitest run tests/supabase-rules.integration.test.ts tests/ui-flow.test.tsx -t "RB-T4"`
  - Expected: FAIL.
- [ ] **Step 3: Viết `create_booking_atomic` (SQL) + `supabase/functions/create-booking/index.ts` và deploy lên Supabase Cloud**
  - `create_booking_atomic` khóa/kiểm tra `rooms.is_active = true`, validate biên `07:00–21:00` và `start_at > now()`, thực hiện `INSERT INTO bookings` để constraint `EXCLUDE USING gist` bắt `23P01` và Edge Function map tường minh sang HTTP `409`.
- [ ] **Step 4: Xây `BookingModal.tsx`, nối click ô trống `—` và nút `Đặt phòng ngay` trong `src/App.tsx`**
  - Sau khi `createBooking` thành công, đóng modal, tải lại `fetchPublicSchedule` từ server và hiện thông báo xác nhận. Khi nhận `401`, mở `AuthModal` (Review Focus #2).
- [ ] **Step 5: Chạy lại test để xác nhận pass**
  - Run: `npx vitest run tests/supabase-rules.integration.test.ts tests/ui-flow.test.tsx -t "RB-T4"`
  - Expected: PASS.

- **Bằng chứng:** Log chạy `vitest` (`RB-T4` pass đủ 5 AC), bảng log 2 HTTP status `[201, 409]` của test `Promise.all` đồng thời, và kiểm tra DB chỉ có đúng 1 bản ghi `active`.
- **Điều kiện chuyển nghiệm thu:** Toàn bộ ca valid/adjacent/overlap/containment/concurrent/invalid/401 đều pass trên Supabase Cloud thật; reload UI vẫn thấy lịch mới đặt.

---

### Task 5 (`RB-T5`): Module `lịch của tôi`, `hủy và quyền sở hữu` & Quản trị phòng (`Admin`)

- **ID:** `RB-T5`
- **Mục tiêu:** Triển khai màn `Lịch của tôi`, cơ chế hủy soft-delete (`active` → `cancelled`), kiểm soát chặt quyền sở hữu (`User` chỉ hủy lịch của mình trước giờ bắt đầu; `Admin` hủy được mọi lịch `active` kèm lý do và thêm/sửa/tạm khóa phòng) và chặn sai quyền với `403`.
- **AC:**
  - `AC-T5.1`: User đăng nhập mở `Lịch của tôi` thấy đúng 2 nhóm **Lịch sắp tới** (`active`, `end_at > now()`) và **Lịch sử** (`cancelled` hoặc đã qua), tách biệt theo `auth.uid()`.
  - `AC-T5.2`: User tự hủy lịch `active` của mình trước `start_at` → trả `200`, DB cập nhật `status = 'cancelled'`, `cancelled_by = user.id`; reload vẫn giữ trạng thái `cancelled` và khung giờ đó đặt lại được (`201`) (Review Focus #3).
  - `AC-T5.3`: `User B` gửi request trực tiếp hủy lịch của `User A` → server từ chối **`403 Forbidden`**, trạng thái bản ghi trong DB vẫn là `active`.
  - `AC-T5.4`: `Admin` hủy được lịch của `User A` (kèm `cancelReason`), trên `Lịch của tôi` của `User A` hiện trạng thái `Đã hủy bởi Admin` và lý do.
  - `AC-T5.5`: `Admin` thêm phòng mới hoặc khóa phòng (`is_active = false`) qua `AdminRoomsModal` thành công (`200`/`201`); `User` cố gọi endpoint `admin-rooms` bị từ chối **`403 Forbidden`**; đặt lịch vào phòng vừa khóa bị từ chối **`409 Conflict`** (Review Focus #4).
- **Input / Output:**
  - *Input:*
    - `cancelBooking({ bookingId: string, reason?: string })`
    - `adminUpsertRoom({ id?: string, name: string, capacity: number, location: string, isActive: boolean })`
  - *Output:*
    - `src/services/roombookApi.ts`: export `fetchMyBookings()`, `cancelBooking(input)`, `adminUpsertRoom(input)`.
    - `src/components/MyBookingsPanel.tsx`, `src/components/AdminRoomsModal.tsx`.
- **File dự kiến:**
  - Modify: `supabase/migrations/001_roombook_schema.sql` (hàm `cancel_booking_atomic`, `admin_upsert_room`, `get_my_bookings`)
  - Create: `supabase/functions/cancel-booking/index.ts`, `supabase/functions/admin-rooms/index.ts`, `src/components/MyBookingsPanel.tsx`, `src/components/AdminRoomsModal.tsx`
  - Modify: `src/services/roombookApi.ts`, `src/App.tsx`, `src/App.css`, `tests/supabase-rules.integration.test.ts`, `tests/ui-flow.test.tsx`
- **Phụ thuộc:** `RB-T1` → `RB-T4`; cần ít nhất 2 tài khoản `User A`, `User B` và 1 tài khoản `Admin` đã seed trên Supabase Auth/DB.

- [ ] **Step 1: Viết các test thất bại trước cho `RB-T5` (gồm Review Focus #3 và #4)**

```ts
// tests/supabase-rules.integration.test.ts
it("RB-T5: enforces ownership (403), soft-cancels & re-books slot, allows Admin cancel + room lock", async () => {
  // 1. User B calls cancelBooking(userABooking.id) -> 403, booking remains active
  // 2. User A cancels own future booking -> 200, status === "cancelled", re-booking same slot -> 201
  // 3. Admin cancels User A booking with reason -> 200, User A sees cancel_reason
  // 4. User A calls adminUpsertRoom -> 403; Admin locks room -> 200; User A booking locked room -> 409
});
```

- [ ] **Step 2: Chạy test xác nhận fail**
  - Run: `npx vitest run tests/supabase-rules.integration.test.ts tests/ui-flow.test.tsx -t "RB-T5"`
  - Expected: FAIL.
- [ ] **Step 3: Viết `cancel_booking_atomic`, `admin_upsert_room`, `get_my_bookings` và deploy Edge Functions `cancel-booking`, `admin-rooms`**
  - Kiểm tra quyền dựa vào `profiles.role` tra từ `auth.uid()`, trả tường minh `403` khi vi phạm quyền sở hữu/admin.
- [ ] **Step 4: Xây `MyBookingsPanel.tsx` & `AdminRoomsModal.tsx`, tích hợp điều hướng `Lịch của tôi` và nút `Quản lý phòng` (chỉ Admin thấy) vào `src/App.tsx`**
  - Bao gồm điều hướng thân thiện ở cả desktop lẫn mobile (`<= 1024px`).
- [ ] **Step 5: Chạy lại test để xác nhận pass**
  - Run: `npx vitest run tests/supabase-rules.integration.test.ts tests/ui-flow.test.tsx -t "RB-T5"`
  - Expected: PASS.

- **Bằng chứng:** Log chạy `vitest` (`RB-T5` pass), request/response `403` khi `User B` hủy lịch `User A`, ảnh/log DB chứng minh `status = 'cancelled'` và đặt lại thành công.
- **Điều kiện chuyển nghiệm thu:** Đủ 2 danh tính User + 1 Admin nghiệm thu chéo thành công; dữ liệu DB không đổi khi bị `403`/`409`; nút hủy và quản lý phòng hiển thị đúng theo vai trò.

---

### Task 6 (`RB-T6`): Module `nghiệm thu và deploy` — Production Deploy (Vercel + Supabase Cloud) & Evidence Index

- **ID:** `RB-T6`
- **Mục tiêu:** Triển khai bản build production lên Vercel kết nối Supabase Cloud thật, chạy kiểm tra tĩnh + toàn bộ bộ test + nghiệm thu thực tế trên URL công khai và hoàn thiện hồ sơ bằng chứng theo [docs/05-verification-checklist.md](../../05-verification-checklist.md).
- **AC:**
  - `AC-T6.1`: `npm run lint`, `npm run build` và toàn bộ suite `npx vitest run` chạy xanh không bỏ qua assertion.
  - `AC-T6.2`: Ứng dụng truy cập được qua URL Vercel công khai (`https://...vercel.app`), cấu hình đủ `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY`, mở từ trình duyệt ẩn danh thực hiện được đủ luồng thật: Đăng ký/Đăng nhập → Xem lịch → Đặt phòng → Reload vẫn còn → Đặt trùng báo `409` → Xem `Lịch của tôi` → Hủy lịch → Admin khóa phòng/hủy lịch.
  - `AC-T6.3`: File `docs/superpowers/evidence/roombook-mvp-evidence.md` điền đủ 12 tình huống trong [docs/05-verification-checklist.md](../../05-verification-checklist.md) kèm SHA commit, URL deploy, và kết quả kiểm tra thực tế (đã loại bỏ secret).
- **Input / Output:**
  - *Input:* Source code hoàn chỉnh từ `RB-T1` → `RB-T5`, cấu hình Vercel env vars, Supabase Cloud production URL.
  - *Output:*
    - `vercel.json` (SPA fallback rewrite).
    - Public Vercel Production URL + `docs/superpowers/evidence/roombook-mvp-evidence.md`.
- **File dự kiến:**
  - Create: `vercel.json`, `docs/superpowers/evidence/roombook-mvp-evidence.md`
- **Phụ thuộc:** `RB-T1` → `RB-T5`; cần quyền deploy trên Vercel và tài khoản test trên Supabase Cloud.

- [ ] **Step 1: Tạo `vercel.json` cấu hình rewrite cho SPA**
  - Đảm bảo reload trang trên các URL route (nếu có) không bị `404` trên Vercel.
- [ ] **Step 2: Chạy kiểm tra mã nguồn, build và toàn bộ test suite trước deploy**
  - Run: `npm run lint && npm run build && npx vitest run`
  - Expected: `oxlint` 0 errors, `tsc -b && vite build` tạo `dist/` thành công, toàn bộ tests (`time`, `supabase-rules`, `ui-flow`) PASS.
- [ ] **Step 3: Deploy Supabase Cloud (confirm migrations + Edge Functions) và Vercel Production**
  - Cấu hình `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` trên Vercel, deploy và ghi lại commit SHA + URL public.
- [ ] **Step 4: Chạy smoke & acceptance test trên URL Vercel công khai và ghi nhận `docs/superpowers/evidence/roombook-mvp-evidence.md`**
  - Kiểm tra đủ: tạo lịch + reload, lọc ngày/phòng, trùng giờ (`409`), liền kề, đồng thời, hủy lịch mình, từ chối hủy lịch người khác (`403`), đặt lại khung đã hủy, Admin hủy & khóa phòng; không chứa secret/token trong file bằng chứng.

- **Bằng chứng:** Output `npm run lint`, `npm run build`, `npx vitest run`; URL production Vercel đang chạy; bảng Evidence Index trong `docs/superpowers/evidence/roombook-mvp-evidence.md` gắn kèm commit SHA.
- **Điều kiện chuyển nghiệm thu:** Tất cả mục trong Evidence Index đạt trạng thái `Đạt`, không còn dữ liệu mẫu giả thay persistence, URL công khai nghiệm thu trực tiếp được bởi khách hàng/giảng viên.

---

## Kiểm tra tự đối chiếu kế hoạch (Self-Review)

- **Độ phủ Spec & 7 module:** `RB-T1` (Nền tảng DB/Seed), `RB-T2` (`auth`), `RB-T3` (`xem lịch`), `RB-T4` (`đặt phòng trống` + `chống trùng`), `RB-T5` (`lịch của tôi` + `hủy và quyền sở hữu` + Admin phòng), `RB-T6` (`nghiệm thu và deploy`). Không có task nào chỉ làm backend suông hoặc chỉ viết test tách rời.
- **Nhất quán tên gọi & giao diện:** Tên hàm (`fetchRooms`, `fetchPublicSchedule`, `createBooking`, `fetchMyBookings`, `cancelBooking`, `adminUpsertRoom`) và tên bảng/cột (`profiles`, `rooms`, `bookings`, `is_active`, `start_at`, `end_at`, `status`, `cancel_reason`) khớp nhất quán giữa các task và spec.
- **Độ phủ Review Focus:** Cả 5 tình huống rủi ro đều được gắn trực tiếp vào bước viết test của `RB-T3`, `RB-T4`, `RB-T5`.
