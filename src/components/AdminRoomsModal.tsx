import { useState, type FormEvent } from "react";
import { adminUpsertRoom } from "../services/roombookApi";
import { RoomBookApiError, type Room } from "../types/roombook";

interface AdminRoomsModalProps {
  isOpen: boolean;
  rooms: Room[];
  onClose: () => void;
  onSaved: () => void;
  onUnauthorized: () => void;
}

export function AdminRoomsModal({
  isOpen,
  rooms,
  onClose,
  onSaved,
  onUnauthorized,
}: AdminRoomsModalProps) {
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [name, setName] = useState("");
  const [capacity, setCapacity] = useState("6");
  const [location, setLocation] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (!isOpen) return null;

  function startCreate() {
    setEditingId(undefined);
    setName("");
    setCapacity("6");
    setLocation("");
    setIsActive(true);
    setError("");
  }

  function startEdit(room: Room) {
    setEditingId(room.id);
    setName(room.name);
    setCapacity(String(room.capacity));
    setLocation(room.location);
    setIsActive(room.isActive);
    setError("");
  }

  async function toggleLock(room: Room) {
    setError("");
    setSubmitting(true);
    try {
      await adminUpsertRoom({
        id: room.id,
        name: room.name,
        capacity: room.capacity,
        location: room.location,
        isActive: !room.isActive,
      });
      onSaved();
    } catch (err) {
      if (err instanceof RoomBookApiError) {
        if (err.status === 401) {
          onUnauthorized();
          return;
        }
        setError(err.message);
      } else {
        setError("Không thể cập nhật trạng thái phòng.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    const parsedCap = Number(capacity);
    if (!name.trim() || !location.trim() || !Number.isInteger(parsedCap) || parsedCap <= 0) {
      setError("Vui lòng nhập tên, vị trí và sức chứa nguyên dương.");
      return;
    }

    setSubmitting(true);
    try {
      await adminUpsertRoom({
        id: editingId,
        name: name.trim(),
        capacity: parsedCap,
        location: location.trim(),
        isActive,
      });
      startCreate();
      onSaved();
    } catch (err) {
      if (err instanceof RoomBookApiError) {
        if (err.status === 401) {
          onUnauthorized();
          return;
        }
        setError(err.message);
      } else {
        setError("Không thể lưu thông tin phòng.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rb-modal-backdrop" onClick={onClose}>
      <div
        className="rb-modal rb-modal-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-rooms-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="rb-modal-head">
          <h2 id="admin-rooms-title">Quản lý phòng học (Admin)</h2>
          <button
            type="button"
            className="rb-modal-close"
            aria-label="Đóng quản lý phòng"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <div className="rb-admin-room-list">
          {rooms.map((r) => (
            <div key={r.id} className="rb-admin-room-row">
              <div>
                <strong>{r.name}</strong>
                <small>
                  {r.capacity} chỗ · {r.location} ·{" "}
                  {r.isActive ? "Đang mở" : "Đang tạm khóa"}
                </small>
              </div>
              <div className="rb-filter-group">
                <button type="button" className="rb-chip" onClick={() => startEdit(r)}>
                  Sửa
                </button>
                <button
                  type="button"
                  className={`rb-chip ${r.isActive ? "rb-chip-danger" : ""}`}
                  disabled={submitting}
                  onClick={() => toggleLock(r)}
                >
                  {r.isActive ? "Tạm khóa" : "Mở khóa"}
                </button>
              </div>
            </div>
          ))}
        </div>

        <form className="rb-form" onSubmit={handleSubmit}>
          <div className="rb-modal-subhead">
            <strong>{editingId ? "Cập nhật phòng" : "Thêm phòng mới"}</strong>
            {editingId && (
              <button type="button" className="rb-nav-link" onClick={startCreate}>
                + Chuyển sang thêm mới
              </button>
            )}
          </div>

          <div className="rb-form-row">
            <label className="rb-field">
              <span>Tên phòng</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Phòng D"
                required
              />
            </label>
            <label className="rb-field">
              <span>Sức chứa</span>
              <input
                type="number"
                min={1}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                required
              />
            </label>
          </div>

          <label className="rb-field">
            <span>Vị trí</span>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Tầng 4"
              required
            />
          </label>

          <label className="rb-checkbox">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            <span>Đang mở cho phép đặt phòng</span>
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
            <button type="submit" className="rb-btn rb-btn-navy" disabled={submitting}>
              {submitting ? "Đang lưu..." : editingId ? "Lưu thay đổi" : "Thêm phòng"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
