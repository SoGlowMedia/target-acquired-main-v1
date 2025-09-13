-- Create a security definer function to safely access concept mastery data
CREATE OR REPLACE FUNCTION public.get_concept_mastery_secure(p_study_set_id uuid DEFAULT NULL)
RETURNS TABLE(
    user_id uuid,
    study_set_id uuid,
    concept_key text,
    original_concept text,
    total_cards bigint,
    total_reviews bigint,
    last_7_correct_rate numeric,
    last_30_correct_rate numeric,
    avg_ease_factor numeric,
    avg_interval_days integer,
    avg_response_time_ms integer,
    leech_score numeric,
    status text,
    first_seen_at timestamp with time zone,
    last_reviewed_at timestamp with time zone
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id uuid;
BEGIN
    -- Get the authenticated user ID
    v_user_id := auth.uid();
    
    -- Ensure user is authenticated
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required to access concept mastery data';
    END IF;
    
    -- Return concept mastery data filtered by user and optional study set
    RETURN QUERY
    SELECT 
        ss.user_id,
        sc.study_set_id,
        lower(TRIM(BOTH FROM regexp_replace(sc.concept, '[^a-zA-Z0-9\s]+'::text, ''::text, 'g'::text))) AS concept_key,
        sc.concept AS original_concept,
        count(sc.id) AS total_cards,
        count(sr.id) AS total_reviews,
        (COALESCE(avg(
            CASE
                WHEN ((sr.reviewed_at > (now() - '7 days'::interval)) AND (sr.quality_rating >= 3)) THEN 1.0
                ELSE 0.0
            END), (0)::numeric))::numeric(3,2) AS last_7_correct_rate,
        (COALESCE(avg(
            CASE
                WHEN ((sr.reviewed_at > (now() - '30 days'::interval)) AND (sr.quality_rating >= 3)) THEN 1.0
                ELSE 0.0
            END), (0)::numeric))::numeric(3,2) AS last_30_correct_rate,
        (COALESCE(avg(srs.ease_factor), 2.5))::numeric(3,2) AS avg_ease_factor,
        (COALESCE(avg(srs.interval_days), (1)::numeric))::integer AS avg_interval_days,
        (COALESCE(avg(sr.response_time_ms), (0)::numeric))::integer AS avg_response_time_ms,
            CASE
                WHEN ((count(sr.id) >= 3) AND (avg(srs.ease_factor) < 2.0)) THEN (((count(sr.id))::numeric * (2.5 - COALESCE(avg(srs.ease_factor), 2.5))))::numeric(4,2)
                ELSE (0)::numeric
            END AS leech_score,
            CASE
                WHEN (count(sr.id) = 0) THEN 'new'::text
                WHEN ((avg(srs.ease_factor) >= 2.3) AND (avg(srs.interval_days) >= (21)::numeric)) THEN 'mastered'::text
                WHEN ((count(sr.id) >= 2) AND (avg(srs.ease_factor) >= 2.0)) THEN 'reviewing'::text
                ELSE 'learning'::text
            END AS status,
        max(sc.created_at) AS first_seen_at,
        max(sr.reviewed_at) AS last_reviewed_at
    FROM study_cards sc
    JOIN study_sets ss ON (sc.study_set_id = ss.id)
    LEFT JOIN study_reviews sr ON (sr.study_card_id = sc.id)
    LEFT JOIN study_card_srs srs ON (srs.study_card_id = sc.id)
    WHERE ss.user_id = v_user_id
    AND (p_study_set_id IS NULL OR sc.study_set_id = p_study_set_id)
    GROUP BY ss.user_id, sc.study_set_id, lower(TRIM(BOTH FROM regexp_replace(sc.concept, '[^a-zA-Z0-9\s]+'::text, ''::text, 'g'::text))), sc.concept;
END;
$$;

-- Add comment explaining the security function
COMMENT ON FUNCTION public.get_concept_mastery_secure(uuid) 
IS 'Securely retrieves concept mastery data for the authenticated user only. Prevents unauthorized access to learning analytics and performance metrics.';