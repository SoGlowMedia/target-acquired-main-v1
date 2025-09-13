import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.55.0';
import { getValidAccessToken } from '../_shared/googleTokens.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Get Supabase client and verify JWT
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    
    const supabase = createClient(supabaseUrl, supabaseAnonKey);
    const supabaseService = createClient(supabaseUrl, supabaseServiceKey);

    // Get JWT from Authorization header
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'No authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const jwt = authHeader.replace('Bearer ', '');
    const { data: { user }, error } = await supabase.auth.getUser(jwt);

    if (error || !user) {
      return new Response(JSON.stringify({ error: 'Invalid JWT' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log('Starting calendar sync for user:', user.id);

    // Get valid access token
    const accessToken = await getValidAccessToken(user.id);
    
    if (!accessToken) {
      return new Response(JSON.stringify({ error: 'No valid access token' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Calculate date range: 30 days ago to 90 days from now
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - (30 * 24 * 60 * 60 * 1000));
    const ninetyDaysFromNow = new Date(now.getTime() + (90 * 24 * 60 * 60 * 1000));

    const timeMin = thirtyDaysAgo.toISOString();
    const timeMax = ninetyDaysFromNow.toISOString();

    // Fetch events from Google Calendar
    const calendarUrl = new URL('https://www.googleapis.com/calendar/v3/calendars/primary/events');
    calendarUrl.searchParams.set('singleEvents', 'true');
    calendarUrl.searchParams.set('orderBy', 'startTime');
    calendarUrl.searchParams.set('timeMin', timeMin);
    calendarUrl.searchParams.set('timeMax', timeMax);
    calendarUrl.searchParams.set('maxResults', '2500');

    const calendarResponse = await fetch(calendarUrl.toString(), {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Accept': 'application/json',
      },
    });

    if (!calendarResponse.ok) {
      const errorText = await calendarResponse.text();
      console.error('Google Calendar API error:', errorText);
      return new Response(JSON.stringify({ error: 'Failed to fetch calendar events' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const calendarData = await calendarResponse.json();
    const events = calendarData.items || [];
    
    console.log(`Fetched ${events.length} events from Google Calendar`);

    let imported = 0;
    let updated = 0;

    // Process each event
    for (const event of events) {
      try {
        // Skip events without start time
        if (!event.start) continue;

        // Determine if all-day event
        const isAllDay = !!event.start.date;
        
        // Parse start and end times
        let startTime: string;
        let endTime: string;
        
        if (isAllDay) {
          // All-day events: use date and set to start/end of day
          const startDate = new Date(event.start.date + 'T00:00:00');
          const endDate = event.end?.date ? new Date(event.end.date + 'T00:00:00') : startDate;
          startTime = startDate.toISOString();
          endTime = endDate.toISOString();
        } else {
          // Timed events: use dateTime
          startTime = new Date(event.start.dateTime).toISOString();
          endTime = event.end?.dateTime ? new Date(event.end.dateTime).toISOString() : startTime;
        }

        // Upsert event
        const { error: upsertError } = await supabaseService
          .from('calendar_events')
          .upsert({
            user_id: user.id,
            external_event_id: event.id,
            title: event.summary || 'Untitled Event',
            description: event.description || null,
            start_time: startTime,
            end_time: endTime,
            is_all_day: isAllDay,
            calendar_service: 'google',
            sync_status: 'ok',
            last_synced_at: new Date().toISOString(),
          }, {
            onConflict: 'user_id,external_event_id,calendar_service',
            ignoreDuplicates: false
          });

        if (upsertError) {
          console.error('Error upserting event:', event.id, upsertError);
          continue;
        }

        // Check if this was an insert or update by trying to find existing
        const { data: existing } = await supabaseService
          .from('calendar_events')
          .select('id')
          .eq('user_id', user.id)
          .eq('external_event_id', event.id)
          .eq('calendar_service', 'google')
          .single();

        if (existing) {
          updated++;
        } else {
          imported++;
        }
      } catch (eventError) {
        console.error('Error processing event:', event.id, eventError);
        continue;
      }
    }

    // Update sync timestamp on integration
    await supabaseService
      .from('integrations')
      .update({ 
        last_sync_at: new Date().toISOString(),
        sync_status: 'connected'
      })
      .eq('user_id', user.id)
      .eq('service_name', 'google_calendar');

    console.log(`Calendar sync completed: ${imported} imported, ${updated} updated`);

    return new Response(JSON.stringify({ imported, updated }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Error in calendar-sync:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});