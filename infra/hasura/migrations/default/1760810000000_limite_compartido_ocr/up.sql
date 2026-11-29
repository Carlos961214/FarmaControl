CREATE TABLE public.ocr_rate_limit (
  user_id uuid PRIMARY KEY REFERENCES public.usuario(id) ON DELETE CASCADE,
  window_started_at timestamptz NOT NULL,
  request_count integer NOT NULL CHECK (request_count > 0),
  allowed boolean NOT NULL
);

REVOKE ALL ON TABLE public.ocr_rate_limit FROM PUBLIC;

CREATE FUNCTION public.consume_ocr_request(
  p_user_id uuid,
  p_limit integer,
  p_window_seconds integer
)
RETURNS SETOF public.ocr_rate_limit
LANGUAGE plpgsql
VOLATILE
AS $$
DECLARE
  v_now timestamptz := clock_timestamp();
BEGIN
  IF p_limit < 1 OR p_window_seconds < 1 THEN
    RAISE EXCEPTION 'Rate limit parameters must be positive';
  END IF;

  RETURN QUERY
  INSERT INTO public.ocr_rate_limit AS current_limit (
    user_id,
    window_started_at,
    request_count,
    allowed
  )
  VALUES (p_user_id, v_now, 1, TRUE)
  ON CONFLICT (user_id) DO UPDATE
  SET
    window_started_at = CASE
      WHEN current_limit.window_started_at <= v_now - make_interval(secs => p_window_seconds)
        THEN v_now
      ELSE current_limit.window_started_at
    END,
    request_count = CASE
      WHEN current_limit.window_started_at <= v_now - make_interval(secs => p_window_seconds)
        THEN 1
      ELSE LEAST(current_limit.request_count + 1, p_limit + 1)
    END,
    allowed = CASE
      WHEN current_limit.window_started_at <= v_now - make_interval(secs => p_window_seconds)
        THEN TRUE
      ELSE current_limit.request_count < p_limit
    END
  RETURNING *;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_ocr_request(uuid, integer, integer)
  FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.consume_ocr_request(uuid, integer, integer)
  TO CURRENT_USER;
