import {
  corsHeaders,
  createAuthedClient,
  hcmDateHourToUtcIso,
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
      message: "Vui lòng đăng nhập để đặt phòng.",
    });
  }

  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData.user) {
    return jsonResponse(401, {
      code: "UNAUTHORIZED",
      message: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
    });
  }

  let body: {
    roomId?: string;
    date?: string;
    startHour?: number;
    endHour?: number;
    title?: string;
  };
  try {
    body = await req.json();
  } catch {
    return jsonResponse(400, { code: "INVALID_JSON", message: "Body JSON không hợp lệ." });
  }

  const { roomId, date, startHour, endHour, title } = body;
  if (
    !roomId ||
    !date ||
    typeof startHour !== "number" ||
    typeof endHour !== "number" ||
    !Number.isInteger(startHour) ||
    !Number.isInteger(endHour) ||
    startHour < 7 ||
    endHour > 21 ||
    endHour <= startHour ||
    !title?.trim()
  ) {
    return jsonResponse(400, {
      code: "VALIDATION_ERROR",
      message: "Thông tin đặt phòng không hợp lệ (chọn giờ tròn 07:00–21:00 và nhập mục đích).",
    });
  }

  const startAt = hcmDateHourToUtcIso(date, startHour);
  const endAt = hcmDateHourToUtcIso(date, endHour);
  if (!startAt || !endAt) {
    return jsonResponse(400, {
      code: "INVALID_DATE_TIME",
      message: "Ngày hoặc khung giờ không hợp lệ.",
    });
  }

  const { data, error } = await supabase.rpc("create_booking_atomic", {
    p_room_id: roomId,
    p_start_at: startAt,
    p_end_at: endAt,
    p_title: title.trim(),
  });

  if (error) {
    const mapped = mapRpcError(error);
    return jsonResponse(mapped.status, {
      code: mapped.code,
      message: mapped.message,
    });
  }

  const booking = Array.isArray(data) ? data[0] : data;
  return jsonResponse(201, { booking });
});
