import { useState } from "react";
import {
  formatHcmDateDisplay,
  formatHourLabel,
  formatUtcToHcmDate,
  formatUtcToHcmHour,
} from "../lib/time";
import type { MyBooking } from "../types/roombook";

interface MyBookingsPanelProps {
  bookings: MyBooking[];
  loading: boolean;
  error: string;
  isSignedIn: boolean;
  onOpenAuth: () => void;
  onCancel: (bookingId: string) => Promise<void>;
  onRefresh: () => void;
}

export function MyBookingsPanel({
  bookings,
  loading,
  error,
  isSignedIn,
  onOpenAuth,
  onCancel,
  onRefresh,
}: MyBookingsPanelProps) {
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  if (!isSignedIn) {
    return (
      <div className="rb-panel" style={{ marginTop: 24 }}>
        <h3>Vui lòng đăng nhập để xem lịch của bạn</h3>
        <p style={{ marginBottom: 16 }}>
          Danh sách lịch sắp tới và lịch sử hủy chỉ hiển thị cho tài khoản đã xác thực.
        </p>
        <button type="button" className="rb-btn rb-btn-navy" onClick={onOpenAuth}>
          Đăng nhập ngay
        </button>
      </div>
    );
  }

  const nowMs = Date.now();
  const upcoming = bookings.filter(
    (b) => b.status === "active" && new Date(b.endAt).getTime() > nowMs,
  );
  const history = bookings.filter(
    (b) => b.status === "cancelled" || new Date(b.endAt).getTime() <= nowMs,
  );

  async function handleCancelClick(bookingId: string) {
    setCancellingId(bookingId);
    try {
      await onCancel(bookingId);
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <div className="rb-stack" style={{ gap: 28 }}>
      <div className="rb-toolbar" style={{ marginBottom: 0 }}>
        <div className="rb-subpage-head" style={{ marginBottom: 0 }}>
          <div className="rb-eyebrow">
            <span className="rb-eyebrow-line" />
            <span>Quản lý đặt phòng cá nhân</span>
          </div>
          <h1>Lịch của tôi</h1>
          <p>Theo dõi lịch sắp tới, hủy khi kế hoạch thay đổi và xem lại lịch sử.</p>
        </div>
        <button type="button" className="rb-chip" onClick={onRefresh} disabled={loading}>
          {loading ? "Đang tải..." : "Làm mới"}
        </button>
      </div>

      {error && (
        <div className="rb-form-error" role="alert">
          {error}
        </div>
      )}

      <section className="rb-panel">
        <h3 style={{ marginBottom: 14 }}>Lịch sắp tới ({upcoming.length})</h3>
        {upcoming.length === 0 ? (
          <p>Bạn chưa có lịch đặt phòng sắp tới nào.</p>
        ) : (
          <div className="rb-my-list">
            {upcoming.map((item) => {
              const dateLabel = formatHcmDateDisplay(formatUtcToHcmDate(item.startAt));
              const startLabel = formatHourLabel(formatUtcToHcmHour(item.startAt));
              const endLabel = formatHourLabel(formatUtcToHcmHour(item.endAt));
              const canCancel = new Date(item.startAt).getTime() > nowMs;

              return (
                <article key={item.id} className="rb-my-item">
                  <div>
                    <div className="rb-my-meta">
                      <span className="rb-tag">Đang hoạt động</span>
                      <span>
                        {item.roomName} · {item.roomLocation}
                      </span>
                    </div>
                    <h4>{item.title}</h4>
                    <p>
                      {dateLabel} · {startLabel}–{endLabel}
                    </p>
                  </div>
                  {canCancel && (
                    <button
                      type="button"
                      className="rb-chip rb-chip-danger"
                      disabled={cancellingId === item.id}
                      onClick={() => handleCancelClick(item.id)}
                    >
                      {cancellingId === item.id ? "Đang hủy..." : "Hủy lịch"}
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="rb-panel">
        <h3 style={{ marginBottom: 14 }}>Lịch sử &amp; Đã hủy ({history.length})</h3>
        {history.length === 0 ? (
          <p>Chưa có lịch sử hoặc lịch đã hủy.</p>
        ) : (
          <div className="rb-my-list">
            {history.map((item) => {
              const dateLabel = formatHcmDateDisplay(formatUtcToHcmDate(item.startAt));
              const startLabel = formatHourLabel(formatUtcToHcmHour(item.startAt));
              const endLabel = formatHourLabel(formatUtcToHcmHour(item.endAt));

              return (
                <article key={item.id} className="rb-my-item muted">
                  <div>
                    <div className="rb-my-meta">
                      <span className="rb-tag">
                        {item.status === "cancelled"
                          ? item.cancelledByAdmin
                            ? "Đã hủy bởi Admin"
                            : "Đã hủy"
                          : "Đã hoàn thành"}
                      </span>
                      <span>
                        {item.roomName} · {item.roomLocation}
                      </span>
                    </div>
                    <h4>{item.title}</h4>
                    <p>
                      {dateLabel} · {startLabel}–{endLabel}
                    </p>
                    {item.cancelReason && (
                      <p className="rb-cancel-reason">Lý do: {item.cancelReason}</p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
