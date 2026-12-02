import { useState, type FormEvent } from "react";
import { signInWithEmail, signUpWithEmail } from "../services/roombookApi";
import { RoomBookApiError, type UserProfile } from "../types/roombook";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthenticated: (profile: UserProfile) => void;
}

export function AuthModal({ isOpen, onClose, onAuthenticated }: AuthModalProps) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (!isOpen) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!email.trim() || !password) {
      setError("Vui lòng nhập đầy đủ email và mật khẩu.");
      return;
    }

    setSubmitting(true);
    try {
      const profile =
        mode === "signin"
          ? await signInWithEmail(email, password)
          : await signUpWithEmail(email, password, displayName);
      onAuthenticated(profile);
      setPassword("");
      onClose();
    } catch (err) {
      if (err instanceof RoomBookApiError) {
        setError(err.message);
      } else {
        setError("Không thể đăng nhập. Vui lòng thử lại.");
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
        aria-labelledby="auth-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="rb-modal-head">
          <h2 id="auth-modal-title">
            {mode === "signin" ? "Đăng nhập RoomBook" : "Đăng ký RoomBook"}
          </h2>
          <button
            type="button"
            className="rb-modal-close"
            aria-label="Đóng hộp thoại đăng nhập"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <div className="rb-modal-tabs">
          <button
            type="button"
            className={`rb-chip ${mode === "signin" ? "active" : ""}`}
            onClick={() => {
              setMode("signin");
              setError("");
            }}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            className={`rb-chip ${mode === "signup" ? "active" : ""}`}
            onClick={() => {
              setMode("signup");
              setError("");
            }}
          >
            Đăng ký
          </button>
        </div>

        <form className="rb-form" onSubmit={handleSubmit}>
          {mode === "signup" && (
            <label className="rb-field">
              <span>Tên hiển thị</span>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Ví dụ: Nguyễn Văn A"
              />
            </label>
          )}

          <label className="rb-field">
            <span>Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
            />
          </label>

          <label className="rb-field">
            <span>Mật khẩu</span>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Ít nhất 6 ký tự"
            />
          </label>

          {error && (
            <div className="rb-form-error" role="alert">
              {error}
            </div>
          )}

          <div className="rb-modal-actions">
            <button type="button" className="rb-chip" onClick={onClose}>
              Hủy
            </button>
            <button
              type="submit"
              className="rb-btn rb-btn-navy"
              disabled={submitting}
            >
              {submitting
                ? "Đang xử lý..."
                : mode === "signin"
                  ? "Đăng nhập"
                  : "Tạo tài khoản"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
