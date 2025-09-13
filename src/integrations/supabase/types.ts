export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "13.0.4"
  }
  public: {
    Tables: {
      admin_users: {
        Row: {
          created_at: string
          granted_at: string
          granted_by: string | null
          id: string
          role: Database["public"]["Enums"]["app_admin_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          granted_at?: string
          granted_by?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_admin_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          granted_at?: string
          granted_by?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_admin_role"]
          user_id?: string
        }
        Relationships: []
      }
      ai_strategies: {
        Row: {
          created_at: string
          id: string
          insights: Json
          project_filters: Json | null
          summary: string | null
          tags: string[] | null
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          insights?: Json
          project_filters?: Json | null
          summary?: string | null
          tags?: string[] | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          insights?: Json
          project_filters?: Json | null
          summary?: string | null
          tags?: string[] | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      calendar_events: {
        Row: {
          calendar_service: string
          created_at: string
          description: string | null
          end_time: string | null
          external_event_id: string | null
          id: string
          is_all_day: boolean
          last_synced_at: string | null
          start_time: string
          sync_status: string | null
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          calendar_service: string
          created_at?: string
          description?: string | null
          end_time?: string | null
          external_event_id?: string | null
          id?: string
          is_all_day?: boolean
          last_synced_at?: string | null
          start_time: string
          sync_status?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          calendar_service?: string
          created_at?: string
          description?: string | null
          end_time?: string | null
          external_event_id?: string | null
          id?: string
          is_all_day?: boolean
          last_synced_at?: string | null
          start_time?: string
          sync_status?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      checklist_items: {
        Row: {
          assignee_id: string | null
          completed_at: string | null
          due_date: string | null
          est_minutes: number | null
          id: string
          milestone_id: string
          order_index: number | null
          priority: Database["public"]["Enums"]["priority_level"]
          start_date: string | null
          status: string | null
          title: string
        }
        Insert: {
          assignee_id?: string | null
          completed_at?: string | null
          due_date?: string | null
          est_minutes?: number | null
          id?: string
          milestone_id: string
          order_index?: number | null
          priority?: Database["public"]["Enums"]["priority_level"]
          start_date?: string | null
          status?: string | null
          title: string
        }
        Update: {
          assignee_id?: string | null
          completed_at?: string | null
          due_date?: string | null
          est_minutes?: number | null
          id?: string
          milestone_id?: string
          order_index?: number | null
          priority?: Database["public"]["Enums"]["priority_level"]
          start_date?: string | null
          status?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "checklist_items_milestone_id_fkey"
            columns: ["milestone_id"]
            isOneToOne: false
            referencedRelation: "milestones"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback: {
        Row: {
          admin_response: string | null
          category: string | null
          created_at: string
          id: string
          message: string
          page_url: string | null
          responded_at: string | null
          responded_by: string | null
          status: Database["public"]["Enums"]["feedback_status"]
          updated_at: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          admin_response?: string | null
          category?: string | null
          created_at?: string
          id?: string
          message: string
          page_url?: string | null
          responded_at?: string | null
          responded_by?: string | null
          status?: Database["public"]["Enums"]["feedback_status"]
          updated_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          admin_response?: string | null
          category?: string | null
          created_at?: string
          id?: string
          message?: string
          page_url?: string | null
          responded_at?: string | null
          responded_by?: string | null
          status?: Database["public"]["Enums"]["feedback_status"]
          updated_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      focus_sessions: {
        Row: {
          checklist_item_id: string | null
          duration_minutes: number | null
          ended_at: string | null
          id: string
          kind: string
          milestone_id: string | null
          project_id: string
          source: string | null
          started_at: string
          study_set_id: string | null
          user_id: string
        }
        Insert: {
          checklist_item_id?: string | null
          duration_minutes?: number | null
          ended_at?: string | null
          id?: string
          kind: string
          milestone_id?: string | null
          project_id: string
          source?: string | null
          started_at: string
          study_set_id?: string | null
          user_id: string
        }
        Update: {
          checklist_item_id?: string | null
          duration_minutes?: number | null
          ended_at?: string | null
          id?: string
          kind?: string
          milestone_id?: string | null
          project_id?: string
          source?: string | null
          started_at?: string
          study_set_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "focus_sessions_checklist_item_id_fkey"
            columns: ["checklist_item_id"]
            isOneToOne: false
            referencedRelation: "checklist_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "focus_sessions_milestone_id_fkey"
            columns: ["milestone_id"]
            isOneToOne: false
            referencedRelation: "milestones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "focus_sessions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "focus_sessions_study_set_id_fkey"
            columns: ["study_set_id"]
            isOneToOne: false
            referencedRelation: "study_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      integrations: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          last_sync_at: string | null
          service_config: Json
          service_config_encrypted: string | null
          service_name: string
          sync_status: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          last_sync_at?: string | null
          service_config?: Json
          service_config_encrypted?: string | null
          service_name: string
          sync_status?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          last_sync_at?: string | null
          service_config?: Json
          service_config_encrypted?: string | null
          service_name?: string
          sync_status?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      milestones: {
        Row: {
          color: string | null
          due_date: string | null
          id: string
          order_index: number | null
          project_id: string
          start_date: string | null
          title: string
        }
        Insert: {
          color?: string | null
          due_date?: string | null
          id?: string
          order_index?: number | null
          project_id: string
          start_date?: string | null
          title: string
        }
        Update: {
          color?: string | null
          due_date?: string | null
          id?: string
          order_index?: number | null
          project_id?: string
          start_date?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "milestones_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      note_attachments: {
        Row: {
          created_at: string
          file_name: string
          file_size: number
          file_type: string
          id: string
          note_id: string
          storage_path: string
          updated_at: string
          uploaded_by: string
        }
        Insert: {
          created_at?: string
          file_name: string
          file_size: number
          file_type: string
          id?: string
          note_id: string
          storage_path: string
          updated_at?: string
          uploaded_by?: string
        }
        Update: {
          created_at?: string
          file_name?: string
          file_size?: number
          file_type?: string
          id?: string
          note_id?: string
          storage_path?: string
          updated_at?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "note_attachments_note_id_fkey"
            columns: ["note_id"]
            isOneToOne: false
            referencedRelation: "project_notes"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          message: string | null
          read_at: string | null
          title: string
          type: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          message?: string | null
          read_at?: string | null
          title: string
          type?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string | null
          read_at?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string | null
          id: string
          profile_visibility: string
          updated_at: string
          user_id: string
          username: string | null
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          profile_visibility?: string
          updated_at?: string
          user_id: string
          username?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          profile_visibility?: string
          updated_at?: string
          user_id?: string
          username?: string | null
        }
        Relationships: []
      }
      project_notes: {
        Row: {
          checklist_item_id: string | null
          content: string | null
          created_at: string
          id: string
          links: string[] | null
          milestone_id: string | null
          project_id: string | null
          tags: string[] | null
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          checklist_item_id?: string | null
          content?: string | null
          created_at?: string
          id?: string
          links?: string[] | null
          milestone_id?: string | null
          project_id?: string | null
          tags?: string[] | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          checklist_item_id?: string | null
          content?: string | null
          created_at?: string
          id?: string
          links?: string[] | null
          milestone_id?: string | null
          project_id?: string | null
          tags?: string[] | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      projects: {
        Row: {
          color: string | null
          due_date: string | null
          id: string
          inserted_at: string | null
          order_index: number | null
          owner_id: string
          start_date: string | null
          title: string
          updated_at: string | null
          workspace_id: string | null
        }
        Insert: {
          color?: string | null
          due_date?: string | null
          id?: string
          inserted_at?: string | null
          order_index?: number | null
          owner_id: string
          start_date?: string | null
          title: string
          updated_at?: string | null
          workspace_id?: string | null
        }
        Update: {
          color?: string | null
          due_date?: string | null
          id?: string
          inserted_at?: string | null
          order_index?: number | null
          owner_id?: string
          start_date?: string | null
          title?: string
          updated_at?: string | null
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "projects_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      security_audit_log: {
        Row: {
          action: string
          created_at: string | null
          id: string
          ip_address: unknown | null
          resource_id: string | null
          resource_type: string
          user_agent: string | null
          user_id: string | null
        }
        Insert: {
          action: string
          created_at?: string | null
          id?: string
          ip_address?: unknown | null
          resource_id?: string | null
          resource_type: string
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string | null
          id?: string
          ip_address?: unknown | null
          resource_id?: string | null
          resource_type?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      study_card_srs: {
        Row: {
          created_at: string
          ease_factor: number
          id: string
          interval_days: number
          next_review_date: string
          repetitions: number
          study_card_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          ease_factor?: number
          id?: string
          interval_days?: number
          next_review_date?: string
          repetitions?: number
          study_card_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          ease_factor?: number
          id?: string
          interval_days?: number
          next_review_date?: string
          repetitions?: number
          study_card_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_card_srs_study_card_id_fkey"
            columns: ["study_card_id"]
            isOneToOne: false
            referencedRelation: "study_cards"
            referencedColumns: ["id"]
          },
        ]
      }
      study_cards: {
        Row: {
          acceptable_answers: string[] | null
          answer: string
          card_type: Database["public"]["Enums"]["study_card_type"]
          concept: string
          created_at: string
          difficulty: Database["public"]["Enums"]["difficulty_level"]
          explanation: string | null
          id: string
          options: Json | null
          question: string
          source_note_id: string | null
          study_set_id: string
        }
        Insert: {
          acceptable_answers?: string[] | null
          answer: string
          card_type?: Database["public"]["Enums"]["study_card_type"]
          concept: string
          created_at?: string
          difficulty?: Database["public"]["Enums"]["difficulty_level"]
          explanation?: string | null
          id?: string
          options?: Json | null
          question: string
          source_note_id?: string | null
          study_set_id: string
        }
        Update: {
          acceptable_answers?: string[] | null
          answer?: string
          card_type?: Database["public"]["Enums"]["study_card_type"]
          concept?: string
          created_at?: string
          difficulty?: Database["public"]["Enums"]["difficulty_level"]
          explanation?: string | null
          id?: string
          options?: Json | null
          question?: string
          source_note_id?: string | null
          study_set_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_cards_study_set_id_fkey"
            columns: ["study_set_id"]
            isOneToOne: false
            referencedRelation: "study_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      study_reviews: {
        Row: {
          id: string
          quality_rating: number
          response_time_ms: number | null
          reviewed_at: string
          study_card_id: string
          user_answer: Json | null
          user_id: string
        }
        Insert: {
          id?: string
          quality_rating: number
          response_time_ms?: number | null
          reviewed_at?: string
          study_card_id: string
          user_answer?: Json | null
          user_id: string
        }
        Update: {
          id?: string
          quality_rating?: number
          response_time_ms?: number | null
          reviewed_at?: string
          study_card_id?: string
          user_answer?: Json | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_reviews_study_card_id_fkey"
            columns: ["study_card_id"]
            isOneToOne: false
            referencedRelation: "study_cards"
            referencedColumns: ["id"]
          },
        ]
      }
      study_sets: {
        Row: {
          concept_tags: string[] | null
          created_at: string
          default_milestone_id: string | null
          default_project_id: string | null
          description: string | null
          id: string
          source_note_ids: string[] | null
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          concept_tags?: string[] | null
          created_at?: string
          default_milestone_id?: string | null
          default_project_id?: string | null
          description?: string | null
          id?: string
          source_note_ids?: string[] | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          concept_tags?: string[] | null
          created_at?: string
          default_milestone_id?: string | null
          default_project_id?: string | null
          description?: string | null
          id?: string
          source_note_ids?: string[] | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_sets_default_milestone_id_fkey"
            columns: ["default_milestone_id"]
            isOneToOne: false
            referencedRelation: "milestones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "study_sets_default_project_id_fkey"
            columns: ["default_project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      subscribers: {
        Row: {
          admin_granted_access: boolean | null
          admin_granted_at: string | null
          admin_granted_by: string | null
          created_at: string
          email_encrypted: string | null
          email_hash: string | null
          id: string
          is_trial: boolean | null
          stripe_customer_id_encrypted: string | null
          subscribed: boolean
          subscription_end: string | null
          subscription_tier: string | null
          trial_end_date: string | null
          trial_start_date: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          admin_granted_access?: boolean | null
          admin_granted_at?: string | null
          admin_granted_by?: string | null
          created_at?: string
          email_encrypted?: string | null
          email_hash?: string | null
          id?: string
          is_trial?: boolean | null
          stripe_customer_id_encrypted?: string | null
          subscribed?: boolean
          subscription_end?: string | null
          subscription_tier?: string | null
          trial_end_date?: string | null
          trial_start_date?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_granted_access?: boolean | null
          admin_granted_at?: string | null
          admin_granted_by?: string | null
          created_at?: string
          email_encrypted?: string | null
          email_hash?: string | null
          id?: string
          is_trial?: boolean | null
          stripe_customer_id_encrypted?: string | null
          subscribed?: boolean
          subscription_end?: string | null
          subscription_tier?: string | null
          trial_end_date?: string | null
          trial_start_date?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      subscription_audit_log: {
        Row: {
          action: string
          id: string
          ip_address: unknown | null
          new_values: Json | null
          old_values: Json | null
          performed_at: string | null
          performed_by: string | null
          record_id: string | null
          table_name: string
          user_agent: string | null
          user_id: string | null
        }
        Insert: {
          action: string
          id?: string
          ip_address?: unknown | null
          new_values?: Json | null
          old_values?: Json | null
          performed_at?: string | null
          performed_by?: string | null
          record_id?: string | null
          table_name?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          id?: string
          ip_address?: unknown | null
          new_values?: Json | null
          old_values?: Json | null
          performed_at?: string | null
          performed_by?: string | null
          record_id?: string | null
          table_name?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      todo_lists: {
        Row: {
          color: string | null
          created_at: string
          description: string | null
          id: string
          milestone_id: string | null
          order_index: number | null
          project_id: string | null
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          color?: string | null
          created_at?: string
          description?: string | null
          id?: string
          milestone_id?: string | null
          order_index?: number | null
          project_id?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          color?: string | null
          created_at?: string
          description?: string | null
          id?: string
          milestone_id?: string | null
          order_index?: number | null
          project_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      todos: {
        Row: {
          checklist_item_id: string | null
          completed: boolean
          completed_at: string | null
          created_at: string
          description: string | null
          due_date: string | null
          id: string
          milestone_id: string | null
          order_index: number | null
          priority: string
          project_id: string | null
          title: string
          todo_list_id: string
          updated_at: string
        }
        Insert: {
          checklist_item_id?: string | null
          completed?: boolean
          completed_at?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          id?: string
          milestone_id?: string | null
          order_index?: number | null
          priority?: string
          project_id?: string | null
          title: string
          todo_list_id: string
          updated_at?: string
        }
        Update: {
          checklist_item_id?: string | null
          completed?: boolean
          completed_at?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          id?: string
          milestone_id?: string | null
          order_index?: number | null
          priority?: string
          project_id?: string | null
          title?: string
          todo_list_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "todos_todo_list_id_fkey"
            columns: ["todo_list_id"]
            isOneToOne: false
            referencedRelation: "todo_lists"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_invite_access_logs: {
        Row: {
          access_type: string
          accessed_at: string
          id: string
          invite_count: number
          ip_address: unknown | null
          user_agent: string | null
          user_id: string
          workspace_id: string
        }
        Insert: {
          access_type: string
          accessed_at?: string
          id?: string
          invite_count?: number
          ip_address?: unknown | null
          user_agent?: string | null
          user_id: string
          workspace_id: string
        }
        Update: {
          access_type?: string
          accessed_at?: string
          id?: string
          invite_count?: number
          ip_address?: unknown | null
          user_agent?: string | null
          user_id?: string
          workspace_id?: string
        }
        Relationships: []
      }
      workspace_invites: {
        Row: {
          created_at: string
          email: string
          email_encrypted: string | null
          expires_at: string | null
          id: string
          role: string
          status: string
          token: string
          used_at: string | null
          used_by: string | null
          workspace_id: string
        }
        Insert: {
          created_at?: string
          email: string
          email_encrypted?: string | null
          expires_at?: string | null
          id?: string
          role: string
          status?: string
          token: string
          used_at?: string | null
          used_by?: string | null
          workspace_id: string
        }
        Update: {
          created_at?: string
          email?: string
          email_encrypted?: string | null
          expires_at?: string | null
          id?: string
          role?: string
          status?: string
          token?: string
          used_at?: string | null
          used_by?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_invites_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_members: {
        Row: {
          joined_at: string
          role: string
          user_id: string
          workspace_id: string
        }
        Insert: {
          joined_at?: string
          role: string
          user_id: string
          workspace_id: string
        }
        Update: {
          joined_at?: string
          role?: string
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "workspace_members_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspaces: {
        Row: {
          color: string | null
          created_at: string
          id: string
          name: string
          owner_id: string
          workspace_type: string
        }
        Insert: {
          color?: string | null
          created_at?: string
          id?: string
          name: string
          owner_id: string
          workspace_type?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          id?: string
          name?: string
          owner_id?: string
          workspace_type?: string
        }
        Relationships: []
      }
    }
    Views: {
      v_concept_mastery: {
        Row: {
          avg_ease_factor: number | null
          avg_interval_days: number | null
          avg_response_time_ms: number | null
          concept_key: string | null
          first_seen_at: string | null
          last_30_correct_rate: number | null
          last_7_correct_rate: number | null
          last_reviewed_at: string | null
          leech_score: number | null
          original_concept: string | null
          status: string | null
          study_set_id: string | null
          total_cards: number | null
          total_reviews: number | null
          user_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "study_cards_study_set_id_fkey"
            columns: ["study_set_id"]
            isOneToOne: false
            referencedRelation: "study_sets"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      admin_grant_free_access: {
        Args: { p_target_email: string; p_target_user_id: string }
        Returns: boolean
      }
      admin_revoke_free_access: {
        Args: { p_target_user_id: string }
        Returns: boolean
      }
      admin_revoke_free_access_secure: {
        Args: { p_target_user_id: string }
        Returns: boolean
      }
      are_workspace_comembers: {
        Args: { user_a: string; user_b: string }
        Returns: boolean
      }
      can_access_subscription_data: {
        Args: { target_user_id: string }
        Returns: boolean
      }
      can_access_subscription_data_secure: {
        Args: { target_user_id: string }
        Returns: boolean
      }
      can_access_workspace_invites: {
        Args: { p_workspace_id: string }
        Returns: boolean
      }
      cleanup_expired_google_tokens: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      cleanup_expired_invites: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      cleanup_expired_workspace_invites: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      create_workspace_invite_secure: {
        Args: { p_email: string; p_role: string; p_workspace_id: string }
        Returns: string
      }
      create_workspace_with_owner: {
        Args:
          | { p_color?: string; p_name: string }
          | { p_color?: string; p_name: string; p_workspace_type?: string }
        Returns: string
      }
      decrypt_sensitive_data: {
        Args: { encrypted_data: string; user_context?: string }
        Returns: string
      }
      decrypt_service_config: {
        Args: { encrypted_data: string; user_context?: string }
        Returns: Json
      }
      decrypt_stripe_data: {
        Args: { encrypted_data: string; user_context?: string }
        Returns: string
      }
      delete_workspace_cascade: {
        Args: { workspace_id_param: string }
        Returns: boolean
      }
      encrypt_sensitive_data: {
        Args: { data_to_encrypt: string; user_context?: string }
        Returns: string
      }
      encrypt_service_config: {
        Args: { config_data: Json; user_context?: string }
        Returns: string
      }
      encrypt_stripe_data: {
        Args: { sensitive_data: string; user_context?: string }
        Returns: string
      }
      end_session: {
        Args: { p_session_id?: string }
        Returns: {
          duration_minutes: number
          id: string
        }[]
      }
      ensure_authenticated: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      get_admin_users_secure: {
        Args: Record<PropertyKey, never>
        Returns: {
          email_masked: string
          granted_at: string
          granted_by: string
          role: string
          user_id: string
        }[]
      }
      get_concept_mastery_secure: {
        Args: { p_study_set_id?: string }
        Returns: {
          avg_ease_factor: number
          avg_interval_days: number
          avg_response_time_ms: number
          concept_key: string
          first_seen_at: string
          last_30_correct_rate: number
          last_7_correct_rate: number
          last_reviewed_at: string
          leech_score: number
          original_concept: string
          status: string
          study_set_id: string
          total_cards: number
          total_reviews: number
          user_id: string
        }[]
      }
      get_decrypted_google_tokens: {
        Args: { p_user_id?: string }
        Returns: {
          access_token: string
          created_at: string
          expiry_ts: string
          refresh_token: string
          scope: string
          token_type: string
          updated_at: string
          user_id: string
        }[]
      }
      get_decrypted_integration_configs: {
        Args: { p_user_id?: string }
        Returns: {
          created_at: string
          id: string
          is_active: boolean
          last_sync_at: string
          service_config: Json
          service_name: string
          sync_status: string
          updated_at: string
          user_id: string
        }[]
      }
      get_decrypted_subscriber_data: {
        Args: { p_user_id: string }
        Returns: {
          admin_granted_access: boolean
          email_address: string
          is_trial: boolean
          stripe_customer_id: string
          subscribed: boolean
          subscription_end: string
          subscription_tier: string
          trial_end_date: string
          trial_start_date: string
          user_id: string
        }[]
      }
      get_google_token_status: {
        Args: { p_user_id?: string }
        Returns: {
          created_at: string
          expiry_ts: string
          scope: string
          status: string
          token_type: string
          updated_at: string
          user_id: string
        }[]
      }
      get_integration_status: {
        Args: { p_user_id?: string }
        Returns: {
          created_at: string
          id: string
          is_active: boolean
          last_sync_at: string
          service_name: string
          sync_status: string
          updated_at: string
          user_id: string
        }[]
      }
      get_my_safe_subscription_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          admin_granted_access: boolean
          created_at: string
          is_trial: boolean
          subscribed: boolean
          subscription_end: string
          subscription_tier: string
          trial_end_date: string
          updated_at: string
          user_id: string
        }[]
      }
      get_my_subscription_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          access_type: string
          expires_at: string
          has_access: boolean
          is_trial: boolean
          subscription_tier: string
        }[]
      }
      get_my_subscription_status_secure: {
        Args: Record<PropertyKey, never>
        Returns: {
          access_type: string
          expires_at: string
          has_access: boolean
          is_trial: boolean
          subscription_tier: string
        }[]
      }
      get_own_subscription_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          access_type: string
          expires_at: string
          has_access: boolean
          is_trial: boolean
          subscription_tier: string
        }[]
      }
      get_privileged_users_secure: {
        Args: Record<PropertyKey, never>
        Returns: {
          access_type: string
          email_masked: string
          granted_at: string
          granted_by: string
          user_id: string
        }[]
      }
      get_secure_subscriber_data: {
        Args: { p_mask_sensitive_data?: boolean; p_user_id?: string }
        Returns: {
          admin_granted_access: boolean
          created_at: string
          email_safe: string
          is_trial: boolean
          stripe_customer_id_safe: string
          subscribed: boolean
          subscription_end: string
          subscription_tier: string
          trial_end_date: string
          trial_start_date: string
          updated_at: string
          user_id: string
        }[]
      }
      get_secure_subscription_status: {
        Args: Record<PropertyKey, never> | { p_user_id: string }
        Returns: {
          has_subscription: boolean
          is_trial: boolean
          subscription_end: string
          subscription_tier: string
        }[]
      }
      get_study_time_rollups: {
        Args: { p_date_from?: string; p_date_to?: string; p_user_id?: string }
        Returns: {
          avg_session_minutes: number
          last_studied_at: string
          milestone_id: string
          milestone_title: string
          project_id: string
          project_title: string
          session_count: number
          study_set_id: string
          study_set_title: string
          total_minutes: number
        }[]
      }
      get_subscriber_secure: {
        Args: { p_user_id: string }
        Returns: {
          email_address: string
          is_trial: boolean
          stripe_customer_id: string
          subscribed: boolean
          subscription_end: string
          subscription_tier: string
          trial_end_date: string
          trial_start_date: string
          user_id: string
        }[]
      }
      get_subscriber_status: {
        Args: { p_reason?: string; p_user_id: string }
        Returns: {
          access_type: string
          expires_at: string
          has_access: boolean
          is_trial: boolean
          trial_expired: boolean
        }[]
      }
      get_subscriber_status_safe: {
        Args: { target_user_id?: string }
        Returns: {
          admin_granted_access: boolean
          created_at: string
          email_masked: string
          is_trial: boolean
          stripe_customer_masked: string
          subscribed: boolean
          subscription_end: string
          subscription_tier: string
          trial_end_date: string
          updated_at: string
          user_id: string
        }[]
      }
      get_tasks: {
        Args: Record<PropertyKey, never>
        Returns: {
          checklist_id: string
          est_minutes: number
          milestone_due_date: string
          milestone_id: string
          milestone_title: string
          project_color: string
          project_id: string
          project_title: string
          status: string
          task_title: string
        }[]
      }
      get_workspace_invite_by_token_secure: {
        Args: { p_token: string }
        Returns: {
          email: string
          expires_at: string
          id: string
          role: string
          status: string
          workspace_id: string
        }[]
      }
      get_workspace_invite_token_secure: {
        Args: { p_invite_id: string; p_workspace_id: string }
        Returns: string
      }
      get_workspace_invites_secure: {
        Args: { p_workspace_id: string }
        Returns: {
          created_at: string
          email_masked: string
          expires_at: string
          id: string
          role: string
          status: string
          workspace_id: string
        }[]
      }
      get_workspace_members_with_profiles: {
        Args: { workspace_id_param: string }
        Returns: {
          avatar_url: string
          full_name: string
          joined_at: string
          role: string
          user_id: string
        }[]
      }
      grant_admin: {
        Args: {
          p_role: string
          p_target_email: string
          p_target_user_id: string
        }
        Returns: boolean
      }
      grant_free_trial: {
        Args: { p_email: string; p_user_id: string }
        Returns: boolean
      }
      has_active_access: {
        Args: { p_user_id: string }
        Returns: {
          access_type: string
          expires_at: string
          has_access: boolean
          is_trial: boolean
          trial_expired: boolean
        }[]
      }
      hash_email: {
        Args: { email_address: string }
        Returns: string
      }
      is_admin: {
        Args: { user_id_param?: string }
        Returns: boolean
      }
      is_owner: {
        Args: { user_id_param?: string }
        Returns: boolean
      }
      is_workspace_admin: {
        Args: { user_id_param?: string; workspace_id_param: string }
        Returns: boolean
      }
      is_workspace_invite_admin: {
        Args: { workspace_id_param: string }
        Returns: boolean
      }
      is_workspace_member: {
        Args: { user_id_param?: string; workspace_id_param: string }
        Returns: boolean
      }
      log_security_event: {
        Args: {
          p_action: string
          p_resource_id?: string
          p_resource_type: string
        }
        Returns: undefined
      }
      mask_email: {
        Args: { email_address: string; user_is_owner: boolean }
        Returns: string
      }
      migrate_workspace_invite_emails_secure: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      revoke_admin: {
        Args: { p_target_user_id: string }
        Returns: boolean
      }
      revoke_google_oauth_tokens: {
        Args: { user_id_param?: string }
        Returns: boolean
      }
      secure_admin_access_check: {
        Args: {
          max_operations_per_hour?: number
          operation_type?: string
          target_resource?: string
        }
        Returns: boolean
      }
      secure_workspace_invite_access: {
        Args: {
          p_access_type?: string
          p_max_requests_per_hour?: number
          p_workspace_id: string
        }
        Returns: boolean
      }
      secure_workspace_invite_access_enhanced: {
        Args: {
          p_access_type?: string
          p_max_requests_per_hour?: number
          p_workspace_id: string
        }
        Returns: boolean
      }
      secure_workspace_invite_access_with_bypass: {
        Args:
          | {
              p_access_type?: string
              p_max_requests_per_hour?: number
              p_workspace_id: string
            }
          | { p_access_type?: string; p_workspace_id: string }
        Returns: boolean
      }
      should_cleanup_logs: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      should_get_free_trial: {
        Args: { p_user_id: string }
        Returns: boolean
      }
      start_session: {
        Args: {
          p_checklist: string
          p_kind: string
          p_milestone: string
          p_project: string
        }
        Returns: string
      }
      store_encrypted_google_token: {
        Args: {
          p_access_token: string
          p_expiry_ts?: string
          p_refresh_token: string
          p_scope?: string
          p_token_type?: string
          p_user_id: string
        }
        Returns: boolean
      }
      store_encrypted_integration_config: {
        Args: {
          p_is_active?: boolean
          p_service_config: Json
          p_service_name: string
          p_user_id: string
        }
        Returns: string
      }
      store_encrypted_subscriber_data: {
        Args: {
          p_admin_granted_access?: boolean
          p_email: string
          p_is_trial?: boolean
          p_stripe_customer_id?: string
          p_subscribed?: boolean
          p_subscription_end?: string
          p_subscription_tier?: string
          p_trial_end_date?: string
          p_trial_start_date?: string
          p_user_id: string
        }
        Returns: boolean
      }
      today_focus_minutes: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      upsert_encrypted_subscriber: {
        Args: {
          p_admin_granted_access?: boolean
          p_email: string
          p_is_trial?: boolean
          p_stripe_customer_id?: string
          p_subscribed?: boolean
          p_subscription_end?: string
          p_subscription_tier?: string
          p_trial_end_date?: string
          p_trial_start_date?: string
          p_user_id: string
        }
        Returns: string
      }
      upsert_secure_subscriber: {
        Args:
          | {
              p_email: string
              p_is_trial?: boolean
              p_stripe_customer_id?: string
              p_subscribed?: boolean
              p_subscription_end?: string
              p_subscription_tier?: string
              p_trial_end_date?: string
              p_trial_start_date?: string
              p_user_id: string
            }
          | {
              p_email: string
              p_is_trial?: boolean
              p_stripe_customer_id?: string
              p_subscribed?: boolean
              p_subscription_end?: string
              p_subscription_tier?: string
              p_trial_end_date?: string
              p_user_id: string
            }
        Returns: undefined
      }
      user_has_subscription_access: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
    }
    Enums: {
      app_admin_role: "owner" | "admin" | "privileged_member"
      difficulty_level: "easy" | "medium" | "hard"
      feedback_status: "open" | "in_review" | "resolved"
      priority_level: "low" | "medium" | "high"
      study_card_type:
        | "flashcard"
        | "qa"
        | "cloze"
        | "multiple_choice"
        | "typed_answer"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_admin_role: ["owner", "admin", "privileged_member"],
      difficulty_level: ["easy", "medium", "hard"],
      feedback_status: ["open", "in_review", "resolved"],
      priority_level: ["low", "medium", "high"],
      study_card_type: [
        "flashcard",
        "qa",
        "cloze",
        "multiple_choice",
        "typed_answer",
      ],
    },
  },
} as const
