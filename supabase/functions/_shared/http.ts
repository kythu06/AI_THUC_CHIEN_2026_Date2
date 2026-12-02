import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

export function createAuthedClient(req: Request) {
  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const authHeader = req.headers.get("Authorization") ?? "";

  if (!authHeader.startsWith("Bearer ")) {
    return null;
  }

  return createClient(supabaseUrl, anonKey, {
    global: {
      headers: {
        Authorization: authHeader,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export function mapRpcError(error: {
  code?: string;
  message?: string;
}): { status: number; code: string; message: string } {
  const code = error.code ?? "UNKNOWN_ERROR";
  const msg = error.message ?? "Lỗi xử lý yêu cầu.";

  if (code === "28000" || msg.includes("UNAUTHORIZED") || msg.includes("JWT")) {
    return {
      status: 401,
      code: "UNAUTHORIZED",
      message: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.",
    };
  }

  if (code === "42501" || msg.includes("FORBIDDEN")) {
    return {
      status: 403,
      code: "FORBIDDEN",
      message: msg.includes("ADMIN")
        ? "Chỉ tài khoản Admin mới được thực hiện thao tác này."
        : "Bạn không có quyền thao tác trên lịch của người khác.",
    };
  }

  if (code === "23P01" || msg.includes("bookings_no_overlap")) {
    return {
      status: 409,
      code: "BOOKING_CONFLICT",
      message: "Khung giờ này đã có người đặt hoặc bị chồng chéo với lịch đang hoạt động.",
    };
  }

  if (code === "P0001" || msg.includes("ROOM_LOCKED")) {
    return {
      status: 409,
      code: "ROOM_LOCKED",
      message: "Phòng này hiện đang tạm khóa hoặc bảo trì, không thể đặt mới.",
    };
  }

  if (code === "23505") {
    return {
      status: 409,
      code: "DUPLICATE_RECORD",
      message: "Tên hoặc mã phòng đã tồn tại.",
    };
  }

  if (code === "P0002") {
    return {
      status: 404,
      code: "NOT_FOUND",
      message: "Không tìm thấy phòng hoặc lịch đặt tương ứng.",
    };
  }

  if (
    code === "22023" ||
    code === "23514" ||
    code === "P0003" ||
    code === "P0004"
  ) {
    return {
      status: 400,
      code: msg || code,
      message: mapValidationMessage(msg),
    };
  }

  return {
    status: 400,
    code,
    message: msg,
  };
}

function mapValidationMessage(raw: string): string {
  if (raw.includes("PAST_TIME_NOT_ALLOWED")) {
    return "Không thể đặt khung giờ đã trôi qua theo giờ Việt Nam.";
  }
  if (raw.includes("EMPTY_TITLE")) {
    return "Vui lòng nhập mục đích đặt phòng.";
  }
  if (raw.includes("INVALID_TIME_RANGE") || raw.includes("bookings_hcm_integer_hours")) {
    return "Giờ đặt phải là giờ tròn trong khoảng 07:00–21:00 cùng ngày và giờ kết thúc lớn hơn giờ bắt đầu.";
  }
  if (raw.includes("ALREADY_CANCELLED")) {
    return "Lịch này đã được hủy trước đó.";
  }
  if (raw.includes("CANNOT_CANCEL_STARTED_BOOKING")) {
    return "Không thể tự hủy lịch đã tới hoặc đã qua giờ bắt đầu.";
  }
  if (raw.includes("CANNOT_CANCEL_ENDED_BOOKING")) {
    return "Không thể hủy lịch đã kết thúc.";
  }
  if (raw.includes("INVALID_ROOM_DATA")) {
    return "Tên phòng, vị trí và sức chứa (> 0) không hợp lệ.";
  }
  return raw || "Dữ liệu không hợp lệ.";
}

export function hcmDateHourToUtcIso(dateStr: string, hour: number): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  if (!Number.isInteger(hour) || hour < 7 || hour > 21) return null;
  const hh = String(hour).padStart(2, "0");
  const parsed = new Date(`${dateStr}T${hh}:00:00+07:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}
