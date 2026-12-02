import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RoomBookApiError, type MyBooking, type PublicScheduleSlot, type Room, type UserProfile } from "../src/types/roombook";

if (typeof window !== "undefined" && !window.matchMedia) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

const mockApi = vi.hoisted(() => ({
  fetchRooms: vi.fn<() => Promise<Room[]>>(),
  fetchPublicSchedule: vi.fn<(d: string) => Promise<PublicScheduleSlot[]>>(),
  fetchMyBookings: vi.fn<() => Promise<MyBooking[]>>(),
  getCurrentProfile: vi.fn<() => Promise<UserProfile | null>>(),
  signInWithEmail: vi.fn(),
  signUpWithEmail: vi.fn(),
  signOut: vi.fn(),
  createBooking: vi.fn(),
  cancelBooking: vi.fn(),
  adminUpsertRoom: vi.fn(),
}));

vi.mock("../src/services/roombookApi", () => mockApi);
vi.mock("../src/lib/supabase", () => ({
  isSupabaseConfigured: () => true,
  getSupabaseClient: () => ({
    auth: {
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  }),
}));

import App from "../src/App";

const SAMPLE_ROOMS: Room[] = [
  { id: "r-a", slug: "a", name: "Phòng A", capacity: 6, location: "Tầng 2", isActive: true },
  { id: "r-b", slug: "b", name: "Phòng B", capacity: 10, location: "Tầng 2", isActive: false },
];

const USER_PROFILE: UserProfile = {
  id: "u-1",
  email: "student@example.com",
  displayName: "Sinh viên A",
  role: "user",
};

const ADMIN_PROFILE: UserProfile = {
  id: "u-admin",
  email: "admin@example.com",
  displayName: "Quản trị viên",
  role: "admin",
};

describe("RoomBook UI flows", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
    mockApi.fetchRooms.mockResolvedValue(SAMPLE_ROOMS);
    mockApi.fetchPublicSchedule.mockResolvedValue([
      {
        id: "b-1",
        roomId: "r-a",
        title: "Học nhóm React",
        startAt: "2099-12-02T02:00:00.000Z",
        endAt: "2099-12-02T04:00:00.000Z",
        startHour: 9,
        endHour: 11,
        isOwner: false,
        bookerName: null,
        bookerEmail: null,
      },
    ]);
    mockApi.fetchMyBookings.mockResolvedValue([]);
    mockApi.getCurrentProfile.mockResolvedValue(null);
  });

  afterEach(() => {
    cleanup();
  });

  it("RB-T2 UI: opens AuthModal when clicking Đặt phòng ngay while signed out", async () => {
    render(<App />);
    await waitFor(() => expect(mockApi.fetchRooms).toHaveBeenCalled());

    const ctaButtons = screen.getAllByRole("button", { name: /Đặt phòng ngay/i });
    fireEvent.click(ctaButtons[0]);

    expect(await screen.findByRole("dialog", { name: /Đăng nhập RoomBook/i })).toBeInTheDocument();
  });

  it("RB-T3 UI: renders 14 hour slots (07:00-20:00), locked room badge, and filters in place on Lịch phòng", async () => {
    render(<App />);
    await waitFor(() => expect(mockApi.fetchRooms).toHaveBeenCalled());

    fireEvent.click(screen.getAllByRole("button", { name: "Lịch phòng" })[0]);

    expect(await screen.findByText("07:00")).toBeInTheDocument();
    expect(screen.getByText("20:00")).toBeInTheDocument();
    expect(screen.getByText("Tạm khóa")).toBeInTheDocument();
    expect(screen.getAllByText("Học nhóm React")).toHaveLength(2);

    const searchInput = screen.getByPlaceholderText(/Tìm phòng học/i);
    fireEvent.change(searchInput, { target: { value: "Phòng A" } });
    expect(screen.getByRole("heading", { name: "Lịch phòng" })).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getByText("Phòng A")).toBeInTheDocument();
    expect(within(table).queryByText("Phòng B")).not.toBeInTheDocument();
  });

  it("RB-T4 UI: opens BookingModal, keeps form & shows 409 conflict error, re-opens AuthModal on 401", async () => {
    mockApi.getCurrentProfile.mockResolvedValue(USER_PROFILE);
    mockApi.createBooking.mockRejectedValueOnce(
      new RoomBookApiError(409, "BOOKING_CONFLICT", "Khung giờ này đã có người đặt."),
    );

    render(<App />);
    await waitFor(() => expect(mockApi.fetchRooms).toHaveBeenCalled());

    fireEvent.click(screen.getAllByRole("button", { name: "Lịch phòng" })[0]);
    const dateInput = await screen.findByLabelText(/Chọn ngày xem lịch/i);
    fireEvent.change(dateInput, { target: { value: "2099-12-02" } });

    const bookButtons = await screen.findAllByRole("button", { name: /Đặt phòng A lúc 07:00/i });
    fireEvent.click(bookButtons[0]);

    const dialog = await screen.findByRole("dialog", { name: /Đặt phòng học/i });
    expect(dialog).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Mục đích/i), {
      target: { value: "Họp đồ án" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Xác nhận đặt phòng/i }));

    expect(await screen.findByText(/Khung giờ này đã có người đặt/i)).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: /Đặt phòng học/i })).toBeInTheDocument();

    mockApi.createBooking.mockRejectedValueOnce(
      new RoomBookApiError(401, "UNAUTHORIZED", "Hết phiên."),
    );
    fireEvent.click(screen.getByRole("button", { name: /Xác nhận đặt phòng/i }));

    expect(await screen.findByRole("dialog", { name: /Đăng nhập RoomBook/i })).toBeInTheDocument();
  });

  it("RB-T5 UI: shows Lịch của tôi with cancel flow and restricts Quản lý phòng to Admin", async () => {
    mockApi.getCurrentProfile.mockResolvedValue(USER_PROFILE);
    mockApi.fetchMyBookings.mockResolvedValue([
      {
        id: "my-1",
        roomId: "r-a",
        roomName: "Phòng A",
        roomLocation: "Tầng 2",
        title: "Ôn thi giữa kỳ",
        startAt: "2099-12-02T02:00:00.000Z",
        endAt: "2099-12-02T03:00:00.000Z",
        status: "active",
        cancelledAt: null,
        cancelReason: null,
        cancelledByAdmin: false,
        createdAt: "2026-12-02T01:00:00.000Z",
      },
      {
        id: "my-2",
        roomId: "r-a",
        roomName: "Phòng A",
        roomLocation: "Tầng 2",
        title: "Họp bị hủy",
        startAt: "2099-12-03T02:00:00.000Z",
        endAt: "2099-12-03T03:00:00.000Z",
        status: "cancelled",
        cancelledAt: "2026-12-02T02:00:00.000Z",
        cancelReason: "Bảo trì máy chiếu",
        cancelledByAdmin: true,
        createdAt: "2026-12-02T01:00:00.000Z",
      },
    ]);
    mockApi.cancelBooking.mockResolvedValue({ id: "my-1", status: "cancelled" });

    const { unmount } = render(<App />);
    await waitFor(() => expect(mockApi.fetchRooms).toHaveBeenCalled());

    fireEvent.click(screen.getAllByRole("button", { name: "Lịch phòng" })[0]);
    expect(screen.queryByRole("button", { name: /Quản lý phòng/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: "Lịch của tôi" })[0]);
    expect(await screen.findByText("Ôn thi giữa kỳ")).toBeInTheDocument();
    expect(screen.getByText(/Đã hủy bởi Admin/i)).toBeInTheDocument();
    expect(screen.getByText(/Bảo trì máy chiếu/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Hủy lịch/i }));
    await waitFor(() => expect(mockApi.cancelBooking).toHaveBeenCalledWith({ bookingId: "my-1" }));
    unmount();

    mockApi.getCurrentProfile.mockResolvedValue(ADMIN_PROFILE);
    render(<App />);
    await waitFor(() => expect(mockApi.fetchRooms).toHaveBeenCalled());
    fireEvent.click(screen.getAllByRole("button", { name: "Lịch phòng" })[0]);
    expect(await screen.findByRole("button", { name: /Quản lý phòng/i })).toBeInTheDocument();
  });
});
