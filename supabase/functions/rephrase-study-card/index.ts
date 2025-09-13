import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.7.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { cardId, rephraseType = 'question' } = await req.json();

    if (!cardId) {
      throw new Error('Card ID is required');
    }

    // Create Supabase client
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: req.headers.get('Authorization')! } } }
    );

    // Verify user authentication
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser();
    if (userError || !user) {
      throw new Error('Authentication required');
    }

    console.log(`Rephrasing card ${cardId} for user ${user.id}, type: ${rephraseType}`);

    // Fetch the study card
    const { data: card, error: cardError } = await supabaseClient
      .from('study_cards')
      .select(`
        *,
        study_set:study_sets!inner(user_id)
      `)
      .eq('id', cardId)
      .single();

    if (cardError || !card) {
      throw new Error('Study card not found');
    }

    // Verify user owns the study set
    if (card.study_set.user_id !== user.id) {
      throw new Error('Access denied');
    }

    const openAIApiKey = Deno.env.get('OPENAI_API_KEY');
    if (!openAIApiKey) {
      throw new Error('OpenAI API key not configured');
    }

    // Create rephrasing prompt based on type
    let systemPrompt = '';
    let userPrompt = '';

    if (rephraseType === 'question') {
      systemPrompt = `You are an expert educator. Rephrase study questions to test deep understanding rather than memorization. 
Keep the same concept and difficulty level, but approach it from a different angle to encourage critical thinking.
Return only the rephrased question, nothing else.`;
      
      userPrompt = `Original question: "${card.question}"
Original answer: "${card.answer}"
Concept: "${card.concept}"

Rephrase this question to test the same concept but from a different perspective:`;
    } else if (rephraseType === 'both') {
      systemPrompt = `You are an expert educator. Rephrase both the question and answer to test the same concept from a different angle.
Maintain the same difficulty level and core concept, but present it differently to encourage deeper understanding.
Return a JSON object with "question" and "answer" fields only.`;
      
      userPrompt = `Original question: "${card.question}"
Original answer: "${card.answer}"
Concept: "${card.concept}"
Difficulty: "${card.difficulty}"

Rephrase both the question and answer to test the same concept differently:`;
    }

    // Call OpenAI API
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openAIApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        temperature: 0.7,
        max_tokens: 500,
      }),
    });

    if (!response.ok) {
      const errorData = await response.text();
      console.error('OpenAI API error:', errorData);
      throw new Error(`OpenAI API error: ${response.status}`);
    }

    const aiResponse = await response.json();
    const rephrasedContent = aiResponse.choices[0].message.content.trim();

    console.log(`Rephrased content generated for card ${cardId}`);

    if (rephraseType === 'question') {
      return new Response(JSON.stringify({
        rephrasedQuestion: rephrasedContent,
        originalAnswer: card.answer
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    } else if (rephraseType === 'both') {
      try {
        const parsedContent = JSON.parse(rephrasedContent);
        return new Response(JSON.stringify({
          rephrasedQuestion: parsedContent.question,
          rephrasedAnswer: parsedContent.answer
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      } catch (parseError) {
        // Fallback if AI doesn't return valid JSON
        const lines = rephrasedContent.split('\n').filter(line => line.trim());
        const question = lines.find(line => line.toLowerCase().includes('question')) || rephrasedContent;
        const answer = lines.find(line => line.toLowerCase().includes('answer')) || card.answer;
        
        return new Response(JSON.stringify({
          rephrasedQuestion: question.replace(/^.*?question:?\s*/i, '').trim(),
          rephrasedAnswer: answer.replace(/^.*?answer:?\s*/i, '').trim()
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

  } catch (error) {
    console.error('Error in rephrase-study-card function:', error);
    return new Response(JSON.stringify({ 
      error: error.message || 'An unexpected error occurred' 
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});