export type UserRole = "user" | "admin";

export type BookingStatus = "active" | "cancelled";

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
}

export interface Room {
  id: string;
  slug: string;
  name: string;
  capacity: number;
  location: string;
  isActive: boolean;
}

export interface PublicScheduleSlot {
  id: string;
  roomId: string;
  title: string;
  startAt: string;
  endAt: string;
  startHour: number;
  endHour: number;
  isOwner: boolean;
  bookerName: string | null;
  bookerEmail: string | null;
}

export interface MyBooking {
  id: string;
  roomId: string;
  roomName: string;
  roomLocation: string;
  title: string;
  startAt: string;
  endAt: string;
  status: BookingStatus;
  cancelledAt: string | null;
  cancelReason: string | null;
  cancelledByAdmin: boolean;
  createdAt: string;
}

export interface CreateBookingInput {
  roomId: string;
  date: string;
  startHour: number;
  endHour: number;
  title: string;
}

export interface CancelBookingInput {
  bookingId: string;
  reason?: string;
}

export interface UpsertRoomInput {
  id?: string;
  name: string;
  capacity: number;
  location: string;
  isActive: boolean;
}

export class RoomBookApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "RoomBookApiError";
    this.status = status;
    this.code = code;
  }
}
