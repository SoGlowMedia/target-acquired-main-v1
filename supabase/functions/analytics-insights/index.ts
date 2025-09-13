import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const openAIApiKey = Deno.env.get('OPENAI_API_KEY');

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface ProjectData {
  project_title: string;
  project_color: string;
  status: string;
  est_minutes: number;
  actual_minutes: number;
  session_count: number;
  milestone_due_date: string | null;
  performance_status: string;
  days_remaining: number | null;
  progress_percent: number;
  required_daily_pace: number;
  current_pace: number;
}

interface InsightRequest {
  successes: string;
  challenges: string;
  goalFocus: string;
  timeHorizon: string;
  projectData: ProjectData[];
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    if (!openAIApiKey) {
      console.error('OpenAI API key not configured');
      return new Response(JSON.stringify({ 
        error: 'OpenAI API key not configured' 
      }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { successes, challenges, goalFocus, timeHorizon, projectData }: InsightRequest = await req.json();

    console.log('Analytics insights request:', { 
      successes: successes?.substring(0, 50), 
      challenges: challenges?.substring(0, 50),
      goalFocus,
      timeHorizon,
      projectCount: projectData?.length 
    });

    if (!projectData || projectData.length === 0) {
      return new Response(JSON.stringify({ 
        error: 'No project data provided' 
      }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Create compact project summary for AI
    const projectSummary = projectData.map(p => ({
      name: p.project_title,
      status: p.performance_status,
      progress: `${p.progress_percent}%`,
      timeUsage: `${p.actual_minutes}/${p.est_minutes}min`,
      sessions: p.session_count,
      daysLeft: p.days_remaining
    }));

    const systemPrompt = `You are an AI productivity strategist analyzing project data and user input to provide actionable insights. 

User's Current Situation:
- Recent Successes: ${successes || 'Not specified'}
- Current Challenges: ${challenges || 'Not specified'}  
- Goal Focus: ${goalFocus || 'General productivity'}
- Time Horizon: ${timeHorizon || 'This month'}

Project Data Summary:
${JSON.stringify(projectSummary, null, 2)}

Provide insights in this exact JSON format (no markdown, no code blocks):
{
  "summary": "2-3 sentence overview of current project status and key patterns",
  "risks": [
    {"title": "Risk Title", "description": "Brief description", "severity": "high|medium|low"}
  ],
  "recommendations": [
    {"title": "Recommendation Title", "description": "Specific actionable advice", "priority": "high|medium|low"}
  ],
  "weeklyFocus": [
    {"day": "Monday-Tuesday", "focus": "Specific focus area", "tasks": "Suggested task types"},
    {"day": "Wednesday-Thursday", "focus": "Different focus area", "tasks": "Suggested task types"},
    {"day": "Friday", "focus": "Week wrap-up focus", "tasks": "Review and planning tasks"}
  ],
  "scenarios": [
    {"scenario": "If you focus on X", "outcome": "Expected result", "confidence": "high|medium|low"}
  ]
}

Keep insights practical, specific to the data, and aligned with the user's stated goals and timeframe.`;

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
          { role: 'user', content: 'Analyze my project data and provide strategic insights.' }
        ],
        max_tokens: 1000,
        response_format: { type: 'json_object' },
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      console.error('OpenAI API error:', error);
      throw new Error(`OpenAI API error: ${response.status} ${error}`);
    }

    const data = await response.json();
    const aiResponse = data.choices?.[0]?.message?.content;

    console.log('AI response received:', aiResponse?.substring(0, 100));

    if (!aiResponse) {
      console.error('No content in OpenAI response:', data);
      throw new Error('No content received from OpenAI');
    }

    // Parse the JSON response
    let insights;
    try {
      insights = JSON.parse(aiResponse);
    } catch (parseError) {
      console.error('Failed to parse AI response as JSON:', parseError, 'Response:', aiResponse);
      throw new Error('Invalid AI response format - response was not valid JSON');
    }

    return new Response(JSON.stringify({ insights }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Error in analytics-insights function:', error);
    return new Response(JSON.stringify({ 
      error: error.message || 'Internal server error',
      details: error.toString()
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});