import {
  corsHeaders,
  createAuthedClient,
  jsonResponse,
  mapRpcError,
} from "../_shared/http.ts";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse(405, { code: "METHOD_NOT_ALLOWED", message: "Chỉ hỗ trợ POST." });
  }

  const supabase = createAuthedClient(req);
  if (!supabase) {
    return jsonResponse(401, {
      code: "UNAUTHORIZED",
      message: "Vui lòng đăng nhập để hủy lịch.",
    });
  }

  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData.user) {
    return jsonResponse(401, {
      code: "UNAUTHORIZED",
      message: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
    });
  }

  let body: { bookingId?: string; reason?: string };
  try {
    body = await req.json();
  } catch {
    return jsonResponse(400, { code: "INVALID_JSON", message: "Body JSON không hợp lệ." });
  }

  if (!body.bookingId) {
    return jsonResponse(400, {
      code: "VALIDATION_ERROR",
      message: "Thiếu mã lịch cần hủy.",
    });
  }

  const { data, error } = await supabase.rpc("cancel_booking_atomic", {
    p_booking_id: body.bookingId,
    p_reason: body.reason ?? null,
  });

  if (error) {
    const mapped = mapRpcError(error);
    return jsonResponse(mapped.status, {
      code: mapped.code,
      message: mapped.message,
    });
  }

  const booking = Array.isArray(data) ? data[0] : data;
  return jsonResponse(200, { booking });
});
