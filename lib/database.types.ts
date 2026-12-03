export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      announcements: {
        Row: {
          body: string
          course_id: string | null
          created_at: string
          created_by: string | null
          id: string
          recipient_count: number | null
          sent_at: string | null
          subject: string
        }
        Insert: {
          body: string
          course_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          recipient_count?: number | null
          sent_at?: string | null
          subject: string
        }
        Update: {
          body?: string
          course_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          recipient_count?: number | null
          sent_at?: string | null
          subject?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcements_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      answers: {
        Row: {
          author_id: string | null
          author_label: string
          body: string
          created_at: string
          id: string
          question_id: string
          updated_at: string
        }
        Insert: {
          author_id?: string | null
          author_label?: string
          body: string
          created_at?: string
          id?: string
          question_id: string
          updated_at?: string
        }
        Update: {
          author_id?: string | null
          author_label?: string
          body?: string
          created_at?: string
          id?: string
          question_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "answers_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value: Json
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: Json
        }
        Relationships: [
          {
            foreignKeyName: "app_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          details: Json
          id: number
          occurred_at: string
          target_id: string | null
          target_type: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          details?: Json
          id?: never
          occurred_at?: string
          target_id?: string | null
          target_type?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          details?: Json
          id?: never
          occurred_at?: string
          target_id?: string | null
          target_type?: string | null
        }
        Relationships: []
      }
      certificates: {
        Row: {
          certificate_number: string
          course_id: string
          course_title: string
          id: string
          issued_at: string
          recipient_name: string
          revoked_at: string | null
          revoked_reason: string | null
          user_id: string
        }
        Insert: {
          certificate_number: string
          course_id: string
          course_title: string
          id?: string
          issued_at?: string
          recipient_name: string
          revoked_at?: string | null
          revoked_reason?: string | null
          user_id: string
        }
        Update: {
          certificate_number?: string
          course_id?: string
          course_title?: string
          id?: string
          issued_at?: string
          recipient_name?: string
          revoked_at?: string | null
          revoked_reason?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "certificates_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificates_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          archived_at: string | null
          brand_color: string | null
          cover_back_path: string | null
          cover_image_path: string | null
          cover_spine_path: string | null
          cover_theme: string
          created_at: string
          currency: string
          description: string | null
          id: string
          is_featured: boolean
          price_cents: number
          published_at: string | null
          search_tsv: unknown
          slug: string
          sort_order: number
          status: Database["public"]["Enums"]["course_status"]
          subtitle: string | null
          title: string
          trailer_bunny_video_id: string | null
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          brand_color?: string | null
          cover_back_path?: string | null
          cover_image_path?: string | null
          cover_spine_path?: string | null
          cover_theme?: string
          created_at?: string
          currency?: string
          description?: string | null
          id?: string
          is_featured?: boolean
          price_cents?: number
          published_at?: string | null
          search_tsv?: unknown
          slug: string
          sort_order?: number
          status?: Database["public"]["Enums"]["course_status"]
          subtitle?: string | null
          title: string
          trailer_bunny_video_id?: string | null
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          brand_color?: string | null
          cover_back_path?: string | null
          cover_image_path?: string | null
          cover_spine_path?: string | null
          cover_theme?: string
          created_at?: string
          currency?: string
          description?: string | null
          id?: string
          is_featured?: boolean
          price_cents?: number
          published_at?: string | null
          search_tsv?: unknown
          slug?: string
          sort_order?: number
          status?: Database["public"]["Enums"]["course_status"]
          subtitle?: string | null
          title?: string
          trailer_bunny_video_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      email_outbox: {
        Row: {
          attempts: number
          created_at: string
          dedupe_key: string
          delivery_status: string | null
          id: string
          kind: string
          last_error: string | null
          locked_until: string | null
          next_attempt_at: string
          payload: Json
          provider_message_id: string | null
          sent_at: string | null
          status: Database["public"]["Enums"]["email_status"]
          to_email: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          attempts?: number
          created_at?: string
          dedupe_key: string
          delivery_status?: string | null
          id?: string
          kind: string
          last_error?: string | null
          locked_until?: string | null
          next_attempt_at?: string
          payload?: Json
          provider_message_id?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["email_status"]
          to_email: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          attempts?: number
          created_at?: string
          dedupe_key?: string
          delivery_status?: string | null
          id?: string
          kind?: string
          last_error?: string | null
          locked_until?: string | null
          next_attempt_at?: string
          payload?: Json
          provider_message_id?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["email_status"]
          to_email?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "email_outbox_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      enrollments: {
        Row: {
          course_id: string
          created_at: string
          granted_by: string | null
          id: string
          note: string | null
          order_id: string | null
          revoked_at: string | null
          revoked_by: string | null
          revoked_reason: string | null
          source: Database["public"]["Enums"]["enrollment_source"]
          suspended_at: string | null
          user_id: string
        }
        Insert: {
          course_id: string
          created_at?: string
          granted_by?: string | null
          id?: string
          note?: string | null
          order_id?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          revoked_reason?: string | null
          source: Database["public"]["Enums"]["enrollment_source"]
          suspended_at?: string | null
          user_id: string
        }
        Update: {
          course_id?: string
          created_at?: string
          granted_by?: string | null
          id?: string
          note?: string | null
          order_id?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          revoked_reason?: string | null
          source?: Database["public"]["Enums"]["enrollment_source"]
          suspended_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "enrollments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrollments_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrollments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrollments_revoked_by_fkey"
            columns: ["revoked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrollments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_media: {
        Row: {
          audio_duration_seconds: number | null
          audio_path: string | null
          bunny_video_id: string | null
          caption_languages: string[]
          lesson_id: string
          updated_at: string
          upload_filename: string | null
          video_error: string | null
          video_event_at: string | null
          video_status: Database["public"]["Enums"]["video_status"]
        }
        Insert: {
          audio_duration_seconds?: number | null
          audio_path?: string | null
          bunny_video_id?: string | null
          caption_languages?: string[]
          lesson_id: string
          updated_at?: string
          upload_filename?: string | null
          video_error?: string | null
          video_event_at?: string | null
          video_status?: Database["public"]["Enums"]["video_status"]
        }
        Update: {
          audio_duration_seconds?: number | null
          audio_path?: string | null
          bunny_video_id?: string | null
          caption_languages?: string[]
          lesson_id?: string
          updated_at?: string
          upload_filename?: string | null
          video_error?: string | null
          video_event_at?: string | null
          video_status?: Database["public"]["Enums"]["video_status"]
        }
        Relationships: [
          {
            foreignKeyName: "lesson_media_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: true
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_progress: {
        Row: {
          completed_at: string | null
          completed_via: string | null
          last_position_seconds: number
          lesson_id: string
          max_position_seconds: number
          updated_at: string
          user_id: string
          watched_seconds: number
        }
        Insert: {
          completed_at?: string | null
          completed_via?: string | null
          last_position_seconds?: number
          lesson_id: string
          max_position_seconds?: number
          updated_at?: string
          user_id: string
          watched_seconds?: number
        }
        Update: {
          completed_at?: string | null
          completed_via?: string | null
          last_position_seconds?: number
          lesson_id?: string
          max_position_seconds?: number
          updated_at?: string
          user_id?: string
          watched_seconds?: number
        }
        Relationships: [
          {
            foreignKeyName: "lesson_progress_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_progress_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_resources: {
        Row: {
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["resource_kind"]
          lesson_id: string
          position: number
          size_bytes: number | null
          storage_path: string
          title: string
        }
        Insert: {
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["resource_kind"]
          lesson_id: string
          position?: number
          size_bytes?: number | null
          storage_path: string
          title: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["resource_kind"]
          lesson_id?: string
          position?: number
          size_bytes?: number | null
          storage_path?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_resources_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_transcripts: {
        Row: {
          edited_at: string | null
          edited_by: string | null
          lesson_id: string
          source: string
          transcript_text: string
          transcript_tsv: unknown
          updated_at: string
        }
        Insert: {
          edited_at?: string | null
          edited_by?: string | null
          lesson_id: string
          source?: string
          transcript_text?: string
          transcript_tsv?: unknown
          updated_at?: string
        }
        Update: {
          edited_at?: string | null
          edited_by?: string | null
          lesson_id?: string
          source?: string
          transcript_text?: string
          transcript_tsv?: unknown
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_transcripts_edited_by_fkey"
            columns: ["edited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_transcripts_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: true
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      lessons: {
        Row: {
          course_id: string
          created_at: string
          description: string | null
          duration_seconds: number | null
          id: string
          is_free_preview: boolean
          position: number
          published: boolean
          search_tsv: unknown
          title: string
          updated_at: string
        }
        Insert: {
          course_id: string
          created_at?: string
          description?: string | null
          duration_seconds?: number | null
          id?: string
          is_free_preview?: boolean
          position: number
          published?: boolean
          search_tsv?: unknown
          title: string
          updated_at?: string
        }
        Update: {
          course_id?: string
          created_at?: string
          description?: string | null
          duration_seconds?: number | null
          id?: string
          is_free_preview?: boolean
          position?: number
          published?: boolean
          search_tsv?: unknown
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lessons_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          amount_discount_cents: number
          amount_refunded_cents: number
          amount_subtotal_cents: number
          amount_total_cents: number
          course_id: string
          created_at: string
          currency: string
          dispute_status: string | null
          id: string
          livemode: boolean
          needs_review: boolean
          promotion_code: string | null
          review_reason: string | null
          status: Database["public"]["Enums"]["order_status"]
          stripe_account_id: string
          stripe_checkout_session_id: string
          stripe_dispute_id: string | null
          stripe_payment_intent_id: string | null
          updated_at: string
          user_id: string | null
        }
        Insert: {
          amount_discount_cents?: number
          amount_refunded_cents?: number
          amount_subtotal_cents: number
          amount_total_cents: number
          course_id: string
          created_at?: string
          currency: string
          dispute_status?: string | null
          id?: string
          livemode: boolean
          needs_review?: boolean
          promotion_code?: string | null
          review_reason?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          stripe_account_id: string
          stripe_checkout_session_id: string
          stripe_dispute_id?: string | null
          stripe_payment_intent_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          amount_discount_cents?: number
          amount_refunded_cents?: number
          amount_subtotal_cents?: number
          amount_total_cents?: number
          course_id?: string
          created_at?: string
          currency?: string
          dispute_status?: string | null
          id?: string
          livemode?: boolean
          needs_review?: boolean
          promotion_code?: string | null
          review_reason?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          stripe_account_id?: string
          stripe_checkout_session_id?: string
          stripe_dispute_id?: string | null
          stripe_payment_intent_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          full_name: string | null
          id: string
          last_active_at: string | null
          last_reminder_sent_at: string | null
          marketing_opt_in: boolean
          reminder_emails: boolean
          role: Database["public"]["Enums"]["user_role"]
          signup_source: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          email: string
          full_name?: string | null
          id: string
          last_active_at?: string | null
          last_reminder_sent_at?: string | null
          marketing_opt_in?: boolean
          reminder_emails?: boolean
          role?: Database["public"]["Enums"]["user_role"]
          signup_source?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          last_active_at?: string | null
          last_reminder_sent_at?: string | null
          marketing_opt_in?: boolean
          reminder_emails?: boolean
          role?: Database["public"]["Enums"]["user_role"]
          signup_source?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      questions: {
        Row: {
          answered_at: string | null
          body: string
          created_at: string
          id: string
          is_public: boolean
          lesson_id: string
          status: Database["public"]["Enums"]["question_status"]
          user_id: string | null
        }
        Insert: {
          answered_at?: string | null
          body: string
          created_at?: string
          id?: string
          is_public?: boolean
          lesson_id: string
          status?: Database["public"]["Enums"]["question_status"]
          user_id?: string | null
        }
        Update: {
          answered_at?: string | null
          body?: string
          created_at?: string
          id?: string
          is_public?: boolean
          lesson_id?: string
          status?: Database["public"]["Enums"]["question_status"]
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "questions_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_attempts: {
        Row: {
          answers: Json
          id: string
          passed: boolean
          quiz_id: string
          score_percent: number
          submitted_at: string
          user_id: string
        }
        Insert: {
          answers: Json
          id?: string
          passed: boolean
          quiz_id: string
          score_percent: number
          submitted_at?: string
          user_id: string
        }
        Update: {
          answers?: Json
          id?: string
          passed?: boolean
          quiz_id?: string
          score_percent?: number
          submitted_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_attempts_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: false
            referencedRelation: "quizzes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quiz_attempts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_options: {
        Row: {
          body: string
          id: string
          is_correct: boolean
          position: number
          question_id: string
        }
        Insert: {
          body: string
          id?: string
          is_correct?: boolean
          position?: number
          question_id: string
        }
        Update: {
          body?: string
          id?: string
          is_correct?: boolean
          position?: number
          question_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_options_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "quiz_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_questions: {
        Row: {
          explanation: string | null
          id: string
          position: number
          prompt: string
          quiz_id: string
        }
        Insert: {
          explanation?: string | null
          id?: string
          position?: number
          prompt: string
          quiz_id: string
        }
        Update: {
          explanation?: string | null
          id?: string
          position?: number
          prompt?: string
          quiz_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_questions_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: false
            referencedRelation: "quizzes"
            referencedColumns: ["id"]
          },
        ]
      }
      quizzes: {
        Row: {
          created_at: string
          id: string
          lesson_id: string
          pass_percent: number
          published: boolean
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          lesson_id: string
          pass_percent?: number
          published?: boolean
          title?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          lesson_id?: string
          pass_percent?: number
          published?: boolean
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quizzes_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: true
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      reflection_questions: {
        Row: {
          created_at: string
          id: string
          lesson_id: string
          position: number
          prompt: string
        }
        Insert: {
          created_at?: string
          id?: string
          lesson_id: string
          position?: number
          prompt: string
        }
        Update: {
          created_at?: string
          id?: string
          lesson_id?: string
          position?: number
          prompt?: string
        }
        Relationships: [
          {
            foreignKeyName: "reflection_questions_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      reflection_responses: {
        Row: {
          created_at: string
          id: string
          question_id: string
          response: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          question_id: string
          response: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          question_id?: string
          response?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reflection_responses_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "reflection_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reflection_responses_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      stripe_catalog: {
        Row: {
          course_id: string
          currency: string
          livemode: boolean
          stripe_account_id: string
          stripe_price_id: string
          stripe_product_id: string
          unit_amount: number
          updated_at: string
        }
        Insert: {
          course_id: string
          currency: string
          livemode: boolean
          stripe_account_id: string
          stripe_price_id: string
          stripe_product_id: string
          unit_amount: number
          updated_at?: string
        }
        Update: {
          course_id?: string
          currency?: string
          livemode?: boolean
          stripe_account_id?: string
          stripe_price_id?: string
          stripe_product_id?: string
          unit_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stripe_catalog_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      stripe_events: {
        Row: {
          id: string
          livemode: boolean
          processed_at: string
          type: string
        }
        Insert: {
          id: string
          livemode: boolean
          processed_at?: string
          type: string
        }
        Update: {
          id?: string
          livemode?: boolean
          processed_at?: string
          type?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      analytics_courses: {
        Args: { p_actor: string; p_livemode: boolean }
        Returns: {
          active: number
          completed: number
          course_id: string
          granted: number
          net_cents: number
          purchased: number
          status: Database["public"]["Enums"]["course_status"]
          title: string
        }[]
      }
      analytics_lesson_completion: {
        Args: { p_actor: string; p_course: string }
        Returns: {
          completed: number
          lesson_id: string
          lesson_position: number
          title: string
        }[]
      }
      analytics_monthly_revenue: {
        Args: { p_actor: string; p_livemode: boolean; p_months?: number }
        Returns: {
          currency: string
          month: string
          net_cents: number
          orders: number
        }[]
      }
      analytics_summary: {
        Args: { p_actor: string; p_livemode: boolean }
        Returns: Json
      }
      apply_dispute_state: {
        Args: {
          p_dispute_id: string
          p_payment_intent_id: string
          p_status: string
        }
        Returns: string
      }
      apply_refund_state: {
        Args: { p_amount_refunded_cents: number; p_payment_intent_id: string }
        Returns: string
      }
      bootstrap_first_admin: { Args: { p_user: string }; Returns: boolean }
      claim_email_jobs: {
        Args: { p_limit?: number }
        Returns: {
          attempts: number
          created_at: string
          dedupe_key: string
          delivery_status: string | null
          id: string
          kind: string
          last_error: string | null
          locked_until: string | null
          next_attempt_at: string
          payload: Json
          provider_message_id: string | null
          sent_at: string | null
          status: Database["public"]["Enums"]["email_status"]
          to_email: string
          updated_at: string
          user_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "email_outbox"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      complete_email_job: {
        Args: { p_id: string; p_provider_message_id: string }
        Returns: undefined
      }
      correct_certificate_name: {
        Args: { p_actor: string; p_certificate: string; p_name: string }
        Returns: undefined
      }
      delete_quiz: {
        Args: { p_actor: string; p_lesson: string }
        Returns: undefined
      }
      fail_email_job: {
        Args: { p_error: string; p_id: string; p_retryable: boolean }
        Returns: undefined
      }
      fulfill_checkout_session: {
        Args: {
          p_course_id: string
          p_currency: string
          p_discount_cents: number
          p_livemode: boolean
          p_payment_intent_id: string
          p_promotion_code: string
          p_review_reason?: string
          p_session_id: string
          p_stripe_account_id: string
          p_subtotal_cents: number
          p_total_cents: number
          p_user_id: string
        }
        Returns: {
          already_enrolled: boolean
          created: boolean
          order_id: string
        }[]
      }
      grant_course_access: {
        Args: {
          p_actor: string
          p_course: string
          p_note?: string
          p_source: Database["public"]["Enums"]["enrollment_source"]
          p_user: string
        }
        Returns: string
      }
      has_course_access: { Args: { p_course: string }; Returns: boolean }
      issue_my_certificate: {
        Args: { p_course: string }
        Returns: {
          certificate_number: string
          course_id: string
          course_title: string
          id: string
          issued_at: string
          recipient_name: string
          revoked_at: string | null
          revoked_reason: string | null
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "certificates"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      lesson_questions: {
        Args: { p_lesson: string }
        Returns: {
          answered_at: string
          answers: Json
          body: string
          created_at: string
          id: string
          is_mine: boolean
          is_public: boolean
          lesson_id: string
          status: Database["public"]["Enums"]["question_status"]
        }[]
      }
      log_admin_action: {
        Args: {
          p_action: string
          p_actor: string
          p_details?: Json
          p_target_id: string
          p_target_type: string
        }
        Returns: undefined
      }
      queue_announcement: {
        Args: { p_actor: string; p_announcement: string }
        Returns: number
      }
      queue_study_reminders: { Args: { p_limit?: number }; Returns: number }
      record_email_delivery: {
        Args: { p_delivery_status: string; p_provider_message_id: string }
        Returns: undefined
      }
      reorder_lessons: {
        Args: { p_actor: string; p_course: string; p_lesson_ids: string[] }
        Returns: undefined
      }
      restore_certificate: {
        Args: { p_actor: string; p_certificate: string; p_note: string }
        Returns: undefined
      }
      revoke_certificate: {
        Args: { p_actor: string; p_certificate: string; p_reason: string }
        Returns: undefined
      }
      revoke_course_access: {
        Args: { p_actor: string; p_enrollment: string; p_note?: string }
        Returns: undefined
      }
      save_lesson_progress: {
        Args: { p_lesson: string; p_position_seconds: number }
        Returns: {
          completed_at: string | null
          completed_via: string | null
          last_position_seconds: number
          lesson_id: string
          max_position_seconds: number
          updated_at: string
          user_id: string
          watched_seconds: number
        }
        SetofOptions: {
          from: "*"
          to: "lesson_progress"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_quiz: {
        Args: { p_actor: string; p_lesson: string; p_quiz: Json }
        Returns: string
      }
      search_catalog: {
        Args: { p_limit?: number; p_query: string }
        Returns: {
          course_id: string
          course_slug: string
          course_title: string
          lesson_id: string
          lesson_title: string
          locked: boolean
          result_type: string
          score: number
          snippet: string
        }[]
      }
      set_admin_role: {
        Args: { p_actor: string; p_is_admin: boolean; p_target: string }
        Returns: undefined
      }
      set_lesson_complete: {
        Args: { p_complete: boolean; p_lesson: string }
        Returns: {
          completed_at: string | null
          completed_via: string | null
          last_position_seconds: number
          lesson_id: string
          max_position_seconds: number
          updated_at: string
          user_id: string
          watched_seconds: number
        }
        SetofOptions: {
          from: "*"
          to: "lesson_progress"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      submit_quiz_attempt: {
        Args: { p_answers: Json; p_quiz: string }
        Returns: Json
      }
      user_can_view_lesson: {
        Args: { p_lesson: string; p_user: string }
        Returns: boolean
      }
      user_has_course_access: {
        Args: { p_course: string; p_user: string }
        Returns: boolean
      }
      user_is_admin: { Args: { p_user: string }; Returns: boolean }
      verify_certificate: {
        Args: { p_number: string }
        Returns: {
          course_title: string
          is_valid: boolean
          issued_at: string
          recipient_name: string
        }[]
      }
    }
    Enums: {
      course_status: "draft" | "published" | "archived"
      email_status: "queued" | "sending" | "sent" | "failed" | "suppressed"
      enrollment_source: "purchase" | "coupon" | "complimentary" | "scholarship"
      order_status: "paid" | "partially_refunded" | "refunded"
      question_status: "open" | "answered" | "closed"
      resource_kind: "study_guide" | "notes" | "other"
      user_role: "student" | "admin"
      video_status: "none" | "uploading" | "processing" | "ready" | "failed"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      course_status: ["draft", "published", "archived"],
      email_status: ["queued", "sending", "sent", "failed", "suppressed"],
      enrollment_source: ["purchase", "coupon", "complimentary", "scholarship"],
      order_status: ["paid", "partially_refunded", "refunded"],
      question_status: ["open", "answered", "closed"],
      resource_kind: ["study_guide", "notes", "other"],
      user_role: ["student", "admin"],
      video_status: ["none", "uploading", "processing", "ready", "failed"],
    },
  },
} as const

