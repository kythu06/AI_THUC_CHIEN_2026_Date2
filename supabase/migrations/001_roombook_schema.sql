-- RoomBook MVP Schema & Atomic RPCs (Asia/Ho_Chi_Minh, 07:00-21:00, 1h+ slots)
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- 1. Profiles (user/admin role protected from client escalation)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  display_name text NOT NULL,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.is_admin(uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = uid AND role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_display_name text;
BEGIN
  v_display_name := coalesce(
    nullif(btrim(new.raw_user_meta_data->>'display_name'), ''),
    split_part(coalesce(new.email, 'user'), '@', 1)
  );

  INSERT INTO public.profiles (id, email, display_name, role)
  VALUES (new.id, coalesce(new.email, ''), v_display_name, 'user')
  ON CONFLICT (id) DO NOTHING;

  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "profiles_select_self_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_self_or_admin"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (auth.uid() = id OR public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "profiles_update_display_name_only" ON public.profiles;
CREATE POLICY "profiles_update_display_name_only"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
  );

REVOKE INSERT, DELETE ON public.profiles FROM anon, authenticated;
REVOKE UPDATE (role, email, id, created_at) ON public.profiles FROM anon, authenticated;

-- 2. Rooms
CREATE TABLE IF NOT EXISTS public.rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL UNIQUE CHECK (length(btrim(name)) > 0),
  capacity integer NOT NULL CHECK (capacity > 0),
  location text NOT NULL CHECK (length(btrim(location)) > 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "rooms_select_all" ON public.rooms;
CREATE POLICY "rooms_select_all"
  ON public.rooms
  FOR SELECT
  TO anon, authenticated
  USING (true);

REVOKE INSERT, UPDATE, DELETE ON public.rooms FROM anon, authenticated;

INSERT INTO public.rooms (slug, name, capacity, location, is_active)
VALUES
  ('a', 'Phòng A', 6, 'Tầng 2', true),
  ('b', 'Phòng B', 10, 'Tầng 2', true),
  ('c', 'Phòng C', 4, 'Tầng 3', true)
ON CONFLICT (slug) DO NOTHING;

-- 3. Bookings with [start_at, end_at) anti-overlap constraint
CREATE TABLE IF NOT EXISTS public.bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (length(btrim(title)) > 0),
  start_at timestamptz NOT NULL,
  end_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
  cancelled_by uuid REFERENCES public.profiles(id),
  cancelled_at timestamptz,
  cancel_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT bookings_valid_range CHECK (end_at > start_at),
  CONSTRAINT bookings_hcm_integer_hours CHECK (
    EXTRACT(MINUTE FROM (start_at AT TIME ZONE 'Asia/Ho_Chi_Minh')) = 0
    AND EXTRACT(SECOND FROM (start_at AT TIME ZONE 'Asia/Ho_Chi_Minh')) = 0
    AND EXTRACT(MINUTE FROM (end_at AT TIME ZONE 'Asia/Ho_Chi_Minh')) = 0
    AND EXTRACT(SECOND FROM (end_at AT TIME ZONE 'Asia/Ho_Chi_Minh')) = 0
    AND EXTRACT(HOUR FROM (start_at AT TIME ZONE 'Asia/Ho_Chi_Minh')) >= 7
    AND (
      EXTRACT(HOUR FROM (end_at AT TIME ZONE 'Asia/Ho_Chi_Minh')) BETWEEN 8 AND 21
    )
    AND ((start_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = ((end_at - interval '1 second') AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)
  ),
  CONSTRAINT bookings_no_overlap EXCLUDE USING gist (
    room_id WITH =,
    tstzrange(start_at, end_at, '[)') WITH &&
  ) WHERE (status = 'active')
);

ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "bookings_select_owner_or_admin" ON public.bookings;
CREATE POLICY "bookings_select_owner_or_admin"
  ON public.bookings
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_admin(auth.uid()));

REVOKE INSERT, UPDATE, DELETE ON public.bookings FROM anon, authenticated;

-- 4. Public Schedule RPC (masks booker identity from guests & other users)
CREATE OR REPLACE FUNCTION public.get_public_schedule(target_date date)
RETURNS TABLE (
  id uuid,
  room_id uuid,
  title text,
  start_at timestamptz,
  end_at timestamptz,
  is_owner boolean,
  booker_name text,
  booker_email text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_admin boolean := coalesce(public.is_admin(auth.uid()), false);
BEGIN
  RETURN QUERY
  SELECT
    b.id,
    b.room_id,
    b.title,
    b.start_at,
    b.end_at,
    (v_uid IS NOT NULL AND b.user_id = v_uid) AS is_owner,
    CASE WHEN (v_admin OR (v_uid IS NOT NULL AND b.user_id = v_uid)) THEN p.display_name ELSE NULL END AS booker_name,
    CASE WHEN (v_admin OR (v_uid IS NOT NULL AND b.user_id = v_uid)) THEN p.email ELSE NULL END AS booker_email
  FROM public.bookings b
  JOIN public.profiles p ON p.id = b.user_id
  WHERE b.status = 'active'
    AND (b.start_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = target_date
  ORDER BY b.start_at ASC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_schedule(date) TO anon, authenticated;

-- 5. My Bookings RPC
CREATE OR REPLACE FUNCTION public.get_my_bookings()
RETURNS TABLE (
  id uuid,
  room_id uuid,
  room_name text,
  room_location text,
  title text,
  start_at timestamptz,
  end_at timestamptz,
  status text,
  cancelled_at timestamptz,
  cancel_reason text,
  cancelled_by_admin boolean,
  created_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED' USING ERRCODE = '28000';
  END IF;

  RETURN QUERY
  SELECT
    b.id,
    b.room_id,
    r.name AS room_name,
    r.location AS room_location,
    b.title,
    b.start_at,
    b.end_at,
    b.status,
    b.cancelled_at,
    b.cancel_reason,
    (b.cancelled_by IS NOT NULL AND b.cancelled_by <> b.user_id) AS cancelled_by_admin,
    b.created_at
  FROM public.bookings b
  JOIN public.rooms r ON r.id = b.room_id
  WHERE b.user_id = v_uid
  ORDER BY b.start_at DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_my_bookings() TO authenticated;

-- 6. Atomic Booking Creation RPC
CREATE OR REPLACE FUNCTION public.create_booking_atomic(
  p_room_id uuid,
  p_start_at timestamptz,
  p_end_at timestamptz,
  p_title text
)
RETURNS TABLE (
  id uuid,
  room_id uuid,
  room_name text,
  room_location text,
  title text,
  start_at timestamptz,
  end_at timestamptz,
  status text,
  cancelled_at timestamptz,
  cancel_reason text,
  cancelled_by_admin boolean,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_room public.rooms%ROWTYPE;
  v_clean_title text := btrim(coalesce(p_title, ''));
  v_booking public.bookings%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED' USING ERRCODE = '28000';
  END IF;

  IF v_clean_title = '' THEN
    RAISE EXCEPTION 'EMPTY_TITLE' USING ERRCODE = '22023';
  END IF;

  IF p_end_at <= p_start_at THEN
    RAISE EXCEPTION 'INVALID_TIME_RANGE' USING ERRCODE = '22023';
  END IF;

  IF p_start_at <= now() THEN
    RAISE EXCEPTION 'PAST_TIME_NOT_ALLOWED' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_room FROM public.rooms r WHERE r.id = p_room_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ROOM_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF NOT v_room.is_active THEN
    RAISE EXCEPTION 'ROOM_LOCKED' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.bookings (room_id, user_id, title, start_at, end_at, status)
  VALUES (p_room_id, v_uid, v_clean_title, p_start_at, p_end_at, 'active')
  RETURNING * INTO v_booking;

  RETURN QUERY
  SELECT
    v_booking.id,
    v_booking.room_id,
    v_room.name,
    v_room.location,
    v_booking.title,
    v_booking.start_at,
    v_booking.end_at,
    v_booking.status,
    v_booking.cancelled_at,
    v_booking.cancel_reason,
    false,
    v_booking.created_at;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_booking_atomic(uuid, timestamptz, timestamptz, text) TO authenticated;

-- 7. Atomic Cancellation RPC (owner or admin)
CREATE OR REPLACE FUNCTION public.cancel_booking_atomic(
  p_booking_id uuid,
  p_reason text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  room_id uuid,
  status text,
  cancelled_by uuid,
  cancelled_at timestamptz,
  cancel_reason text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_admin boolean := coalesce(public.is_admin(auth.uid()), false);
  v_booking public.bookings%ROWTYPE;
  v_clean_reason text := nullif(btrim(coalesce(p_reason, '')), '');
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED' USING ERRCODE = '28000';
  END IF;

  SELECT * INTO v_booking FROM public.bookings b WHERE b.id = p_booking_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'BOOKING_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF NOT v_admin AND v_booking.user_id <> v_uid THEN
    RAISE EXCEPTION 'FORBIDDEN_NOT_OWNER' USING ERRCODE = '42501';
  END IF;

  IF v_booking.status <> 'active' THEN
    RAISE EXCEPTION 'ALREADY_CANCELLED' USING ERRCODE = 'P0003';
  END IF;

  IF NOT v_admin AND v_booking.start_at <= now() THEN
    RAISE EXCEPTION 'CANNOT_CANCEL_STARTED_BOOKING' USING ERRCODE = 'P0004';
  END IF;

  IF v_admin AND v_booking.end_at <= now() THEN
    RAISE EXCEPTION 'CANNOT_CANCEL_ENDED_BOOKING' USING ERRCODE = 'P0004';
  END IF;

  UPDATE public.bookings b
  SET
    status = 'cancelled',
    cancelled_by = v_uid,
    cancelled_at = now(),
    cancel_reason = CASE WHEN v_admin THEN v_clean_reason ELSE coalesce(v_clean_reason, b.cancel_reason) END
  WHERE b.id = p_booking_id
  RETURNING * INTO v_booking;

  RETURN QUERY
  SELECT
    v_booking.id,
    v_booking.room_id,
    v_booking.status,
    v_booking.cancelled_by,
    v_booking.cancelled_at,
    v_booking.cancel_reason;
END;
$$;

GRANT EXECUTE ON FUNCTION public.cancel_booking_atomic(uuid, text) TO authenticated;

-- 8. Admin Room Upsert RPC
CREATE OR REPLACE FUNCTION public.admin_upsert_room(
  p_id uuid,
  p_name text,
  p_capacity integer,
  p_location text,
  p_is_active boolean
)
RETURNS public.rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_clean_name text := btrim(coalesce(p_name, ''));
  v_clean_location text := btrim(coalesce(p_location, ''));
  v_slug text;
  v_room public.rooms%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED' USING ERRCODE = '28000';
  END IF;

  IF NOT coalesce(public.is_admin(v_uid), false) THEN
    RAISE EXCEPTION 'FORBIDDEN_ADMIN_ONLY' USING ERRCODE = '42501';
  END IF;

  IF v_clean_name = '' OR v_clean_location = '' OR p_capacity IS NULL OR p_capacity <= 0 THEN
    RAISE EXCEPTION 'INVALID_ROOM_DATA' USING ERRCODE = '22023';
  END IF;

  IF p_id IS NULL THEN
    v_slug := regexp_replace(lower(v_clean_name), '[^a-z0-9]+', '-', 'g');
    v_slug := trim(both '-' FROM v_slug);
    IF v_slug = '' THEN
      v_slug := substr(gen_random_uuid()::text, 1, 8);
    END IF;

    INSERT INTO public.rooms (slug, name, capacity, location, is_active)
    VALUES (v_slug, v_clean_name, p_capacity, v_clean_location, coalesce(p_is_active, true))
    RETURNING * INTO v_room;
  ELSE
    UPDATE public.rooms r
    SET
      name = v_clean_name,
      capacity = p_capacity,
      location = v_clean_location,
      is_active = coalesce(p_is_active, r.is_active)
    WHERE r.id = p_id
    RETURNING * INTO v_room;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'ROOM_NOT_FOUND' USING ERRCODE = 'P0002';
    END IF;
  END IF;

  RETURN v_room;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_upsert_room(uuid, text, integer, text, boolean) TO authenticated;
