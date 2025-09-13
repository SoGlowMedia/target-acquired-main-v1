import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.55.0'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface Task {
  id: string;
  title: string;
  due_date: string;
  priority: 'low' | 'medium' | 'high';
}

// Priority calculation logic (replicated from frontend)
function calculatePriorityFromDueDate(dueDate: string | null): 'low' | 'medium' | 'high' | null {
  if (!dueDate) {
    return null; // No due date means no automatic priority
  }

  const now = new Date();
  now.setHours(0, 0, 0, 0); // Start of today
  
  const due = new Date(dueDate);
  due.setHours(0, 0, 0, 0); // Start of due date
  
  // If overdue (due date is before today)
  if (due < now) {
    console.log(`Task is overdue (due: ${dueDate}) → HIGH priority`);
    return 'high';
  }
  
  const msPerDay = 24 * 60 * 60 * 1000;
  const daysUntilDue = Math.floor((due.getTime() - now.getTime()) / msPerDay);
  console.log(`Days until due: ${daysUntilDue} for due date: ${dueDate}`);
  
  // Due within 1 day (0 or 1 day) - within 24 hours
  if (daysUntilDue <= 1) {
    console.log(`Due within 24 hours → HIGH priority`);
    return 'high';
  }
  
  // Due within 7 days (less than one week)
  if (daysUntilDue < 7) {
    console.log(`Due within 1 week → MEDIUM priority`);
    return 'medium';
  }
  
  // Due more than 7 days (more than one week)
  console.log(`Due more than 1 week → LOW priority`);
  return 'low';
}

Deno.serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    console.log('Starting automatic priority update job...');

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    
    // Use service role key for admin operations
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Get all tasks with due dates
    console.log('Fetching tasks with due dates...');
    const { data: tasks, error: fetchError } = await supabase
      .from('checklist_items')
      .select('id, title, due_date, priority')
      .not('due_date', 'is', null);

    if (fetchError) {
      console.error('Error fetching tasks:', fetchError);
      throw fetchError;
    }

    console.log(`Found ${tasks?.length || 0} tasks with due dates`);

    const updates = [];
    let updatedCount = 0;

    for (const task of tasks || []) {
      const calculatedPriority = calculatePriorityFromDueDate(task.due_date);
      
      // Only update if calculated priority is different from current
      if (calculatedPriority && calculatedPriority !== task.priority) {
        updates.push({
          id: task.id,
          priority: calculatedPriority
        });
        updatedCount++;
        console.log(`Updating "${task.title}": ${task.priority} → ${calculatedPriority} (due: ${task.due_date})`);
      }
    }

    if (updates.length === 0) {
      console.log('No tasks needed priority updates');
      return new Response(
        JSON.stringify({ 
          success: true, 
          message: 'All priorities are up to date',
          updatedCount: 0,
          totalTasks: tasks?.length || 0
        }), 
        { 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 200 
        }
      );
    }

    // Batch update all tasks
    console.log(`Updating ${updates.length} tasks...`);
    const { error: updateError } = await supabase
      .from('checklist_items')
      .upsert(updates, { onConflict: 'id' });

    if (updateError) {
      console.error('Error updating tasks:', updateError);
      throw updateError;
    }

    console.log(`Successfully updated ${updatedCount} task priorities`);

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: `Updated ${updatedCount} task priorities`,
        updatedCount,
        totalTasks: tasks?.length || 0,
        updates: updates.map(u => ({ id: u.id, newPriority: u.priority }))
      }), 
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200 
      }
    );

  } catch (error) {
    console.error('Priority update job failed:', error);
    
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error.message,
        message: 'Failed to update task priorities'
      }), 
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500 
      }
    );
  }
});