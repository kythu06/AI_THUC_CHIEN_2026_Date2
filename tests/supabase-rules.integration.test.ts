import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  adminUpsertRoom,
  cancelBooking,
  createBooking,
  fetchMyBookings,
  fetchPublicSchedule,
  fetchRooms,
  signInWithEmail,
  signOut,
  signUpWithEmail,
} from "../src/services/roombookApi";

const supabaseUrl = process.env.VITE_SUPABASE_URL ?? "";
const anonKey = process.env.VITE_SUPABASE_ANON_KEY ?? "";
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const hasLiveEnv = Boolean(supabaseUrl && anonKey && serviceRoleKey);

function futureTestDate(): string {
  const d = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

describe.runIf(hasLiveEnv)("RoomBook Supabase Cloud Rules Integration", () => {
  const adminClient = hasLiveEnv
    ? createClient(supabaseUrl, serviceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      })
    : null;

  const suffix = Date.now();
  const userAEmail = `rb.usera.${suffix}@example.com`;
  const userBEmail = `rb.userb.${suffix}@example.com`;
  const adminEmail = `rb.admin.${suffix}@example.com`;
  const testPassword = `RoomBook!${suffix}`;

  let userAId = "";
  let userBId = "";
  let adminId = "";
  let userAToken = "";
  let userBToken = "";
  let adminToken = "";
  let createdRoomId = "";
  const testDate = futureTestDate();

  beforeAll(async () => {
    if (!adminClient) return;

    const createConfirmedUser = async (email: string) => {
      const { data, error } = await adminClient.auth.admin.createUser({
        email,
        password: testPassword,
        email_confirm: true,
      });
      if (error || !data.user) throw error ?? new Error("Create user failed");
      return data.user.id;
    };

    userAId = await createConfirmedUser(userAEmail);
    userBId = await createConfirmedUser(userBEmail);
    adminId = await createConfirmedUser(adminEmail);

    await adminClient
      .from("profiles")
      .update({ role: "admin" })
      .eq("id", adminId);

    const getToken = async (email: string) => {
      const c = createClient(supabaseUrl, anonKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data, error } = await c.auth.signInWithPassword({
        email,
        password: testPassword,
      });
      if (error || !data.session) throw error ?? new Error("Login failed");
      return data.session.access_token;
    };

    userAToken = await getToken(userAEmail);
    userBToken = await getToken(userBEmail);
    adminToken = await getToken(adminEmail);
  });

  afterAll(async () => {
    if (!adminClient) return;
    await adminClient.from("bookings").delete().in("user_id", [userAId, userBId, adminId]);
    if (createdRoomId) {
      await adminClient.from("rooms").delete().eq("id", createdRoomId);
    }
    for (const uid of [userAId, userBId, adminId]) {
      if (uid) await adminClient.auth.admin.deleteUser(uid);
    }
  });

  it("RB-T1: fetchRooms reads seeded rooms directly from Supabase Cloud", async () => {
    const rooms = await fetchRooms();
    const names = rooms.map((r) => r.name);
    expect(names).toContain("Phòng A");
    expect(names).toContain("Phòng B");
    expect(names).toContain("Phòng C");
  });

  it("RB-T2: self-signup gets role user and blocks client escalation to admin", async () => {
    const selfEmail = `rb.self.${suffix}@example.com`;
    const profile = await signUpWithEmail(selfEmail, testPassword, "Sinh viên Test");
    expect(profile.role).toBe("user");

    const client = createClient(supabaseUrl, anonKey);
    await client.auth.signInWithPassword({ email: selfEmail, password: testPassword });
    const { error } = await client
      .from("profiles")
      .update({ role: "admin" })
      .eq("id", profile.id);
    expect(error).toBeTruthy();

    await signOut();
    await adminClient?.auth.admin.deleteUser(profile.id);
  });

  it("RB-T3: get_public_schedule masks booker identity for guests and non-owners", async () => {
    const rooms = await fetchRooms();
    const roomA = rooms.find((r) => r.slug === "a")!;
    const created = await createBooking(
      { roomId: roomA.id, date: testDate, startHour: 8, endHour: 9, title: "Lịch ẩn danh" },
      userAToken,
    );

    await signOut();
    const guestSlots = await fetchPublicSchedule(testDate);
    const targetGuest = guestSlots.find((s) => s.id === created.id);
    expect(targetGuest).toBeDefined();
    expect(targetGuest?.bookerEmail).toBeNull();
    expect(targetGuest?.isOwner).toBe(false);

    await signInWithEmail(adminEmail, testPassword);
    const adminSlots = await fetchPublicSchedule(testDate);
    const targetAdmin = adminSlots.find((s) => s.id === created.id);
    expect(targetAdmin?.bookerEmail).toBe(userAEmail);
    await signOut();
  });

  it("RB-T4: enforces adjacent allowed, overlap 409, invalid 400, 401, and concurrent Promise.all single winner", async () => {
    const rooms = await fetchRooms();
    const roomA = rooms.find((r) => r.slug === "a")!;

    const b1 = await createBooking(
      { roomId: roomA.id, date: testDate, startHour: 9, endHour: 10, title: "Ca 09-10" },
      userAToken,
    );
    expect(b1.status).toBe("active");

    const bAdj = await createBooking(
      { roomId: roomA.id, date: testDate, startHour: 10, endHour: 11, title: "Ca 10-11 liền kề" },
      userAToken,
    );
    expect(bAdj.status).toBe("active");

    await expect(
      createBooking(
        { roomId: roomA.id, date: testDate, startHour: 9, endHour: 11, title: "Trùng bao chứa" },
        userBToken,
      ),
    ).rejects.toMatchObject({ status: 409 });

    await expect(
      createBooking(
        { roomId: roomA.id, date: testDate, startHour: 11, endHour: 11, title: "Sai giờ" },
        userAToken,
      ),
    ).rejects.toMatchObject({ status: 400 });

    await expect(
      createBooking(
        { roomId: roomA.id, date: testDate, startHour: 12, endHour: 13, title: "Token lỗi" },
        "invalid-jwt",
      ),
    ).rejects.toMatchObject({ status: 401 });

    const raceResults = await Promise.allSettled([
      createBooking(
        { roomId: roomA.id, date: testDate, startHour: 14, endHour: 15, title: "Race A" },
        userAToken,
      ),
      createBooking(
        { roomId: roomA.id, date: testDate, startHour: 14, endHour: 15, title: "Race B" },
        userBToken,
      ),
    ]);

    const fulfilled = raceResults.filter((r) => r.status === "fulfilled");
    const rejected = raceResults.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toMatchObject({ status: 409 });
  });

  it("RB-T5: enforces ownership 403, soft-cancel re-bookable, Admin cancel & room lock", async () => {
    const rooms = await fetchRooms();
    const roomB = rooms.find((r) => r.slug === "b")!;

    const bookingA = await createBooking(
      { roomId: roomB.id, date: testDate, startHour: 15, endHour: 16, title: "Lịch của A" },
      userAToken,
    );

    await expect(
      cancelBooking({ bookingId: bookingA.id }, userBToken),
    ).rejects.toMatchObject({ status: 403 });

    const cancelled = await cancelBooking({ bookingId: bookingA.id }, userAToken);
    expect(cancelled.status).toBe("cancelled");

    await signInWithEmail(userAEmail, testPassword);
    const myList = await fetchMyBookings();
    expect(myList.some((b) => b.id === bookingA.id && b.status === "cancelled")).toBe(true);
    await signOut();

    const rebooked = await createBooking(
      { roomId: roomB.id, date: testDate, startHour: 15, endHour: 16, title: "Đặt lại bởi B" },
      userBToken,
    );
    expect(rebooked.status).toBe("active");

    const adminCancelled = await cancelBooking(
      { bookingId: rebooked.id, reason: "Bảo trì đột xuất" },
      adminToken,
    );
    expect(adminCancelled.status).toBe("cancelled");

    await expect(
      adminUpsertRoom(
        { name: "Phòng lậu", capacity: 5, location: "Tầng 1", isActive: true },
        userAToken,
      ),
    ).rejects.toMatchObject({ status: 403 });

    const newRoom = await adminUpsertRoom(
      { name: `Phòng Lab ${suffix}`, capacity: 8, location: "Tầng 4", isActive: false },
      adminToken,
    );
    createdRoomId = newRoom.id;

    await expect(
      createBooking(
        { roomId: newRoom.id, date: testDate, startHour: 16, endHour: 17, title: "Đặt phòng khóa" },
        userAToken,
      ),
    ).rejects.toMatchObject({ status: 409 });
  });
});
