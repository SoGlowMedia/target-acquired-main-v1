import { useState } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { FunctionsHttpError, FunctionsRelayError, FunctionsFetchError } from "@supabase/supabase-js";

export interface UploadedFile {
  id: string;
  name: string;
  size: number;
  type: string;
  url: string;
  preview?: string;
  storagePath?: string; // Optional for backward compatibility
  inlineText?: string; // Extracted text content for better AI grounding
}

export const PlanSchema = z.object({
  action: z.enum(["propose_plan", "create", "update", "summarize"]),
  project: z.object({
    title: z.string(),
    description: z.string(),
    color: z.string(),
    startDate: z.string(),
    dueDate: z.string(),
    id: z.string().nullable().optional()
  }),
  milestones: z.array(z.object({
    title: z.string(),
    description: z.string(),
    color: z.string(),
    startDate: z.string(),
    dueDate: z.string(),
    id: z.string().nullable().optional(),
    checklistItems: z.array(z.object({
      title: z.string(),
      description: z.string(),
      estMinutes: z.number().nonnegative().default(0),
      startDate: z.string().optional(),
      dueDate: z.string().optional(),
      id: z.string().nullable().optional()
    })).default([])
  })).default([]),
  notes: z.string().optional()
});

export type Plan = z.infer<typeof PlanSchema>;

export function useAIPlanner() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function chat(messages: { role: "system" | "user" | "assistant"; content: string }[], files?: UploadedFile[]) {
    setLoading(true);
    setError(null);
    try {
      const body: any = { messages };
      
      // Include file URLs if provided
      if (files && files.length > 0) {
        body.files = files.map(f => ({
          name: f.name,
          type: f.type,
          url: f.url,
          size: f.size,
          storagePath: f.storagePath || '', // Include storage path for secure access
          inlineText: f.inlineText // Include extracted text for better grounding
        }));
      }
      
      const { data, error } = await supabase.functions.invoke("chatgpt-assistant", { 
        body
      });
      
      if (error) {
        // Handle improved error responses from edge function
        const errorMessage = getErrorMessage(error);
        setError(errorMessage);
        throw new Error(errorMessage);
      }

      // Validate strict JSON payload
      const plan = PlanSchema.parse(data);
      return plan as Plan;
    } catch (e: any) {
      const errorMessage = getErrorMessage(e);
      setError(errorMessage);
      return null;
    } finally {
      setLoading(false);
    }
  }

  // Helper function to map error responses to user-friendly messages
  function getErrorMessage(error: any): string {
    // Handle Supabase function errors
    if (error instanceof FunctionsHttpError) {
      // Try to parse detailed error from the response body
      if (error.context?.body) {
        try {
          const errorData = JSON.parse(error.context.body);
          
          // Handle specific error types from edge function
          if (errorData.type === 'generation_truncated') {
            return errorData.error || 'AI response was too long. Please try a simpler request with fewer milestones or tasks.';
          }
          
          if (errorData.type === 'parsing_error') {
            return errorData.error || 'Could not parse AI response. Please try again with a simpler request.';
          }
          
          if (errorData.error) {
            return errorData.error;
          }
        } catch (e) {
          // Fallback if JSON parsing fails
        }
      }
      return "AI service temporarily unavailable. Please try again.";
    }
    
    if (error instanceof FunctionsRelayError) {
      return "Network connection issue. Please check your connection.";  
    }
    
    if (error instanceof FunctionsFetchError) {
      return "Failed to connect to AI service. Please try again.";
    }
    
    // If error has specific type information from edge function
    if (error?.error && error?.type) {
      const { error: message, type, openai_status } = error;
      
      switch (type) {
        case 'generation_truncated':
          return 'AI response was too long. Please try a simpler request with fewer milestones or tasks.';
        case 'parsing_error':
          return 'Could not parse AI response. Please try again with a simpler request.';
        case 'insufficient_quota':
          return 'AI service quota exceeded. Please try again later or contact support.';
        case 'rate_limit_error':
          return 'Too many requests. Please wait a moment and try again.';
        case 'configuration_error':
          return 'AI service is not properly configured. Please contact support.';
        case 'api_error':
          if (openai_status === 429) {
            return 'AI service is temporarily overloaded. Please try again in a few minutes.';
          }
          return `AI service error: ${message}`;
        default:
          return message || 'AI service encountered an error';
      }
    }
    
    // Handle standard errors
    if (error?.message) {
      return error.message;
    }
    
    // Fallback
    return "AI service error";
  }

  return { chat, loading, error, PlanSchema };
}