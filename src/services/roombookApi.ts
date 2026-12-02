import { getSupabaseClient, getSupabaseEnv } from "../lib/supabase";
import { formatUtcToHcmHour } from "../lib/time";
import {
  RoomBookApiError,
  type CancelBookingInput,
  type CreateBookingInput,
  type MyBooking,
  type PublicScheduleSlot,
  type Room,
  type UpsertRoomInput,
  type UserProfile,
} from "../types/roombook";

interface RoomRow {
  id: string;
  slug: string;
  name: string;
  capacity: number;
  location: string;
  is_active: boolean;
}

interface ScheduleRow {
  id: string;
  room_id: string;
  title: string;
  start_at: string;
  end_at: string;
  is_owner: boolean;
  booker_name: string | null;
  booker_email: string | null;
}

interface MyBookingRow {
  id: string;
  room_id: string;
  room_name: string;
  room_location: string;
  title: string;
  start_at: string;
  end_at: string;
  status: "active" | "cancelled";
  cancelled_at: string | null;
  cancel_reason: string | null;
  cancelled_by_admin: boolean;
  created_at: string;
}

function mapRoom(row: RoomRow): Room {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    capacity: row.capacity,
    location: row.location,
    isActive: row.is_active,
  };
}

function mapMyBooking(row: MyBookingRow): MyBooking {
  return {
    id: row.id,
    roomId: row.room_id,
    roomName: row.room_name,
    roomLocation: row.room_location,
    title: row.title,
    startAt: row.start_at,
    endAt: row.end_at,
    status: row.status,
    cancelledAt: row.cancelled_at,
    cancelReason: row.cancel_reason,
    cancelledByAdmin: row.cancelled_by_admin,
    createdAt: row.created_at,
  };
}

async function callEdgeFunction<TResponse>(
  functionName: string,
  payload: unknown,
  accessTokenOverride?: string,
): Promise<TResponse> {
  const client = getSupabaseClient();
  const { url, anonKey } = getSupabaseEnv();

  let token = accessTokenOverride ?? "";
  if (!token) {
    const { data } = await client.auth.getSession();
    token = data.session?.access_token ?? "";
  }

  if (!token) {
    throw new RoomBookApiError(
      401,
      "UNAUTHORIZED",
      "Vui lòng đăng nhập để thực hiện thao tác này.",
    );
  }

  const response = await fetch(`${url}/functions/v1/${functionName}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: anonKey,
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });

  const body = (await response.json().catch(() => ({}))) as {
    code?: string;
    message?: string;
  } & TResponse;

  if (!response.ok) {
    throw new RoomBookApiError(
      response.status,
      body.code ?? "API_ERROR",
      body.message ?? "Không thể hoàn tất yêu cầu.",
    );
  }

  return body as TResponse;
}

export async function fetchRooms(): Promise<Room[]> {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from("rooms")
    .select("id, slug, name, capacity, location, is_active")
    .order("name", { ascending: true });

  if (error) {
    throw new RoomBookApiError(500, error.code ?? "DB_ERROR", error.message);
  }

  return ((data ?? []) as RoomRow[]).map(mapRoom);
}

export async function fetchPublicSchedule(
  dateStr: string,
): Promise<PublicScheduleSlot[]> {
  const client = getSupabaseClient();
  const { data, error } = await client.rpc("get_public_schedule", {
    target_date: dateStr,
  });

  if (error) {
    throw new RoomBookApiError(500, error.code ?? "RPC_ERROR", error.message);
  }

  return ((data ?? []) as ScheduleRow[]).map((row) => ({
    id: row.id,
    roomId: row.room_id,
    title: row.title,
    startAt: row.start_at,
    endAt: row.end_at,
    startHour: formatUtcToHcmHour(row.start_at),
    endHour: formatUtcToHcmHour(row.end_at),
    isOwner: Boolean(row.is_owner),
    bookerName: row.booker_name,
    bookerEmail: row.booker_email,
  }));
}

export async function signUpWithEmail(
  email: string,
  password: string,
  displayName?: string,
): Promise<UserProfile> {
  const client = getSupabaseClient();
  const { data, error } = await client.auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: {
        display_name: displayName?.trim() || undefined,
      },
    },
  });

  if (error) {
    throw new RoomBookApiError(400, error.code ?? "SIGNUP_ERROR", error.message);
  }

  if (!data.session) {
    throw new RoomBookApiError(
      400,
      "EMAIL_CONFIRM_REQUIRED",
      "Tài khoản đã tạo nhưng Supabase đang bật xác nhận email. Vui lòng xác nhận hộp thư hoặc tắt Confirm Email trên Supabase Auth.",
    );
  }

  const profile = await getCurrentProfile();
  if (!profile) {
    throw new RoomBookApiError(500, "PROFILE_MISSING", "Không tải được hồ sơ người dùng.");
  }
  return profile;
}

export async function signInWithEmail(
  email: string,
  password: string,
): Promise<UserProfile> {
  const client = getSupabaseClient();
  const { error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error) {
    throw new RoomBookApiError(401, error.code ?? "LOGIN_ERROR", error.message);
  }

  const profile = await getCurrentProfile();
  if (!profile) {
    throw new RoomBookApiError(500, "PROFILE_MISSING", "Không tải được hồ sơ người dùng.");
  }
  return profile;
}

export async function signOut(): Promise<void> {
  const client = getSupabaseClient();
  const { error } = await client.auth.signOut();
  if (error) {
    throw new RoomBookApiError(500, error.code ?? "SIGNOUT_ERROR", error.message);
  }
}

export async function getCurrentProfile(): Promise<UserProfile | null> {
  const client = getSupabaseClient();
  const { data: sessionData } = await client.auth.getSession();
  const userId = sessionData.session?.user?.id;
  if (!userId) {
    return null;
  }

  const { data, error } = await client
    .from("profiles")
    .select("id, email, display_name, role")
    .eq("id", userId)
    .single();

  if (error || !data) {
    return null;
  }

  return {
    id: data.id,
    email: data.email,
    displayName: data.display_name,
    role: data.role === "admin" ? "admin" : "user",
  };
}

export async function fetchMyBookings(): Promise<MyBooking[]> {
  const client = getSupabaseClient();
  const { data, error } = await client.rpc("get_my_bookings");

  if (error) {
    const status = error.code === "28000" ? 401 : 500;
    throw new RoomBookApiError(status, error.code ?? "RPC_ERROR", error.message);
  }

  return ((data ?? []) as MyBookingRow[]).map(mapMyBooking);
}

export async function createBooking(
  input: CreateBookingInput,
  accessTokenOverride?: string,
): Promise<MyBooking> {
  const res = await callEdgeFunction<{ booking: MyBookingRow }>(
    "create-booking",
    input,
    accessTokenOverride,
  );
  return mapMyBooking(res.booking);
}

export async function cancelBooking(
  input: CancelBookingInput,
  accessTokenOverride?: string,
): Promise<{ id: string; status: "cancelled" }> {
  const res = await callEdgeFunction<{
    booking: { id: string; status: "cancelled" };
  }>("cancel-booking", input, accessTokenOverride);
  return res.booking;
}

export async function adminUpsertRoom(
  input: UpsertRoomInput,
  accessTokenOverride?: string,
): Promise<Room> {
  const res = await callEdgeFunction<{ room: RoomRow }>(
    "admin-rooms",
    input,
    accessTokenOverride,
  );
  return mapRoom(res.room);
}
