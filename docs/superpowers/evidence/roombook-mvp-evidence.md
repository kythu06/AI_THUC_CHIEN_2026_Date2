# RoomBook MVP — Evidence Index (Slot 4)

**Nhánh triển khai:** `feat/roombook-mvp`  
**Spec:** `docs/superpowers/specs/2026-12-02-roombook-mvp-design.md`  
**Plan:** `docs/superpowers/plans/2026-12-02-roombook-mvp.md`  
**Deploy URL:** *(Chưa deploy — chờ cấu hình Supabase Cloud + Vercel)*  

## Kiểm tra cục bộ (Local Gates)

| Kiểm tra | Lệnh | Kết quả | Ghi chú |
|---|---|---|---|
| Lint (`src/` + `tests/` + `supabase/`) | `npx oxlint src tests supabase` | Đang chờ chạy lại sau sửa cuối | Không có error |
| Build (`tsc -b && vite build`) | `npm run build` | Đạt (`dist/` tạo thành công) | Chạy lại sau sửa cuối |
| Unit & UI tests | `npx vitest run` | `10 passed`, `5 skipped` | `time.test.ts` (6/6) + `ui-flow.test.tsx` (4/4); `supabase-rules.integration.test.ts` bị skip do chưa có `.env.local` |
| Supabase Cloud integration | `npx vitest run tests/supabase-rules.integration.test.ts` | Chưa chạy (skipped) | Yêu cầu `.env.local` với `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` |

## Bảng đối chiếu 12 tình huống nghiệp vụ (`docs/05-verification-checklist.md`)

| ID | Tình huống | Kết quả dự kiến | Bằng chứng | Trạng thái |
|---|---|---|---|---|
| E-01 | Tạo lịch hợp lệ | Lưu đúng phòng/giờ/chủ sở hữu (`201`) | `create-booking` response, DB row, UI | Chưa chạy (chờ Supabase Cloud) |
| E-02 | Reload trang | Đọc lại lịch đã lưu từ API thật | Network `get_public_schedule`, UI | Chưa chạy (chờ Supabase Cloud) |
| E-03 | Lọc phòng/ngày | Không lẫn lịch ngày/phòng khác | UI filter + API params | Chưa chạy (chờ Supabase Cloud) |
| E-04 | Đặt trùng một phần (`09:00–11:00` vs `10:00–12:00`) | Từ chối `409 Conflict`, DB không đổi | Response `409`, DB before/after | Chưa chạy (chờ Supabase Cloud) |
| E-05 | Đặt liền kề (`09:00–10:00` và `10:00–11:00`) | Cho phép cả hai (`201`) | 2 bản ghi `active` | Chưa chạy (chờ Supabase Cloud) |
| E-06 | Trùng hoàn toàn / bao chứa | Từ chối `409 Conflict` | Response `409`, DB unchanged | Chưa chạy (chờ Supabase Cloud) |
| E-07 | Khác phòng cùng giờ | Cho phép nếu phòng mở khóa | 2 bản ghi ở 2 phòng | Chưa chạy (chờ Supabase Cloud) |
| E-08 | Giờ bắt đầu >= kết thúc, quá khứ, thiếu tiêu đề | Server từ chối `400`, UI báo lỗi | Response `400`, UI alert | Chưa chạy (chờ Supabase Cloud) |
| E-09 | Hủy lịch của mình | Soft-delete `cancelled`, reload giữ đúng | `cancel-booking` `200`, DB + UI | Chưa chạy (chờ Supabase Cloud) |
| E-10 | Request trực tiếp hủy lịch người khác | Server từ chối `403 Forbidden`, DB giữ `active` | `RB-T5` 2 tài khoản thật | Chưa chạy (chờ Supabase Cloud) |
| E-11 | Hai request đồng thời (`Promise.all`) | Chính xác 1 `201` và 1 `409` | `RB-T4` log + DB = 1 row | Chưa chạy (chờ Supabase Cloud) |
| E-12 | Đặt lại khung đã hủy & Admin khóa phòng | Đặt lại `201`; phòng khóa trả `409` | `RB-T5` log + DB | Chưa chạy (chờ Supabase Cloud) |
