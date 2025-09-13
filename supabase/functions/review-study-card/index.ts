// supabase/functions/review-study-card/index.ts
// Secure SRS upsert for a study card review + optional logging to study_reviews
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// SM-2 Algorithm implementation
function calculateNextReview(
  quality: number, 
  easeFactor: number, 
  interval: number, 
  repetitions: number, 
  responseTime?: number
) {
  let newEaseFactor = easeFactor;
  let newInterval = interval;
  let newRepetitions = repetitions;

  if (quality < 3) {
    // Failed review - reset
    newRepetitions = 0;
    newInterval = 1;
    newEaseFactor = Math.max(1.3, easeFactor - 0.2);
  } else {
    // Successful review
    newRepetitions += 1;
    
    if (newRepetitions === 1) {
      newInterval = 1;
    } else if (newRepetitions === 2) {
      newInterval = 6;
    } else {
      newInterval = Math.round(interval * easeFactor);
    }
    
    // Update ease factor based on quality
    newEaseFactor = Math.max(1.3, Math.min(2.8, 
      easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))
    ));
  }

  // Response time penalty (optional)
  if (responseTime && responseTime > 10000) { // 10+ seconds
    newEaseFactor = Math.max(1.3, newEaseFactor - 0.05);
  }

  return {
    ease_factor: newEaseFactor,
    interval_days: Math.max(1, newInterval),
    repetitions: newRepetitions
  };
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: req.headers.get("Authorization")! } } }
    );

    // Authenticate user
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Authentication required' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const { cardId, qualityRating, responseTime, userAnswer } = await req.json();

    if (!cardId || qualityRating == null) {
      return new Response(JSON.stringify({ error: 'Missing cardId or qualityRating' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // Validate quality rating
    const quality = Math.max(0, Math.min(5, Number(qualityRating)));

    // Get existing SRS data or create default
    const { data: srsData, error: srsError } = await supabase
      .from('study_card_srs')
      .select('*')
      .eq('study_card_id', cardId)
      .eq('user_id', user.id)
      .maybeSingle();

    if (srsError) throw srsError;

    const currentSRS = srsData || {
      ease_factor: 2.5,
      interval_days: 1,
      repetitions: 0
    };

    // Calculate new SRS parameters
    const newSRS = calculateNextReview(
      quality,
      currentSRS.ease_factor,
      currentSRS.interval_days,
      currentSRS.repetitions,
      responseTime
    );

    // Calculate next review date
    const nextReviewDate = new Date();
    nextReviewDate.setDate(nextReviewDate.getDate() + newSRS.interval_days);

    // Update or insert SRS data
    const { error: upsertError } = await supabase
      .from('study_card_srs')
      .upsert({
        study_card_id: cardId,
        user_id: user.id,
        ease_factor: newSRS.ease_factor,
        interval_days: newSRS.interval_days,
        repetitions: newSRS.repetitions,
        next_review_date: nextReviewDate.toISOString().split('T')[0],
        updated_at: new Date().toISOString()
      }, {
        onConflict: 'study_card_id,user_id'
      });

    if (upsertError) throw upsertError;

    // Log the review
    const { error: reviewError } = await supabase
      .from('study_reviews')
      .insert({
        study_card_id: cardId,
        user_id: user.id,
        quality_rating: quality,
        response_time_ms: responseTime || null,
        user_answer: userAnswer || null
      });

    if (reviewError) {
      console.warn('Failed to log review:', reviewError);
      // Don't fail the request if review logging fails
    }

    return new Response(JSON.stringify({
      success: true,
      next_review_date: nextReviewDate.toISOString().split('T')[0],
      interval_days: newSRS.interval_days,
      ease_factor: newSRS.ease_factor,
      repetitions: newSRS.repetitions
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200
    });

  } catch (error) {
    console.error('Error in review-study-card function:', error);
    return new Response(JSON.stringify({ error: error.message || 'Internal server error' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500
    });
  }
});