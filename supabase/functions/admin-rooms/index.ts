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
      message: "Vui lòng đăng nhập bằng tài khoản Admin.",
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
    id?: string | null;
    name?: string;
    capacity?: number;
    location?: string;
    isActive?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return jsonResponse(400, { code: "INVALID_JSON", message: "Body JSON không hợp lệ." });
  }

  const { id = null, name, capacity, location, isActive = true } = body;
  if (
    !name?.trim() ||
    !location?.trim() ||
    typeof capacity !== "number" ||
    !Number.isInteger(capacity) ||
    capacity <= 0
  ) {
    return jsonResponse(400, {
      code: "VALIDATION_ERROR",
      message: "Tên phòng, vị trí và sức chứa (số nguyên > 0) là bắt buộc.",
    });
  }

  const { data, error } = await supabase.rpc("admin_upsert_room", {
    p_id: id,
    p_name: name.trim(),
    p_capacity: capacity,
    p_location: location.trim(),
    p_is_active: isActive,
  });

  if (error) {
    const mapped = mapRpcError(error);
    return jsonResponse(mapped.status, {
      code: mapped.code,
      message: mapped.message,
    });
  }

  return jsonResponse(id ? 200 : 201, { room: data });
});
