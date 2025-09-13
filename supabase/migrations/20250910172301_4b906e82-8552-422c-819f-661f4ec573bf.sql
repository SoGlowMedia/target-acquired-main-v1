-- Create concept mastery view for tracking learning progress
CREATE OR REPLACE VIEW v_concept_mastery AS
SELECT 
  ss.user_id,
  sc.study_set_id,
  LOWER(TRIM(REGEXP_REPLACE(sc.concept, '[^a-zA-Z0-9\s]+', '', 'g'))) as concept_key,
  sc.concept as original_concept,
  COUNT(sc.id) as total_cards,
  COUNT(sr.id) as total_reviews,
  -- Recent accuracy metrics
  COALESCE(
    AVG(CASE WHEN sr.reviewed_at > NOW() - INTERVAL '7 days' AND sr.quality_rating >= 3 THEN 1.0 ELSE 0.0 END), 
    0
  )::NUMERIC(3,2) as last_7_correct_rate,
  COALESCE(
    AVG(CASE WHEN sr.reviewed_at > NOW() - INTERVAL '30 days' AND sr.quality_rating >= 3 THEN 1.0 ELSE 0.0 END), 
    0
  )::NUMERIC(3,2) as last_30_correct_rate,
  -- Streak and performance metrics
  COALESCE(AVG(srs.ease_factor), 2.5)::NUMERIC(3,2) as avg_ease_factor,
  COALESCE(AVG(srs.interval_days), 1)::INTEGER as avg_interval_days,
  COALESCE(AVG(sr.response_time_ms), 0)::INTEGER as avg_response_time_ms,
  -- Leech detection: cards with low EF and multiple reviews
  CASE 
    WHEN COUNT(sr.id) >= 3 AND AVG(srs.ease_factor) < 2.0 THEN 
      (COUNT(sr.id) * (2.5 - COALESCE(AVG(srs.ease_factor), 2.5)))::NUMERIC(4,2)
    ELSE 0 
  END as leech_score,
  -- Status determination
  CASE 
    WHEN COUNT(sr.id) = 0 THEN 'new'
    WHEN AVG(srs.ease_factor) >= 2.3 AND AVG(srs.interval_days) >= 21 THEN 'mastered'
    WHEN COUNT(sr.id) >= 2 AND AVG(srs.ease_factor) >= 2.0 THEN 'reviewing'
    ELSE 'learning'
  END as status,
  MAX(sc.created_at) as first_seen_at,
  MAX(sr.reviewed_at) as last_reviewed_at
FROM study_cards sc
JOIN study_sets ss ON sc.study_set_id = ss.id
LEFT JOIN study_reviews sr ON sr.study_card_id = sc.id
LEFT JOIN study_card_srs srs ON srs.study_card_id = sc.id
WHERE ss.user_id = auth.uid()
GROUP BY ss.user_id, sc.study_set_id, concept_key, sc.concept;

-- Add RLS for the view (inherits from underlying tables but explicit for clarity)
ALTER VIEW v_concept_mastery SET (security_barrier = true);

-- Create index on concept normalization for performance
CREATE INDEX IF NOT EXISTS idx_study_cards_concept_normalized 
ON study_cards (study_set_id, LOWER(TRIM(REGEXP_REPLACE(concept, '[^a-zA-Z0-9\s]+', '', 'g'))));

-- Create index for recent reviews lookup
CREATE INDEX IF NOT EXISTS idx_study_reviews_recent 
ON study_reviews (study_card_id, reviewed_at DESC, quality_rating);