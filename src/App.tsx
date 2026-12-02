import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { AdminRoomsModal } from "./components/AdminRoomsModal";
import { AuthModal } from "./components/AuthModal";
import { BookingModal } from "./components/BookingModal";
import { MyBookingsPanel } from "./components/MyBookingsPanel";
import { features } from "./data";
import { getSupabaseClient, isSupabaseConfigured } from "./lib/supabase";
import {
  HOURS_OF_DAY,
  formatHcmDateDisplay,
  formatHourLabel,
  getTodayHcmDate,
  isSlotInPast,
} from "./lib/time";
import {
  cancelBooking,
  fetchMyBookings,
  fetchPublicSchedule,
  fetchRooms,
  getCurrentProfile,
  signOut,
} from "./services/roombookApi";
import {
  RoomBookApiError,
  type MyBooking,
  type PublicScheduleSlot,
  type Room,
  type UserProfile,
} from "./types/roombook";
import "./App.css";

gsap.registerPlugin(ScrollTrigger);

type View = "overview" | "schedule" | "my-bookings" | "learning";

const IMAGES = {
  hero: "https://lh3.googleusercontent.com/aida-public/AB6AXuAOLWpCFHlZLUoxLjS0zyOxuOeXZxPej026bb4IA6PcAOryU6m2H4kJjM-aT9_KoznVlDY0L3E4Uu9fyXBfC6pQkO6T2i7f4HjA_03j0PxdSIrfqIPDizlJXoi1sl5j8U8DpTZ7c6TMi9Q0wk39D78P-RQtWdCA2CsfKipu1vSD8jttmHfNFh1N3wqG5Vm47tpu0Iaz9kcSH10igi9l0ke6CSgZTBLjy7nLAb0TRNrrXJI_aPFwkSUWIRVejpsnazw",
  roomA:
    "https://lh3.googleusercontent.com/aida-public/AB6AXuBNYg1_Rv_fvEEGvBaBj3V1-thJ1UPgoNN9EgYaH4UTI3pJiDNb-yRaRrazj5XA3e6mvsDydKpT7YHX1Lt08sNTsMGelGC2d1l7iKdmHcWB6XkjpAqn3AFF7gXvJMcgK9tJ9XVWvJkPxpM_puj90j6pXQC76Ks07UbNw4dc3NsHwe5oFKMKklrEyR-iWh51nAzCpjuH_8U2Qc-bMk-D8D8bQKqvZmmZWtr-dbWTIna1DxC4v9FZEGuf_6I9scfUYDo",
  roomC:
    "https://lh3.googleusercontent.com/aida-public/AB6AXuBCz79fMT4crxP8MwUSQCQrbvD3gkR5zXRedHWDmo9GOzQlA40kNjxX908a2VLuDKeb4R8qaLH3avTBqNERk3thETibZ2r1LaIJ0-88y6repB6HBtgiRtBhOxH8leyu4X5uCEuXQZyOgZcixLOi3oL5261SKlEKytecNUslG8NcY98wwnuvdlPvSLgYJteMqqhaRCQ9dB_5umWTyKE0LbS-vpxX5nE-fDSv04wZjAgXbubBsfZU_b2me7tcf_Uir1A",
};

const ROOM_IMAGE_POOL = [IMAGES.roomA, IMAGES.hero, IMAGES.roomC];
const SLOT_COLORS = ["mint", "violet", "blue", "sand"] as const;

function Icon({
  name,
  size = 20,
}: {
  name:
    | "search"
    | "arrow"
    | "compass"
    | "calendar"
    | "shield"
    | "room"
    | "grid"
    | "clock"
    | "pin"
    | "chevron-left"
    | "chevron-right"
    | "route"
    | "bookmark"
    | "user-check";
  size?: number;
}) {
  const props = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  switch (name) {
    case "search":
      return (
        <svg {...props}>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
      );
    case "arrow":
      return (
        <svg {...props}>
          <path d="M5 12h14" />
          <path d="m13 6 6 6-6 6" />
        </svg>
      );
    case "compass":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <polygon points="15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5 15.5 8.5" />
        </svg>
      );
    case "calendar":
      return (
        <svg {...props}>
          <rect x="3" y="4" width="18" height="17" rx="3" />
          <path d="M8 2v4M16 2v4M3 10h18" />
        </svg>
      );
    case "shield":
      return (
        <svg {...props}>
          <path d="M12 3 4 6v6c0 5 3.4 8.6 8 10 4.6-1.4 8-5 8-10V6l-8-3Z" />
          <path d="m9.5 12 1.8 1.8 3.7-3.8" />
        </svg>
      );
    case "room":
      return (
        <svg {...props}>
          <path d="M4 20V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v15" />
          <path d="M16 11h2a2 2 0 0 1 2 2v7" />
          <path d="M2 20h20" />
          <path d="M11 11h.01" />
        </svg>
      );
    case "grid":
      return (
        <svg {...props}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case "clock":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case "pin":
      return (
        <svg {...props}>
          <path d="M12 21s6-5.4 6-10a6 6 0 1 0-12 0c0 4.6 6 10 6 10Z" />
          <circle cx="12" cy="11" r="2" />
        </svg>
      );
    case "chevron-left":
      return (
        <svg {...props}>
          <path d="m15 18-6-6 6-6" />
        </svg>
      );
    case "chevron-right":
      return (
        <svg {...props}>
          <path d="m9 18 6-6-6-6" />
        </svg>
      );
    case "route":
      return (
        <svg {...props}>
          <circle cx="6" cy="18" r="2.5" />
          <circle cx="18" cy="6" r="2.5" />
          <path d="M8.5 18H14a3 3 0 0 0 0-6H10a3 3 0 0 1 0-6h5.5" />
        </svg>
      );
    case "bookmark":
      return (
        <svg {...props}>
          <path d="M6 4h12v17l-6-4-6 4V4Z" />
        </svg>
      );
    case "user-check":
      return (
        <svg {...props}>
          <circle cx="9" cy="8" r="3.5" />
          <path d="M3 19a6 6 0 0 1 12 0" />
          <path d="m16 11 2 2 4-4" />
        </svg>
      );
  }
}

function getInitials(profile: UserProfile | null): string {
  if (!profile) return "RB";
  const source = profile.displayName || profile.email;
  const words = source.trim().split(/\s+/);
  if (words.length >= 2) {
    return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function App() {
  const [view, setView] = useState<View>("overview");
  const [roomFilter, setRoomFilter] = useState("all");
  const [selectedDate, setSelectedDate] = useState(() => getTodayHcmDate());
  const [searchQuery, setSearchQuery] = useState("");
  const [notice, setNotice] = useState("");
  const [activeCardOffset, setActiveCardOffset] = useState(0);

  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(true);
  const [roomsError, setRoomsError] = useState("");

  const [schedule, setSchedule] = useState<PublicScheduleSlot[]>([]);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleError, setScheduleError] = useState("");

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [myBookings, setMyBookings] = useState<MyBooking[]>([]);
  const [myBookingsLoading, setMyBookingsLoading] = useState(false);
  const [myBookingsError, setMyBookingsError] = useState("");

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [adminRoomsOpen, setAdminRoomsOpen] = useState(false);
  const [bookingDraft, setBookingDraft] = useState<{
    open: boolean;
    roomId: string;
    startHour: number;
  }>({ open: false, roomId: "", startHour: 9 });
  const [pendingAction, setPendingAction] = useState<
    null | { type: "open-booking"; roomId: string; startHour: number }
  >(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const configured = isSupabaseConfigured();

  const loadRooms = useCallback(async () => {
    if (!configured) {
      setRoomsLoading(false);
      setRoomsError(
        "Chưa cấu hình kết nối Supabase Cloud (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).",
      );
      return;
    }
    setRoomsLoading(true);
    setRoomsError("");
    try {
      const data = await fetchRooms();
      setRooms(data);
    } catch (err) {
      setRoomsError(
        err instanceof Error ? err.message : "Không tải được danh sách phòng.",
      );
    } finally {
      setRoomsLoading(false);
    }
  }, [configured]);

  const loadSchedule = useCallback(
    async (dateStr: string) => {
      if (!configured) return;
      setScheduleLoading(true);
      setScheduleError("");
      try {
        const data = await fetchPublicSchedule(dateStr);
        setSchedule(data);
      } catch (err) {
        setScheduleError(
          err instanceof Error ? err.message : "Không tải được lịch phòng.",
        );
      } finally {
        setScheduleLoading(false);
      }
    },
    [configured],
  );

  const loadMyBookings = useCallback(async () => {
    if (!configured || !profile) {
      setMyBookings([]);
      return;
    }
    setMyBookingsLoading(true);
    setMyBookingsError("");
    try {
      const data = await fetchMyBookings();
      setMyBookings(data);
    } catch (err) {
      setMyBookingsError(
        err instanceof Error ? err.message : "Không tải được lịch của tôi.",
      );
    } finally {
      setMyBookingsLoading(false);
    }
  }, [configured, profile]);

  useEffect(() => {
    void loadRooms();
    if (!configured) return;

    let mounted = true;
    void getCurrentProfile().then((p) => {
      if (mounted) setProfile(p);
    });

    const client = getSupabaseClient();
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange(() => {
      void getCurrentProfile().then((p) => {
        if (mounted) setProfile(p);
      });
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [configured, loadRooms]);

  useEffect(() => {
    if (view === "schedule") {
      void loadSchedule(selectedDate);
    }
  }, [view, selectedDate, profile?.id, loadSchedule]);

  useEffect(() => {
    if (view === "my-bookings" && profile) {
      void loadMyBookings();
    }
  }, [view, profile, loadMyBookings]);

  useLayoutEffect(() => {
    const mm = gsap.matchMedia();
    const ctx = gsap.context(() => {
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        if (view === "overview") {
          const heroTl = gsap.timeline({ defaults: { ease: "power3.out" } });
          heroTl
            .from(".js-hero-bg", { scale: 1.08, duration: 1.2 })
            .from(
              ".js-hero-item",
              { y: 28, opacity: 0, duration: 0.75, stagger: 0.1 },
              "-=0.9",
            );
        }

        gsap.utils.toArray<HTMLElement>(".js-reveal").forEach((el) => {
          gsap.from(el, {
            y: 34,
            opacity: 0,
            duration: 0.75,
            ease: "power2.out",
            clearProps: "transform",
            scrollTrigger: {
              trigger: el,
              start: "top 86%",
              once: true,
            },
          });
        });

        gsap.utils.toArray<HTMLElement>(".js-stagger-group").forEach((group) => {
          const items = group.querySelectorAll(".js-stagger-item");
          if (!items.length) return;
          gsap.from(items, {
            y: 38,
            opacity: 0,
            scale: 0.97,
            duration: 0.7,
            stagger: 0.12,
            ease: "power2.out",
            clearProps: "transform",
            scrollTrigger: {
              trigger: group,
              start: "top 84%",
              once: true,
            },
          });
        });
      });
    }, rootRef);

    return () => {
      ctx.revert();
      mm.revert();
    };
  }, [view]);

  function navigateTo(nextView: View, nextRoomFilter = "all") {
    setView(nextView);
    setRoomFilter(nextRoomFilter);
    setNotice("");
    setAccountMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function scrollToSection(id: string) {
    if (view !== "overview") {
      setView("overview");
      setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
      }, 60);
      return;
    }
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  }

  function openBookingFlow(preferredRoomId = "", preferredStartHour = 9) {
    const activeRooms = rooms.filter((r) => r.isActive);
    const chosenRoomId =
      activeRooms.find((r) => r.id === preferredRoomId)?.id ??
      activeRooms[0]?.id ??
      "";

    if (!profile) {
      setPendingAction({
        type: "open-booking",
        roomId: chosenRoomId,
        startHour: preferredStartHour,
      });
      setAuthModalOpen(true);
      return;
    }

    setBookingDraft({
      open: true,
      roomId: chosenRoomId,
      startHour: preferredStartHour,
    });
  }

  function handleAuthenticated(nextProfile: UserProfile) {
    setProfile(nextProfile);
    setNotice(`Đã đăng nhập: ${nextProfile.displayName} (${nextProfile.role}).`);
    if (pendingAction?.type === "open-booking") {
      const nextDraft = pendingAction;
      setPendingAction(null);
      setBookingDraft({
        open: true,
        roomId: nextDraft.roomId,
        startHour: nextDraft.startHour,
      });
    }
  }

  async function handleSignOut() {
    await signOut();
    setProfile(null);
    setMyBookings([]);
    setAccountMenuOpen(false);
    setNotice("Đã đăng xuất khỏi tài khoản.");
  }

  async function handleCancelBooking(bookingId: string, isAdminAction = false) {
    let reason: string | undefined;
    if (isAdminAction) {
      const input = window.prompt("Lý do hủy lịch (tùy chọn):", "");
      if (input === null) return;
      reason = input.trim() || undefined;
    }

    try {
      await cancelBooking({ bookingId, reason });
      setNotice("Đã hủy lịch và mở lại khung giờ trống.");
      if (view === "schedule") {
        await loadSchedule(selectedDate);
      }
      if (view === "my-bookings") {
        await loadMyBookings();
      }
    } catch (err) {
      if (err instanceof RoomBookApiError && err.status === 401) {
        setAuthModalOpen(true);
        return;
      }
      setNotice(err instanceof Error ? err.message : "Không thể hủy lịch.");
    }
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredRooms = rooms.filter(
    (r) =>
      !normalizedQuery ||
      r.name.toLowerCase().includes(normalizedQuery) ||
      r.location.toLowerCase().includes(normalizedQuery) ||
      String(r.capacity).includes(normalizedQuery),
  );

  const featuredCards = [
    ...filteredRooms.map((r, idx) => ({
      id: r.id,
      badge: `${r.location} · ${r.capacity} chỗ`,
      title: r.name,
      subtitle: r.isActive ? "Sẵn sàng đặt theo giờ" : "Đang tạm khóa",
      location: r.location,
      image: ROOM_IMAGE_POOL[idx % ROOM_IMAGE_POOL.length],
    })),
    {
      id: "all",
      badge: formatHcmDateDisplay(selectedDate),
      title: "Xem lịch tất cả phòng",
      subtitle: "Khung giờ 07:00 – 21:00",
      location: "Tất cả phòng học",
      image: IMAGES.roomA,
    },
  ];

  const orderedFeatured =
    featuredCards.length > 1 && activeCardOffset > 0
      ? [
          ...featuredCards.slice(activeCardOffset % featuredCards.length),
          ...featuredCards.slice(0, activeCardOffset % featuredCards.length),
        ]
      : featuredCards;

  const tableRooms = filteredRooms.filter(
    (item) => roomFilter === "all" || item.id === roomFilter,
  );

  return (
    <div className="rb-page" ref={rootRef}>
      <header className="rb-header">
        <div className="rb-container rb-header-inner">
          <div className="rb-header-left">
            <button
              type="button"
              className="rb-logo"
              onClick={() => navigateTo("overview")}
            >
              RoomBook<span>.</span>
            </button>
            <nav className="rb-nav" aria-label="Điều hướng chính">
              <button
                type="button"
                className={`rb-nav-link ${view === "overview" ? "active" : ""}`}
                onClick={() => navigateTo("overview")}
              >
                Tổng quan
              </button>
              <button
                type="button"
                className="rb-nav-link"
                onClick={() => scrollToSection("rooms-showcase")}
              >
                Phòng học
              </button>
              <button
                type="button"
                className={`rb-nav-link ${view === "schedule" ? "active" : ""}`}
                onClick={() => navigateTo("schedule")}
              >
                Lịch phòng
              </button>
              <button
                type="button"
                className="rb-nav-link"
                onClick={() => scrollToSection("bento-features")}
              >
                Chức năng
              </button>
              <button
                type="button"
                className={`rb-nav-link ${view === "my-bookings" ? "active" : ""}`}
                onClick={() => navigateTo("my-bookings")}
              >
                Lịch của tôi
              </button>
            </nav>
          </div>

          <div className="rb-header-right">
            <label className="rb-search" aria-label="Tìm kiếm phòng học">
              <Icon name="search" size={16} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (view === "my-bookings" || view === "learning") {
                    setView("schedule");
                  }
                }}
                placeholder="Tìm phòng học, tầng, sức chứa..."
              />
            </label>
            <button
              type="button"
              className="rb-btn rb-btn-navy"
              onClick={() => openBookingFlow()}
            >
              Đặt phòng ngay
            </button>

            <div className="rb-account-wrap">
              <button
                type="button"
                className="rb-avatar-btn"
                title={
                  profile
                    ? `${profile.displayName} (${profile.role})`
                    : "Đăng nhập hoặc đăng ký tài khoản"
                }
                aria-label={profile ? "Menu tài khoản" : "Đăng nhập"}
                onClick={() => {
                  if (!profile) {
                    setAuthModalOpen(true);
                  } else {
                    setAccountMenuOpen((prev) => !prev);
                  }
                }}
              >
                {getInitials(profile)}
              </button>

              {profile && accountMenuOpen && (
                <div className="rb-account-menu" role="menu">
                  <div className="rb-account-info">
                    <strong>{profile.displayName}</strong>
                    <small>{profile.email}</small>
                    {profile.role === "admin" && (
                      <span className="rb-role-badge">Admin</span>
                    )}
                  </div>
                  <button
                    type="button"
                    className="rb-nav-link"
                    onClick={() => navigateTo("my-bookings")}
                  >
                    Lịch của tôi
                  </button>
                  <button
                    type="button"
                    className="rb-nav-link"
                    onClick={() => navigateTo("learning")}
                  >
                    Lộ trình
                  </button>
                  <button
                    type="button"
                    className="rb-nav-link"
                    onClick={() => void handleSignOut()}
                  >
                    Đăng xuất
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <nav className="rb-mobile-nav" aria-label="Điều hướng di động">
        <button
          type="button"
          className={`rb-chip ${view === "overview" ? "active" : ""}`}
          onClick={() => navigateTo("overview")}
        >
          Tổng quan
        </button>
        <button
          type="button"
          className={`rb-chip ${view === "schedule" ? "active" : ""}`}
          onClick={() => navigateTo("schedule")}
        >
          Lịch phòng
        </button>
        <button
          type="button"
          className={`rb-chip ${view === "my-bookings" ? "active" : ""}`}
          onClick={() => navigateTo("my-bookings")}
        >
          Lịch của tôi
        </button>
      </nav>

      <main className="rb-main">
        <div className="rb-container">
          {view === "overview" && (
            <div className="rb-stack">
              {/* 1. Hero Section */}
              <section className="rb-hero">
                <div
                  className="rb-hero-bg js-hero-bg"
                  style={{ backgroundImage: `url(${IMAGES.hero})` }}
                />
                <div className="rb-hero-overlay" />
                <div className="rb-hero-content">
                  <div className="rb-hero-pill js-hero-item">
                    <span className="rb-hero-dot" />
                    <span>Campus Edition · MVP</span>
                  </div>
                  <div className="rb-hero-title-row js-hero-item">
                    <h1 className="rb-hero-title">ROOMBOOK</h1>
                    <span className="rb-hero-badge">Khuôn viên số</span>
                  </div>
                  <p className="rb-hero-sub js-hero-item">
                    Đúng phòng. Đúng giờ. Sẵn sàng cộng tác. RoomBook giúp sinh
                    viên tìm phòng, xem lịch và đặt không gian cho buổi học nhóm
                    tiếp theo.
                  </p>
                  <div className="rb-hero-actions js-hero-item">
                    <button
                      type="button"
                      className="rb-btn rb-btn-white"
                      onClick={() => openBookingFlow()}
                    >
                      <span>Đặt phòng ngay</span>
                      <Icon name="arrow" size={16} />
                    </button>
                    <button
                      type="button"
                      className="rb-btn rb-btn-glass"
                      onClick={() => navigateTo("schedule")}
                    >
                      Xem lịch phòng
                    </button>
                  </div>
                </div>
              </section>

              {/* 2. Value Proposition & Stacked Feature Cards */}
              <section className="rb-split">
                <div className="js-reveal">
                  <div className="rb-eyebrow">
                    <span className="rb-eyebrow-line" />
                    <span>Tiện ích tối ưu</span>
                  </div>
                  <h2 className="rb-h2">
                    Tại sao sinh viên chọn RoomBook cho mỗi buổi học nhóm
                  </h2>
                  <p className="rb-lead">
                    Từ không gian yên tĩnh đến phòng thảo luận nhóm, RoomBook
                    giúp tìm phòng theo nhu cầu, kiểm tra lịch trống và ngăn
                    trùng giờ chính xác ở tầng cơ sở dữ liệu.
                  </p>
                  <div className="rb-icon-pills" aria-hidden="true">
                    <span className="rb-icon-circle">
                      <Icon name="compass" size={18} />
                    </span>
                    <span className="rb-icon-circle">
                      <Icon name="calendar" size={18} />
                    </span>
                    <span className="rb-icon-circle">
                      <Icon name="shield" size={18} />
                    </span>
                  </div>
                  <div className="rb-stats">
                    <div>
                      <span className="rb-stat-icon">
                        <Icon name="room" size={16} />
                      </span>
                      <div className="rb-stat-val">
                        {roomsLoading ? "..." : `${rooms.length} Phòng`}
                      </div>
                      <div className="rb-stat-label">Đồng bộ trực tiếp DB</div>
                    </div>
                    <div>
                      <span className="rb-stat-icon">
                        <Icon name="grid" size={16} />
                      </span>
                      <div className="rb-stat-val">6 Mô-đun</div>
                      <div className="rb-stat-label">Nghiệp vụ MVP thật</div>
                    </div>
                    <div>
                      <span className="rb-stat-icon">
                        <Icon name="clock" size={16} />
                      </span>
                      <div className="rb-stat-val">07–21h</div>
                      <div className="rb-stat-label">Theo giờ Việt Nam</div>
                    </div>
                  </div>
                </div>

                <div className="rb-feature-stack js-stagger-group">
                  {features.slice(0, 3).map((item, idx) => (
                    <article
                      key={item.title}
                      className="rb-slate-card js-stagger-item"
                    >
                      <div className="rb-slate-icon-box">
                        <Icon
                          name={
                            idx === 0
                              ? "search"
                              : idx === 1
                                ? "calendar"
                                : "clock"
                          }
                          size={24}
                        />
                      </div>
                      <div>
                        <h3>{item.title}</h3>
                        <p>{item.description}</p>
                      </div>
                    </article>
                  ))}
                </div>
              </section>

              {/* 3. Featured Rooms Showcase */}
              <section id="rooms-showcase" className="rb-showcase js-reveal">
                <div className="rb-showcase-head">
                  <div>
                    <div className="rb-eyebrow">
                      <span>Không gian học tập</span>
                    </div>
                    <h2 className="rb-h2" style={{ marginBottom: 0 }}>
                      Không gian học nổi bật
                    </h2>
                  </div>
                  <p>
                    Từ phòng cá nhân yên tĩnh đến phòng họp nhóm lớn, chọn nơi
                    phù hợp nhất cho nhu cầu trao đổi chuyên đề của bạn.
                  </p>
                </div>

                {roomsError && (
                  <div className="rb-notice" role="status">
                    <span>{roomsError}</span>
                  </div>
                )}

                <div className="rb-room-grid js-stagger-group">
                  {orderedFeatured.length > 0 ? (
                    orderedFeatured.map((card) => (
                      <button
                        key={card.id}
                        type="button"
                        className="rb-room-card js-stagger-item"
                        onClick={() => navigateTo("schedule", card.id)}
                      >
                        <div
                          className="rb-room-card-bg"
                          style={{ backgroundImage: `url(${card.image})` }}
                        />
                        <div className="rb-room-card-grad" />
                        <div className="rb-room-card-top">
                          <span className="rb-room-pill">{card.badge}</span>
                        </div>
                        <div className="rb-room-card-bottom">
                          <h3>{card.title}</h3>
                          <p>{card.subtitle}</p>
                          <span className="rb-room-loc">
                            <Icon name="pin" size={14} />
                            <span>{card.location}</span>
                          </span>
                        </div>
                      </button>
                    ))
                  ) : (
                    <p style={{ gridColumn: "1 / -1", color: "var(--slate)" }}>
                      Không tìm thấy phòng phù hợp với từ khóa "{searchQuery}".
                    </p>
                  )}
                </div>

                <div className="rb-showcase-foot">
                  <button
                    type="button"
                    className="rb-btn rb-btn-navy"
                    onClick={() => navigateTo("schedule")}
                  >
                    Xem lịch phòng
                  </button>
                  <div className="rb-arrow-group">
                    <button
                      type="button"
                      className="rb-circle-arrow"
                      aria-label="Xoay thẻ phòng sang trái"
                      onClick={() =>
                        setActiveCardOffset((prev) =>
                          prev === 0 ? featuredCards.length - 1 : prev - 1,
                        )
                      }
                    >
                      <Icon name="chevron-left" size={18} />
                    </button>
                    <button
                      type="button"
                      className="rb-circle-arrow"
                      aria-label="Xoay thẻ phòng sang phải"
                      onClick={() =>
                        setActiveCardOffset(
                          (prev) => (prev + 1) % featuredCards.length,
                        )
                      }
                    >
                      <Icon name="chevron-right" size={18} />
                    </button>
                  </div>
                </div>
              </section>

              {/* 4. Capabilities & Roadmap Bento */}
              <section
                id="bento-features"
                className="rb-bento js-stagger-group"
              >
                <div className="rb-bento-slate js-stagger-item">
                  <div>
                    <span className="rb-bento-icon-soft">
                      <Icon name="route" size={20} />
                    </span>
                    <h3>Chức năng &amp; Lộ trình</h3>
                    <p>
                      Kết nối xác thực Email/Mật khẩu, lịch trống theo thời gian
                      thực, chống trùng đồng thời ở PostgreSQL và quản lý lịch cá
                      nhân.
                    </p>
                  </div>
                  <div style={{ paddingTop: 24 }}>
                    <button
                      type="button"
                      className="rb-btn rb-btn-navy"
                      onClick={() => navigateTo("learning")}
                    >
                      Xem tất cả chức năng
                    </button>
                  </div>
                </div>

                <article className="rb-bento-photo js-stagger-item">
                  <div
                    className="rb-bento-photo-bg"
                    style={{ backgroundImage: `url(${IMAGES.roomA})` }}
                  />
                  <div className="rb-bento-photo-grad" />
                  <span className="rb-bento-badge">
                    <Icon name="clock" size={20} />
                  </span>
                  <div className="rb-bento-photo-text">
                    <h4>{features[2].title}</h4>
                    <p>{features[2].description}</p>
                  </div>
                </article>

                <article className="rb-bento-photo js-stagger-item">
                  <div
                    className="rb-bento-photo-bg"
                    style={{ backgroundImage: `url(${IMAGES.roomC})` }}
                  />
                  <div className="rb-bento-photo-grad" />
                  <span className="rb-bento-badge">
                    <Icon name="bookmark" size={20} />
                  </span>
                  <div className="rb-bento-photo-text">
                    <h4>Quản lý &amp; Lưu lịch</h4>
                    <p>
                      Xem lại các lịch đã đặt, hủy khi kế hoạch thay đổi và kết
                      nối API/database để lưu dữ liệu bền vững.
                    </p>
                  </div>
                </article>
              </section>

              {/* 5. 3-Step Booking */}
              <section className="rb-steps-section js-reveal">
                <div className="rb-eyebrow" style={{ justifyContent: "center" }}>
                  <span>Quy trình đơn giản</span>
                </div>
                <h2 className="rb-h2">Đặt phòng dễ dàng chỉ với 3 bước.</h2>

                <div className="rb-steps-grid js-stagger-group">
                  <div className="rb-step-item js-stagger-item">
                    <span className="rb-step-circle">
                      <Icon name="search" size={26} />
                    </span>
                    <h3>1. Tìm không gian</h3>
                    <p>Xem phòng theo nhu cầu, sức chứa và vị trí tầng học.</p>
                  </div>
                  <div className="rb-step-item js-stagger-item">
                    <span className="rb-step-circle">
                      <Icon name="calendar" size={26} />
                    </span>
                    <h3>2. Chọn thời gian</h3>
                    <p>Kiểm tra lịch trống trước khi đặt để tránh chồng chéo.</p>
                  </div>
                  <div className="rb-step-item js-stagger-item">
                    <span className="rb-step-circle">
                      <Icon name="user-check" size={26} />
                    </span>
                    <h3>3. Quản lý lịch hẹn</h3>
                    <p>Xem và hủy lịch của mình linh hoạt khi cần thiết.</p>
                  </div>
                </div>
              </section>
            </div>
          )}

          {view === "schedule" && (
            <div className="js-reveal">
              <div className="rb-subpage-head">
                <div className="rb-eyebrow">
                  <span className="rb-eyebrow-line" />
                  <span>Lịch phòng trực tiếp · Asia/Ho_Chi_Minh</span>
                </div>
                <h1>Lịch phòng</h1>
                <p>
                  Ngày {formatHcmDateDisplay(selectedDate)} · Bấm vào ô trống (+)
                  để đặt phòng theo đơn vị 1 giờ (07:00–21:00).
                </p>
              </div>

              <div className="rb-toolbar">
                <div className="rb-filter-group" role="group" aria-label="Lọc theo phòng">
                  <button
                    type="button"
                    className={`rb-chip ${roomFilter === "all" ? "active" : ""}`}
                    onClick={() => setRoomFilter("all")}
                  >
                    Tất cả phòng
                  </button>
                  {rooms.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`rb-chip ${roomFilter === item.id ? "active" : ""}`}
                      onClick={() => setRoomFilter(item.id)}
                    >
                      {item.name}
                    </button>
                  ))}
                </div>

                <div className="rb-filter-group">
                  <label className="rb-date-label">
                    <span className="sr-only">Chọn ngày</span>
                    <input
                      type="date"
                      className="rb-date-input"
                      aria-label="Chọn ngày xem lịch"
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                    />
                  </label>
                  {profile?.role === "admin" && (
                    <button
                      type="button"
                      className="rb-chip"
                      onClick={() => setAdminRoomsOpen(true)}
                    >
                      Quản lý phòng
                    </button>
                  )}
                  <button
                    type="button"
                    className="rb-btn rb-btn-navy"
                    onClick={() =>
                      openBookingFlow(roomFilter === "all" ? "" : roomFilter, 9)
                    }
                  >
                    Đặt phòng ngay
                  </button>
                </div>
              </div>

              {(notice || roomsError || scheduleError) && (
                <div className="rb-notice" role="status">
                  <span>{scheduleError || roomsError || notice}</span>
                  {notice && !scheduleError && !roomsError && (
                    <button
                      type="button"
                      aria-label="Đóng thông báo"
                      onClick={() => setNotice("")}
                    >
                      ×
                    </button>
                  )}
                </div>
              )}

              <div className="rb-table-card">
                {scheduleLoading || roomsLoading ? (
                  <p className="rb-table-state">Đang tải lịch phòng từ server...</p>
                ) : tableRooms.length === 0 ? (
                  <p className="rb-table-state">
                    Không có phòng nào khớp với bộ lọc hiện tại.
                  </p>
                ) : (
                  <table className="rb-table">
                    <caption>
                      Lịch phòng ngày {formatHcmDateDisplay(selectedDate)} —
                      khung 07:00–21:00
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">Phòng / giờ</th>
                        {HOURS_OF_DAY.map((hour) => (
                          <th scope="col" key={hour}>
                            {formatHourLabel(hour)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {tableRooms.map((item, roomIdx) => (
                        <tr key={item.id}>
                          <th scope="row">
                            <strong>{item.name}</strong>
                            <small>
                              {item.capacity} chỗ · {item.location}
                            </small>
                            {!item.isActive && (
                              <span className="rb-room-locked-badge">
                                Tạm khóa
                              </span>
                            )}
                          </th>
                          {HOURS_OF_DAY.map((hour) => {
                            const booking = schedule.find(
                              (b) =>
                                b.roomId === item.id &&
                                b.startHour <= hour &&
                                hour < b.endHour,
                            );
                            const past = isSlotInPast(selectedDate, hour);
                            const color =
                              SLOT_COLORS[roomIdx % SLOT_COLORS.length];

                            if (booking) {
                              const canCancelHere =
                                (booking.isOwner ||
                                  profile?.role === "admin") &&
                                booking.startHour === hour &&
                                !past;

                              return (
                                <td key={hour}>
                                  <div className={`rb-slot ${color}`}>
                                    <strong>{booking.title}</strong>
                                    <small>
                                      {formatHourLabel(booking.startHour)}–
                                      {formatHourLabel(booking.endHour)}
                                    </small>
                                    {booking.bookerName && (
                                      <small>{booking.bookerName}</small>
                                    )}
                                    {canCancelHere && (
                                      <button
                                        type="button"
                                        className="rb-slot-cancel-btn"
                                        onClick={() =>
                                          void handleCancelBooking(
                                            booking.id,
                                            profile?.role === "admin" &&
                                              !booking.isOwner,
                                          )
                                        }
                                      >
                                        Hủy
                                      </button>
                                    )}
                                  </div>
                                </td>
                              );
                            }

                            if (!item.isActive || past) {
                              return (
                                <td key={hour}>
                                  <span className="rb-empty-slot">—</span>
                                </td>
                              );
                            }

                            return (
                              <td key={hour}>
                                <button
                                  type="button"
                                  className="rb-slot-book-btn"
                                  aria-label={`Đặt ${item.name} lúc ${formatHourLabel(hour)}`}
                                  onClick={() => openBookingFlow(item.id, hour)}
                                >
                                  +
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="rb-panel-grid">
                <article className="rb-panel">
                  <h3>Quy tắc đặt &amp; chống trùng</h3>
                  <p>
                    Đơn vị 1 giờ (07:00–21:00 theo giờ Việt Nam). Khoảng nửa mở
                    [start, end) cho phép lịch liền kề và chặn trùng ở database.
                  </p>
                </article>
                <article className="rb-panel">
                  <h3>Quyền sở hữu &amp; Hủy lịch</h3>
                  <p>
                    Người đặt chỉ hủy được lịch của mình trước giờ bắt đầu.
                    Admin có quyền hủy mọi lịch đang hoạt động và khóa/mở phòng.
                  </p>
                </article>
              </div>
            </div>
          )}

          {view === "my-bookings" && (
            <div className="js-reveal">
              {notice && (
                <div className="rb-notice" role="status">
                  <span>{notice}</span>
                  <button
                    type="button"
                    aria-label="Đóng thông báo"
                    onClick={() => setNotice("")}
                  >
                    ×
                  </button>
                </div>
              )}
              <MyBookingsPanel
                bookings={myBookings}
                loading={myBookingsLoading}
                error={myBookingsError}
                isSignedIn={Boolean(profile)}
                onOpenAuth={() => setAuthModalOpen(true)}
                onCancel={(id) => handleCancelBooking(id, false)}
                onRefresh={() => void loadMyBookings()}
              />
            </div>
          )}

          {view === "learning" && (
            <div className="rb-stack" style={{ gap: 48 }}>
              <div className="rb-subpage-head js-reveal">
                <div className="rb-eyebrow">
                  <span className="rb-eyebrow-line" />
                  <span>Learn by building</span>
                </div>
                <h1>Từ bản giới thiệu đến chức năng chạy thật.</h1>
                <p>
                  Dùng chính RoomBook để thực hành theo slide, với đầu ra rõ
                  ràng ở mỗi chặng.
                </p>
              </div>

              <section className="rb-grid-3 js-stagger-group">
                <article className="rb-card-white js-stagger-item">
                  <span className="rb-tag">Điểm xuất phát</span>
                  <h2>React starter</h2>
                  <p>Trang giới thiệu và lịch minh họa có bộ lọc.</p>
                  <ul>
                    <li>UI chuẩn Stitch + GSAP</li>
                    <li>Đã nối Supabase Auth &amp; PostgreSQL</li>
                    <li>Không dùng mock persistence</li>
                  </ul>
                </article>
                <article className="rb-card-white js-stagger-item">
                  <span className="rb-tag">Slot 3 · Spec-v1</span>
                  <h2>Làm rõ và thiết kế</h2>
                  <p>Rà soát yêu cầu với AI trước khi triển khai.</p>
                  <ul>
                    <li>PRD, user story, tiêu chí nghiệm thu</li>
                    <li>Quy tắc trùng giờ và quyền sở hữu</li>
                    <li>Luồng UI / API / dữ liệu, quyết định thiết kế</li>
                  </ul>
                </article>
                <article className="rb-card-white js-stagger-item">
                  <span className="rb-tag">Slot 4 · MVP-v1</span>
                  <h2>Triển khai và xác minh</h2>
                  <p>Hoàn thành một luồng xuyên suốt bằng AI agent.</p>
                  <ul>
                    <li>UI kết nối API và dữ liệu thật</li>
                    <li>Review diff, kiểm tra và lưu bằng chứng</li>
                    <li>Tái sử dụng Skill, dùng Plugin và MCP</li>
                  </ul>
                </article>
              </section>

              <section className="js-reveal">
                <div className="rb-eyebrow">
                  <span className="rb-eyebrow-line" />
                  <span>Phạm vi sản phẩm</span>
                </div>
                <h2 className="rb-h2">6 chức năng cốt lõi.</h2>
                <div className="rb-grid-3 js-stagger-group">
                  {features.map((item) => (
                    <article
                      key={item.title}
                      className="rb-card-white js-stagger-item"
                    >
                      <span className="rb-tag">{item.icon}</span>
                      <h3>{item.title}</h3>
                      <p>{item.description}</p>
                      <div className="rb-rule-foot">{item.rule}</div>
                    </article>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>
      </main>

      <footer className="rb-footer">
        <div className="rb-container">
          <div className="rb-footer-grid">
            <div>
              <div className="rb-logo" style={{ marginBottom: 10 }}>
                RoomBook<span>.</span>
              </div>
              <p style={{ fontSize: 13.5, color: "var(--slate-muted)" }}>
                Không gian tốt, ý tưởng hay. Nền tảng tra cứu và đặt phòng học
                nhóm cho sinh viên — React + Supabase + Vercel.
              </p>
            </div>
            <div>
              <h4>Phòng học</h4>
              <ul>
                {rooms.map((r) => (
                  <li key={r.id}>
                    {r.name} · {r.capacity} chỗ · {r.location}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h4>Điều hướng</h4>
              <ul>
                <li>
                  <button
                    type="button"
                    className="rb-nav-link"
                    onClick={() => navigateTo("overview")}
                  >
                    Tổng quan
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    className="rb-nav-link"
                    onClick={() => navigateTo("schedule")}
                  >
                    Lịch phòng
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    className="rb-nav-link"
                    onClick={() => navigateTo("my-bookings")}
                  >
                    Lịch của tôi
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    className="rb-nav-link"
                    onClick={() => navigateTo("learning")}
                  >
                    Lộ trình
                  </button>
                </li>
              </ul>
            </div>
            <div>
              <h4>Phạm vi MVP</h4>
              <ul>
                <li>Auth Email + Mật khẩu</li>
                <li>Chống trùng DB [start, end)</li>
                <li>Phân quyền User &amp; Admin</li>
              </ul>
            </div>
          </div>
          <div className="rb-footer-bottom">
            <span>© 2026 RoomBook · React + Supabase + Vercel.</span>
            <span>Thiết kế trên Google Stitch · Hiệu ứng GSAP ScrollTrigger</span>
          </div>
        </div>
      </footer>

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => {
          setAuthModalOpen(false);
          setPendingAction(null);
        }}
        onAuthenticated={handleAuthenticated}
      />

      <BookingModal
        isOpen={bookingDraft.open}
        rooms={rooms}
        initialRoomId={bookingDraft.roomId}
        initialDate={selectedDate}
        initialStartHour={bookingDraft.startHour}
        onClose={() => setBookingDraft((prev) => ({ ...prev, open: false }))}
        onBooked={(created) => {
          setNotice(
            `Đã đặt ${created.roomName} (${created.title}) thành công.`,
          );
          if (view === "schedule") {
            void loadSchedule(selectedDate);
          }
          if (view === "my-bookings") {
            void loadMyBookings();
          }
        }}
        onUnauthorized={() => {
          setBookingDraft((prev) => ({ ...prev, open: false }));
          setProfile(null);
          setAuthModalOpen(true);
        }}
      />

      <AdminRoomsModal
        isOpen={adminRoomsOpen}
        rooms={rooms}
        onClose={() => setAdminRoomsOpen(false)}
        onSaved={() => {
          void loadRooms();
          setNotice("Đã cập nhật danh sách phòng.");
        }}
        onUnauthorized={() => {
          setAdminRoomsOpen(false);
          setProfile(null);
          setAuthModalOpen(true);
        }}
      />
    </div>
  );
}

export default App;
