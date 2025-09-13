// supabase/functions/get-study-insights/index.ts
// Returns global + per-set weak concept keys using secure RPC (v_concept_mastery via get_concept_mastery_secure)
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

type ConceptMastery = {
  user_id: string;
  study_set_id: string;
  concept_key: string;
  original_concept: string;
  total_cards: number;
  total_reviews: number;
  last_7_correct_rate: number;
  last_30_correct_rate: number;
  avg_ease_factor: number;
  avg_interval_days: number;
  avg_response_time_ms: number;
  leech_score: number;
  status: string;
  first_seen_at: string;
  last_reviewed_at?: string;
};

type StudyInsights = {
  set_insights?: {
    study_set_id: string;
    total_concepts: number;
    learned_concepts: number;
    needs_work_concepts: number;
    mastery_rate: number;
    top_weak_concepts: ConceptMastery[];
    weak_concept_keys: string[];
  };
  global_insights: {
    total_concepts: number;
    learned_concepts: number;
    needs_work_concepts: number;
    mastery_rate: number;
    top_weak_concepts: ConceptMastery[];
    leech_concepts: ConceptMastery[];
    weak_concept_keys: string[];
  };
};

function calculateInsights(concepts: ConceptMastery[]) {
  const total_concepts = concepts.length;
  const learned_concepts = concepts.filter(c => 
    c.status === 'mastered' || c.status === 'reviewing'
  ).length;
  const needs_work_concepts = concepts.filter(c => 
    c.status === 'learning' || (c.leech_score && c.leech_score > 0)
  ).length;
  const mastery_rate = total_concepts > 0 ? Number((learned_concepts / total_concepts).toFixed(2)) : 0;

  // Score weakness: lower correct rate, fewer reviews, lower ease = weaker
  const scoreWeakness = (c: ConceptMastery) => {
    const reviews = Math.max(1, c.total_reviews || 0);
    const easeFactor = Math.max(1.1, Number(c.avg_ease_factor || 2.5));
    const rate7 = isFinite(c.last_7_correct_rate) ? c.last_7_correct_rate : 0;
    const rate30 = isFinite(c.last_30_correct_rate) ? c.last_30_correct_rate : 0;
    const correctRate = (0.6 * rate7 + 0.4 * rate30); // 0..1
    return (1 / reviews) + (1.5 - Math.min(1.5, easeFactor - 1.0)) + (1 - correctRate);
  };

  const top_weak_concepts = [...concepts]
    .sort((a, b) => scoreWeakness(b) - scoreWeakness(a))
    .slice(0, 10);

  const leech_concepts = concepts
    .filter(c => (c.leech_score || 0) > 0)
    .sort((a, b) => (b.leech_score || 0) - (a.leech_score || 0))
    .slice(0, 5);

  return {
    total_concepts,
    learned_concepts,
    needs_work_concepts,
    mastery_rate,
    top_weak_concepts,
    leech_concepts
  };
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { study_set_id } = (await req.json().catch(() => ({}))) as { study_set_id?: string };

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

    // Get global concepts for user
    const { data: globalData, error: globalError } = await supabase.rpc("get_concept_mastery_secure", {
      p_study_set_id: null
    });
    if (globalError) throw globalError;

    // Calculate global insights
    const globalInsights = calculateInsights(globalData || []);
    const weak_concept_keys = globalInsights.top_weak_concepts.map(c => c.concept_key).filter(Boolean);

    const insights: StudyInsights = {
      global_insights: {
        ...globalInsights,
        weak_concept_keys
      }
    };

    // Optional set-specific insights
    if (study_set_id) {
      const { data: setData, error: setError } = await supabase.rpc("get_concept_mastery_secure", {
        p_study_set_id: study_set_id
      });
      if (setError) throw setError;

      const setInsights = calculateInsights(setData || []);
      const setWeakKeys = setInsights.top_weak_concepts.map(c => c.concept_key).filter(Boolean);

      insights.set_insights = {
        study_set_id,
        ...setInsights,
        weak_concept_keys: setWeakKeys
      };
    }

    return new Response(JSON.stringify({ insights }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200
    });
  } catch (error) {
    console.error('Error in get-study-insights:', error);
    return new Response(JSON.stringify({ error: error.message || 'Internal server error' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500
    });
  }
});