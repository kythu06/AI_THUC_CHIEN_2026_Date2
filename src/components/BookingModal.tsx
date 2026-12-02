import { useEffect, useState, type FormEvent } from "react";
import { CLOSING_HOUR, HOURS_OF_DAY, formatHourLabel, getTodayHcmDate } from "../lib/time";
import { createBooking } from "../services/roombookApi";
import { RoomBookApiError, type MyBooking, type Room } from "../types/roombook";

interface BookingModalProps {
  isOpen: boolean;
  rooms: Room[];
  initialRoomId: string;
  initialDate: string;
  initialStartHour: number;
  onClose: () => void;
  onBooked: (booking: MyBooking) => void;
  onUnauthorized: () => void;
}

export function BookingModal({
  isOpen,
  rooms,
  initialRoomId,
  initialDate,
  initialStartHour,
  onClose,
  onBooked,
  onUnauthorized,
}: BookingModalProps) {
  const activeRooms = rooms.filter((r) => r.isActive);
  const [roomId, setRoomId] = useState(initialRoomId);
  const [date, setDate] = useState(initialDate);
  const [startHour, setStartHour] = useState(initialStartHour);
  const [endHour, setEndHour] = useState(Math.min(initialStartHour + 1, CLOSING_HOUR));
  const [title, setTitle] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    const availableRooms = rooms.filter((r) => r.isActive);
    const fallbackRoomId =
      availableRooms.find((r) => r.id === initialRoomId)?.id ?? availableRooms[0]?.id ?? "";
    setRoomId(fallbackRoomId);
    setDate(initialDate);
    setStartHour(initialStartHour);
    setEndHour(Math.min(initialStartHour + 1, CLOSING_HOUR));
    setError("");
  }, [isOpen, initialRoomId, initialDate, initialStartHour, rooms]);

  if (!isOpen) return null;

  const endHourOptions = Array.from(
    { length: CLOSING_HOUR - startHour },
    (_, idx) => startHour + 1 + idx,
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");

    if (!roomId) {
      setError("Hiện không có phòng nào đang mở để đặt.");
      return;
    }
    if (!title.trim()) {
      setError("Vui lòng nhập mục đích sử dụng phòng.");
      return;
    }

    setSubmitting(true);
    try {
      const booking = await createBooking({
        roomId,
        date,
        startHour,
        endHour,
        title: title.trim(),
      });
      setTitle("");
      onBooked(booking);
      onClose();
    } catch (err) {
      if (err instanceof RoomBookApiError) {
        if (err.status === 401) {
          onUnauthorized();
          return;
        }
        setError(err.message);
      } else {
        setError("Không thể tạo lịch đặt phòng. Vui lòng thử lại.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rb-modal-backdrop" onClick={onClose}>
      <div
        className="rb-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="rb-modal-head">
          <h2 id="booking-modal-title">Đặt phòng học</h2>
          <button
            type="button"
            className="rb-modal-close"
            aria-label="Đóng hộp thoại đặt phòng"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <form className="rb-form" onSubmit={handleSubmit}>
          <label className="rb-field">
            <span>Phòng học</span>
            <select
              value={roomId}
              onChange={(e) => setRoomId(e.target.value)}
              disabled={activeRooms.length === 0}
            >
              {activeRooms.length === 0 ? (
                <option value="">Không có phòng khả dụng</option>
              ) : (
                activeRooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.capacity} chỗ · {r.location})
                  </option>
                ))
              )}
            </select>
          </label>

          <label className="rb-field">
            <span>Ngày đặt</span>
            <input
              type="date"
              min={getTodayHcmDate()}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </label>

          <div className="rb-form-row">
            <label className="rb-field">
              <span>Giờ bắt đầu</span>
              <select
                value={startHour}
                onChange={(e) => {
                  const nextStart = Number(e.target.value);
                  setStartHour(nextStart);
                  if (endHour <= nextStart) {
                    setEndHour(Math.min(nextStart + 1, CLOSING_HOUR));
                  }
                }}
              >
                {HOURS_OF_DAY.map((h) => (
                  <option key={h} value={h}>
                    {formatHourLabel(h)}
                  </option>
                ))}
              </select>
            </label>

            <label className="rb-field">
              <span>Giờ kết thúc</span>
              <select
                value={endHour}
                onChange={(e) => setEndHour(Number(e.target.value))}
              >
                {endHourOptions.map((h) => (
                  <option key={h} value={h}>
                    {formatHourLabel(h)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="rb-field" htmlFor="booking-title">
            <span>Mục đích sử dụng</span>
            <input
              id="booking-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Học nhóm React, Họp đồ án..."
              required
            />
          </label>

          {error && (
            <div className="rb-form-error" role="alert">
              {error}
            </div>
          )}

          <div className="rb-modal-actions">
            <button type="button" className="rb-chip" onClick={onClose}>
              Đóng
            </button>
            <button
              type="submit"
              className="rb-btn rb-btn-navy"
              disabled={submitting || activeRooms.length === 0}
            >
              {submitting ? "Đang lưu..." : "Xác nhận đặt phòng"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
