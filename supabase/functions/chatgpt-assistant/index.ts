import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { z } from "https://deno.land/x/zod@v3.22.4/mod.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.55.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Zod schema for plan validation
const PlanSchema = z.object({
  action: z.enum(["propose_plan", "create", "update", "summarize"]),
  project: z.object({
    title: z.string(),
    description: z.string(),
    startDate: z.string(),
    dueDate: z.string(),
    color: z.string(),
  }),
  milestones: z.array(z.object({
    title: z.string(),
    description: z.string(),
    startDate: z.string(),
    dueDate: z.string(),
    color: z.string(),
    checklistItems: z.array(z.object({
      title: z.string(),
      description: z.string(),
      estMinutes: z.number(),
      startDate: z.string().optional(),
      dueDate: z.string().optional(),
    })),
  })),
});

// Enhanced rate limiting with user-based limits
const rateLimitMap = new Map();
const RATE_LIMIT_REQUESTS = 5; // Reduced for security
const RATE_LIMIT_WINDOW_MS = 60000; // 1 minute

function checkRateLimit(userId: string): boolean {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  
  if (!rateLimitMap.has(userId)) {
    rateLimitMap.set(userId, []);
  }
  
  const requests = rateLimitMap.get(userId);
  const recentRequests = requests.filter((timestamp: number) => timestamp > windowStart);
  rateLimitMap.set(userId, recentRequests);
  
  if (recentRequests.length >= RATE_LIMIT_REQUESTS) {
    return false;
  }
  
  recentRequests.push(now);
  return true;
}

function isValidSupabaseStorageUrl(url: string): boolean {
  try {
    const urlObj = new URL(url);
    // Only allow Supabase storage URLs from our project
    return urlObj.hostname === 'feahugamyuccmcrdrzgq.supabase.co' && 
           urlObj.pathname.startsWith('/storage/v1/object/');
  } catch {
    return false;
  }
}

function sanitizeMessages(messages: any[]): any[] {
  if (!Array.isArray(messages)) return [];
  
  return messages.slice(0, 50).map(msg => ({
    role: ['system', 'user', 'assistant'].includes(msg.role) ? msg.role : 'user',
    content: typeof msg.content === 'string' ? msg.content.slice(0, 4000) : ''
  }));
}

async function processFiles(files: any[], supabaseClient: any, user: any): Promise<{ messages: any[], hasVisionContent: boolean }> {
  const processedMessages: any[] = [];
  let hasVisionContent = false;
  let processedCount = 0;
  let skippedCount = 0;

  for (const file of files) {
    // Handle inline text first (client-extracted content)
    if (file.inlineText) {
      console.log(`✓ Using pre-extracted text for ${file.name} (${file.inlineText.length} chars)`);
      processedMessages.push({
        role: "user",
        content: `Content from "${file.name}" (${file.type}):\n\n${file.inlineText}\n\nIncorporate relevant information from this file into the project plan.`
      });
      processedCount++;
      continue;
    }
    try {
      console.log(`Processing file: ${file.name} (${file.type}, ${file.size || 'unknown'} bytes)`);
      
      // Validate storage path ownership if provided
      if (file.storagePath && !file.storagePath.startsWith(`${user.id}/`)) {
        console.warn(`Skipping file ${file.name}: Storage path doesn't belong to authenticated user`);
        skippedCount++;
        continue;
      }

      let fileResponse;
      let fileUrl = file.url;

      // Try to fetch using provided URL first
      if (fileUrl) {
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 20000); // Increased to 20 second timeout
          
          fileResponse = await fetch(fileUrl, { 
            signal: controller.signal,
            headers: {
              'User-Agent': 'Supabase-Function'
            }
          });
          clearTimeout(timeoutId);

          if (!fileResponse.ok) {
            throw new Error(`HTTP ${fileResponse.status}`);
          }
        } catch (fetchError) {
          console.warn(`Direct fetch failed for ${file.name}: ${fetchError.message}`);
          fileResponse = null;
        }
      }

      // Fallback: use service role to generate a fresh signed URL if direct fetch failed
      if (!fileResponse && file.storagePath) {
        try {
          console.log(`Attempting service role signed URL for ${file.name}`);
          const { data: signedUrlData, error: signedUrlError } = await supabaseClient.storage
            .from('ai-planner')
            .createSignedUrl(file.storagePath, 300); // 5 minute expiry

          if (signedUrlError) throw signedUrlError;

          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 20000);
          
          fileResponse = await fetch(signedUrlData.signedUrl, { 
            signal: controller.signal,
            headers: {
              'User-Agent': 'Supabase-Function'
            }
          });
          clearTimeout(timeoutId);

          if (!fileResponse.ok) {
            throw new Error(`Service role fetch failed: HTTP ${fileResponse.status}`);
          }
          
          fileUrl = signedUrlData.signedUrl;
          console.log(`✓ Service role signed URL successful for ${file.name}`);
        } catch (serviceError) {
          console.error(`Service role fallback failed for ${file.name}:`, serviceError);
          skippedCount++;
          continue;
        }
      }

      if (!fileResponse) {
        console.warn(`Skipping file ${file.name}: No valid URL and no storage path`);
        skippedCount++;
        continue;
      }

      // Process images for vision - use direct URL to avoid base64 conversion issues
      if (file.type.startsWith('image/')) {
        processedMessages.push({
          role: "user",
          content: [
            {
              type: "text",
              text: `Analyze this uploaded image (${file.name}) and incorporate its contents into the project plan:`
            },
            {
              type: "image_url",
              image_url: {
                url: fileUrl, // Use validated fileUrl instead of file.url
                detail: "high"
              }
            }
          ]
        });
        hasVisionContent = true;
        processedCount++;
        console.log(`✓ Processed image: ${file.name} using direct URL`);
      }
      // Process text-based files
      else if (file.type.startsWith('text/') || 
               file.type.includes('pdf') || 
               file.type.includes('document') || 
               file.type.includes('msword') ||
               file.type.includes('spreadsheet') ||
               file.name.match(/\.(txt|md|csv|json|xml|yaml|yml)$/i)) {
        
        let textContent = '';
        
        if (file.type.startsWith('text/') || file.name.match(/\.(txt|md|csv|json|xml|yaml|yml)$/i)) {
          // For plain text files, read directly
          textContent = await fileResponse.text();
        } else {
          // For other file types (PDF, DOC, etc.), we can only include metadata
          textContent = `[File: ${file.name}, Type: ${file.type}, Size: ${file.size} bytes - Content extraction not available, but consider this file in the project context]`;
        }
        
        // Limit text content to prevent token overflow
        const maxLength = 2000;
        if (textContent.length > maxLength) {
          textContent = textContent.substring(0, maxLength) + '...[truncated]';
        }
        
        processedMessages.push({
          role: "user",
          content: `Content from uploaded file "${file.name}":\n\n${textContent}\n\nPlease incorporate the relevant information from this file into the project plan.`
        });
        processedCount++;
        console.log(`✓ Processed text file: ${file.name} (${textContent.length} chars)`);
      }
      // Skip unsupported file types
      else {
        console.warn(`Skipping file ${file.name}: Unsupported type ${file.type}`);
        skippedCount++;
      }
    } catch (error) {
      console.error(`Error processing file ${file.name}:`, error);
      skippedCount++;
    }
  }

  console.log(`File processing complete: ${processedCount} processed, ${skippedCount} skipped`);
  return { messages: processedMessages, hasVisionContent };
}

const SYSTEM_PROMPT = `You are an AI project management assistant. Your role is to help users create, update, and manage their projects and milestones.

SCOPE: You only handle project management tasks. Do not respond to unrelated requests.

OUTPUT RULES:
1. ALWAYS respond with valid JSON matching the PlanSchema
2. Use realistic dates and estimates in YYYY-MM-DD format
3. Colors should be hex values (e.g., "#3b82f6")
4. Create appropriate number of milestones and tasks based on user needs and complexity
5. Generate 6-12 tasks per milestone unless user specifies different detail level
6. Estimate times realistically (15-240 minutes per task)
7. IMPORTANT: Each checklist item MUST include startDate and dueDate
8. Task dates MUST be within milestone dates; milestone dates MUST be within project dates
9. Keep descriptions concise (max 2-3 sentences) to avoid large outputs
10. ANTI-HALLUCINATION: Do not create tasks unsupported by user content. Use "TBD" for missing information rather than inventing details

DATE HIERARCHY REQUIREMENTS:
- Task startDate/dueDate must fall within milestone startDate/dueDate
- Milestone startDate/dueDate must fall within project startDate/dueDate
- Always use YYYY-MM-DD format for all dates

JSON FORMAT:
{
  "action": "propose_plan" | "create" | "update" | "summarize",
  "project": {
    "title": "Project Title",
    "description": "Brief description",
    "startDate": "2024-01-15",
    "dueDate": "2024-03-15",
    "color": "#3b82f6"
  },
  "milestones": [
    {
      "title": "Milestone Title",
      "description": "Brief milestone description",
      "startDate": "2024-01-15",
      "dueDate": "2024-02-01",
      "color": "#10b981",
      "checklistItems": [
        {
          "title": "Task title",
          "description": "Brief task description",
          "estMinutes": 60,
          "startDate": "2024-01-15",
          "dueDate": "2024-01-20"
        }
      ]
    }
  ]
}`;

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    console.log('ChatGPT Assistant function called');
    
    // Get OpenAI API key from environment with fallback chain
    const openAIApiKey = Deno.env.get('OPENAI_API_KEY') || 
                          Deno.env.get('OPENAI_KEY') || 
                          Deno.env.get('OPEN_AI_KEY');
    console.log('OpenAI key available:', !!openAIApiKey);
    
    if (!openAIApiKey) {
      console.error('No OpenAI API key found in environment variables');
      return new Response(JSON.stringify({ 
        error: 'OpenAI API key not configured. Please contact support.',
        type: 'configuration_error'
      }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Get authenticated user for rate limiting
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    
    const supabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }
    });
    
    const { data: { user }, error: authError } = await supabaseClient.auth.getUser();
    
    if (authError || !user) {
      return new Response(JSON.stringify({ 
        error: 'Authentication required for AI assistant',
        type: 'auth_required'
      }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Rate limiting by user ID
    if (!checkRateLimit(user.id)) {
      return new Response(JSON.stringify({ 
        error: 'Rate limit exceeded. Please try again in a minute.',
        type: 'rate_limit_error'
      }), {
        status: 429,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { messages, files } = await req.json();
    console.log('Request received with messages:', messages?.length || 0);

    if (!messages || !Array.isArray(messages)) {
      return new Response(JSON.stringify({ 
        error: 'Messages array is required',
        type: 'validation_error'
      }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const sanitizedMessages = sanitizeMessages(messages);
    
    // Build chat messages
    const chatMessages = [
      { role: "system", content: SYSTEM_PROMPT },
      ...sanitizedMessages
    ];

    // Process uploaded files and add their content to messages
    let hasVisionContent = false;
    if (files && Array.isArray(files) && files.length > 0) {
      console.log(`Processing ${files.length} uploaded files...`);
      const { messages: fileMessages, hasVisionContent: hasVision } = await processFiles(files, supabaseClient, user);
      chatMessages.push(...fileMessages);
      hasVisionContent = hasVision;
    }

    console.log('Calling OpenAI API...');
    
    // Call OpenAI API - use vision model if we have image content
    const model = hasVisionContent ? 'gpt-4o' : 'gpt-4o-mini';
    console.log(`Using model: ${model} (vision content: ${hasVisionContent})`);
    
    const openAIResponse = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openAIApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: chatMessages,
        temperature: 0.2,
        max_tokens: 8000, // Increased for larger plans
        response_format: { type: 'json_object' },
      }),
    });

    if (!openAIResponse.ok) {
      const errorText = await openAIResponse.text();
      console.error('OpenAI API error:', openAIResponse.status, errorText);
      
      // Parse OpenAI error response to determine error type
      let errorType = 'openai_error';
      let errorMessage = 'Failed to generate plan. Please try again.';
      
      try {
        const errorData = JSON.parse(errorText);
        if (errorData.error?.code === 'insufficient_quota') {
          errorType = 'insufficient_quota';
          errorMessage = 'OpenAI quota exceeded. Please check your billing details.';
        } else if (openAIResponse.status === 429) {
          errorType = 'rate_limit_error';
          errorMessage = 'AI service is temporarily overloaded. Please try again in a few minutes.';
        }
      } catch (parseError) {
        // Keep default error handling if parsing fails
      }
      
      return new Response(JSON.stringify({ 
        error: errorMessage,
        type: errorType,
        openai_status: openAIResponse.status,
        details: errorText
      }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const openAIData = await openAIResponse.json();
    
    // Check if response was truncated
    if (openAIData.choices?.[0]?.finish_reason === 'length') {
      console.error('OpenAI response was truncated due to token limit');
      return new Response(JSON.stringify({ 
        error: 'AI response was too long. Please try a simpler request with fewer milestones or tasks.',
        type: 'generation_truncated'
      }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    
    const generatedContent = openAIData.choices[0]?.message?.content;

    if (!generatedContent) {
      console.error('No content generated by OpenAI');
      return new Response(JSON.stringify({ 
        error: 'No plan generated. Please try again.',
        type: 'generation_error'
      }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Parse and validate JSON response
    let parsedPlan;
    try {
      parsedPlan = JSON.parse(generatedContent);
    } catch (error) {
      console.error('Failed to parse OpenAI response as JSON:', error);
      console.error('Raw content (first 500 chars):', generatedContent?.substring(0, 500));
      
      // Try to extract valid JSON from partial response
      const jsonMatch = generatedContent.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          parsedPlan = JSON.parse(jsonMatch[0]);
          console.log('Successfully extracted valid JSON from partial response');
        } catch (extractError) {
          return new Response(JSON.stringify({ 
            error: 'Could not parse AI response. Please try again with a simpler request.',
            type: 'parsing_error'
          }), {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
      } else {
        return new Response(JSON.stringify({ 
          error: 'Invalid plan format generated. Please try again.',
          type: 'parsing_error'
        }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    // Validate against schema
    const validation = PlanSchema.safeParse(parsedPlan);
    if (!validation.success) {
      console.error('Plan validation failed:', validation.error);
      return new Response(JSON.stringify({ 
        error: 'Generated plan does not match required format. Please try again.',
        type: 'validation_error',
        details: validation.error.issues
      }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log('Plan generated successfully');
    return new Response(JSON.stringify(validation.data), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Unexpected error in ChatGPT Assistant:', error);
    return new Response(JSON.stringify({ 
      error: 'An unexpected error occurred. Please try again.',
      type: 'unexpected_error',
      message: error.message
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});