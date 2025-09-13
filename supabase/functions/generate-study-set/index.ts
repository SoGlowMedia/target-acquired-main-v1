import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.55.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface StudyCard {
  concept: string;
  question: string;
  answer: string;
  explanation?: string;
  card_type: 'flashcard' | 'qa' | 'cloze';
  difficulty: 'easy' | 'medium' | 'hard';
  source_note_id?: string;
}

interface StudySet {
  title: string;
  description?: string;
  concept_tags: string[];
  cards: StudyCard[];
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      {
        global: {
          headers: { Authorization: req.headers.get('Authorization')! },
        },
      }
    );

    const { data: { user } } = await supabaseClient.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { noteIds, customPrompt } = await req.json();

    if (!noteIds || !Array.isArray(noteIds) || noteIds.length === 0) {
      return new Response(JSON.stringify({ error: 'Note IDs are required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Fetch notes content
    const { data: notes, error: notesError } = await supabaseClient
      .from('project_notes')
      .select('id, title, content, tags')
      .in('id', noteIds)
      .eq('user_id', user.id);

    if (notesError) {
      console.error('Error fetching notes:', notesError);
      return new Response(JSON.stringify({ error: 'Failed to fetch notes' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!notes || notes.length === 0) {
      return new Response(JSON.stringify({ error: 'No notes found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Prepare content for AI
    const notesContent = notes.map(note => `
      **${note.title}**
      ${note.content || ''}
      Tags: ${note.tags?.join(', ') || 'None'}
    `).join('\n\n---\n\n');

    const systemPrompt = `You are an expert study assistant. Create a comprehensive study set from the provided notes. Generate diverse study cards including flashcards, Q&A pairs, and cloze deletion exercises.

Guidelines:
- Create 8-15 study cards per set
- Mix card types: flashcards (term/definition), Q&A (questions/answers), cloze (fill-in-the-blank)
- Extract key concepts, definitions, processes, and relationships
- Vary difficulty levels: easy (basic recall), medium (understanding), hard (application/analysis)
- Write clear, concise questions and comprehensive answers
- Include brief explanations when helpful
- Identify main concepts for tagging

${customPrompt ? `Additional instructions: ${customPrompt}` : ''}

CRITICAL: Return ONLY valid JSON. Do not include any markdown formatting or code fences. Return a JSON object with this exact structure:
{
  "title": "Generated Study Set Title",
  "description": "Brief description of what this study set covers",
  "concept_tags": ["concept1", "concept2", "concept3"],
  "cards": [
    {
      "concept": "Key concept being tested",
      "question": "The question or term",
      "answer": "Complete answer or definition",
      "explanation": "Optional brief explanation",
      "card_type": "flashcard|qa|cloze",
      "difficulty": "easy|medium|hard",
      "source_note_id": "note_id_if_specific_to_one_note"
    }
  ]
}`;

    const openAIApiKey = Deno.env.get('OPENAI_API_KEY');
    if (!openAIApiKey) {
      return new Response(JSON.stringify({ error: 'OpenAI API key not configured' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log('Generating study set from notes:', notes.length);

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
          { role: 'user', content: `Generate a study set from these notes:\n\n${notesContent}` }
        ],
        response_format: { type: "json_object" },
        temperature: 0.7,
        max_tokens: 3000,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('OpenAI API error:', errorText);
      return new Response(JSON.stringify({ error: 'Failed to generate study set' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const aiResponse = await response.json();
    let content = aiResponse.choices[0].message.content;
    
    // Strip markdown code fences if present
    content = content.replace(/^```json\n?/, '').replace(/\n?```$/, '').trim();
    
    let studySet: StudySet;
    try {
      studySet = JSON.parse(content);
      
      // Validate the study set structure
      if (!studySet.title || !studySet.cards || !Array.isArray(studySet.cards)) {
        throw new Error('Invalid study set structure: missing required fields');
      }
      
      if (studySet.cards.length === 0) {
        throw new Error('Study set must contain at least one card');
      }
      
      // Validate each card
      for (const card of studySet.cards) {
        if (!card.concept || !card.question || !card.answer || !card.card_type || !card.difficulty) {
          throw new Error('Invalid card structure: missing required fields');
        }
        
        if (!['flashcard', 'qa', 'cloze'].includes(card.card_type)) {
          throw new Error(`Invalid card type: ${card.card_type}`);
        }
        
        if (!['easy', 'medium', 'hard'].includes(card.difficulty)) {
          throw new Error(`Invalid difficulty level: ${card.difficulty}`);
        }
      }
      
    } catch (parseError) {
      console.error('Failed to parse AI response:', content);
      console.error('Parse error:', parseError);
      return new Response(JSON.stringify({ 
        error: 'Failed to parse or validate study set',
        details: parseError.message 
      }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Create study set in database
    const { data: createdSet, error: setError } = await supabaseClient
      .from('study_sets')
      .insert({
        user_id: user.id,
        title: studySet.title,
        description: studySet.description,
        concept_tags: studySet.concept_tags,
        source_note_ids: noteIds,
      })
      .select()
      .single();

    if (setError) {
      console.error('Error creating study set:', setError);
      return new Response(JSON.stringify({ error: 'Failed to create study set' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Create study cards
    const cardsToInsert = studySet.cards.map(card => ({
      study_set_id: createdSet.id,
      concept: card.concept,
      question: card.question,
      answer: card.answer,
      explanation: card.explanation || null,
      card_type: card.card_type,
      difficulty: card.difficulty,
      source_note_id: card.source_note_id || null,
    }));

    const { error: cardsError } = await supabaseClient
      .from('study_cards')
      .insert(cardsToInsert);

    if (cardsError) {
      console.error('Error creating study cards:', cardsError);
      return new Response(JSON.stringify({ error: 'Failed to create study cards' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log('Study set created successfully:', createdSet.id);

    return new Response(JSON.stringify({ 
      success: true, 
      studySet: createdSet,
      cardCount: studySet.cards.length 
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Error in generate-study-set function:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});