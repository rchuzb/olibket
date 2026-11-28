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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      audit_events: {
        Row: {
          action: string
          actor_user_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string
          id: string
          metadata: Json
        }
        Insert: {
          action: string
          actor_user_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: string
          metadata?: Json
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
          metadata?: Json
        }
        Relationships: []
      }
      collection_corrections: {
        Row: {
          collection_event_id: string
          created_at: string
          id: string
          new_note: string | null
          new_outcome: Database["public"]["Enums"]["driver_outcome"]
          original_note: string | null
          original_outcome: Database["public"]["Enums"]["driver_outcome"]
          original_response: Database["public"]["Enums"]["household_response"]
          reason: string
          requested_by: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        Insert: {
          collection_event_id: string
          created_at?: string
          id?: string
          new_note?: string | null
          new_outcome: Database["public"]["Enums"]["driver_outcome"]
          original_note?: string | null
          original_outcome: Database["public"]["Enums"]["driver_outcome"]
          original_response: Database["public"]["Enums"]["household_response"]
          reason: string
          requested_by: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          collection_event_id?: string
          created_at?: string
          id?: string
          new_note?: string | null
          new_outcome?: Database["public"]["Enums"]["driver_outcome"]
          original_note?: string | null
          original_outcome?: Database["public"]["Enums"]["driver_outcome"]
          original_response?: Database["public"]["Enums"]["household_response"]
          reason?: string
          requested_by?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "collection_corrections_collection_event_id_fkey"
            columns: ["collection_event_id"]
            isOneToOne: false
            referencedRelation: "collection_events"
            referencedColumns: ["id"]
          },
        ]
      }
      collection_events: {
        Row: {
          driver_note: string | null
          driver_outcome: Database["public"]["Enums"]["driver_outcome"]
          driver_recorded_at: string
          household_id: string
          household_responded_at: string | null
          household_response: Database["public"]["Enums"]["household_response"]
          id: string
          is_demo: boolean
          route_id: string
          waste_request_id: string | null
        }
        Insert: {
          driver_note?: string | null
          driver_outcome: Database["public"]["Enums"]["driver_outcome"]
          driver_recorded_at?: string
          household_id: string
          household_responded_at?: string | null
          household_response?: Database["public"]["Enums"]["household_response"]
          id?: string
          is_demo?: boolean
          route_id: string
          waste_request_id?: string | null
        }
        Update: {
          driver_note?: string | null
          driver_outcome?: Database["public"]["Enums"]["driver_outcome"]
          driver_recorded_at?: string
          household_id?: string
          household_responded_at?: string | null
          household_response?: Database["public"]["Enums"]["household_response"]
          id?: string
          is_demo?: boolean
          route_id?: string
          waste_request_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "collection_events_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_events_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "routes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_events_waste_request_id_fkey"
            columns: ["waste_request_id"]
            isOneToOne: false
            referencedRelation: "waste_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      demo_billing_accounts: {
        Row: {
          account_number: string
          balance_uzs: number
          household_id: string
          id: string
        }
        Insert: {
          account_number: string
          balance_uzs?: number
          household_id: string
          id?: string
        }
        Update: {
          account_number?: string
          balance_uzs?: number
          household_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "demo_billing_accounts_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: true
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      demo_payment_transactions: {
        Row: {
          account_id: string
          amount_uzs: number
          created_at: string
          failure_reason: string | null
          id: string
          idempotency_key: string
          receipt_number: string
          status: string
        }
        Insert: {
          account_id: string
          amount_uzs: number
          created_at?: string
          failure_reason?: string | null
          id?: string
          idempotency_key: string
          receipt_number: string
          status: string
        }
        Update: {
          account_id?: string
          amount_uzs?: number
          created_at?: string
          failure_reason?: string | null
          id?: string
          idempotency_key?: string
          receipt_number?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "demo_payment_transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "demo_billing_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      disputes: {
        Row: {
          collection_event_id: string
          created_at: string
          description: string
          follow_up_note: string | null
          household_id: string
          id: string
          is_demo: boolean
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: Database["public"]["Enums"]["dispute_status"]
        }
        Insert: {
          collection_event_id: string
          created_at?: string
          description: string
          follow_up_note?: string | null
          household_id: string
          id?: string
          is_demo?: boolean
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["dispute_status"]
        }
        Update: {
          collection_event_id?: string
          created_at?: string
          description?: string
          follow_up_note?: string | null
          household_id?: string
          id?: string
          is_demo?: boolean
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["dispute_status"]
        }
        Relationships: [
          {
            foreignKeyName: "disputes_collection_event_id_fkey"
            columns: ["collection_event_id"]
            isOneToOne: false
            referencedRelation: "collection_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disputes_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      household_members: {
        Row: {
          household_id: string
          user_id: string
        }
        Insert: {
          household_id: string
          user_id: string
        }
        Update: {
          household_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "household_members_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      households: {
        Row: {
          active: boolean
          house_number: string
          id: string
          is_demo: boolean
          last_household_confirmed_collection_at: string | null
          latitude: number | null
          longitude: number | null
          resident_count: number
          street_id: string
        }
        Insert: {
          active?: boolean
          house_number: string
          id?: string
          is_demo?: boolean
          last_household_confirmed_collection_at?: string | null
          latitude?: number | null
          longitude?: number | null
          resident_count?: number
          street_id: string
        }
        Update: {
          active?: boolean
          house_number?: string
          id?: string
          is_demo?: boolean
          last_household_confirmed_collection_at?: string | null
          latitude?: number | null
          longitude?: number | null
          resident_count?: number
          street_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "households_street_id_fkey"
            columns: ["street_id"]
            isOneToOne: false
            referencedRelation: "streets"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_deliveries: {
        Row: {
          channel: string
          created_at: string
          delivery_status: string
          error_message: string | null
          id: string
          notification_id: string
          provider_reference: string | null
        }
        Insert: {
          channel: string
          created_at?: string
          delivery_status: string
          error_message?: string | null
          id?: string
          notification_id: string
          provider_reference?: string | null
        }
        Update: {
          channel?: string
          created_at?: string
          delivery_status?: string
          error_message?: string | null
          id?: string
          notification_id?: string
          provider_reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notification_deliveries_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          dedupe_key: string | null
          id: string
          read_at: string | null
          recipient_user_id: string
          related_entity_id: string | null
          related_entity_type: string | null
          title: string
          type: string
        }
        Insert: {
          body: string
          created_at?: string
          dedupe_key?: string | null
          id?: string
          read_at?: string | null
          recipient_user_id: string
          related_entity_id?: string | null
          related_entity_type?: string | null
          title: string
          type: string
        }
        Update: {
          body?: string
          created_at?: string
          dedupe_key?: string | null
          id?: string
          read_at?: string | null
          recipient_user_id?: string
          related_entity_id?: string | null
          related_entity_type?: string | null
          title?: string
          type?: string
        }
        Relationships: []
      }
      operational_imports: {
        Row: {
          actor_user_id: string
          created_at: string
          id: string
          result: Json
        }
        Insert: {
          actor_user_id: string
          created_at?: string
          id: string
          result: Json
        }
        Update: {
          actor_user_id?: string
          created_at?: string
          id?: string
          result?: Json
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string
          id: string
          phone: string | null
        }
        Insert: {
          created_at?: string
          full_name?: string
          id: string
          phone?: string | null
        }
        Update: {
          created_at?: string
          full_name?: string
          id?: string
          phone?: string | null
        }
        Relationships: []
      }
      route_households: {
        Row: {
          household_id: string
          route_id: string
          street_id: string
        }
        Insert: {
          household_id: string
          route_id: string
          street_id: string
        }
        Update: {
          household_id?: string
          route_id?: string
          street_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "route_households_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "route_households_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "routes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "route_households_street_id_fkey"
            columns: ["street_id"]
            isOneToOne: false
            referencedRelation: "streets"
            referencedColumns: ["id"]
          },
        ]
      }
      route_streets: {
        Row: {
          route_id: string
          stop_order: number
          street_id: string
        }
        Insert: {
          route_id: string
          stop_order: number
          street_id: string
        }
        Update: {
          route_id?: string
          stop_order?: number
          street_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "route_streets_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "routes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "route_streets_street_id_fkey"
            columns: ["street_id"]
            isOneToOne: false
            referencedRelation: "streets"
            referencedColumns: ["id"]
          },
        ]
      }
      routes: {
        Row: {
          actual_completed_at: string | null
          actual_started_at: string | null
          completion_note: string | null
          created_at: string
          created_by: string
          delay_reason: string | null
          driver_id: string
          id: string
          idempotency_key: string | null
          is_demo: boolean
          planned_end_at: string
          planned_start_at: string
          route_number: number | null
          status: Database["public"]["Enums"]["route_status"]
          vehicle_id: string
        }
        Insert: {
          actual_completed_at?: string | null
          actual_started_at?: string | null
          completion_note?: string | null
          created_at?: string
          created_by: string
          delay_reason?: string | null
          driver_id: string
          id?: string
          idempotency_key?: string | null
          is_demo?: boolean
          planned_end_at: string
          planned_start_at: string
          route_number?: number | null
          status?: Database["public"]["Enums"]["route_status"]
          vehicle_id: string
        }
        Update: {
          actual_completed_at?: string | null
          actual_started_at?: string | null
          completion_note?: string | null
          created_at?: string
          created_by?: string
          delay_reason?: string | null
          driver_id?: string
          id?: string
          idempotency_key?: string | null
          is_demo?: boolean
          planned_end_at?: string
          planned_start_at?: string
          route_number?: number | null
          status?: Database["public"]["Enums"]["route_status"]
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "routes_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      service_tickets: {
        Row: {
          category: string
          collection_event_id: string | null
          created_at: string
          description: string
          dispute_id: string | null
          follow_up_route_id: string | null
          household_id: string
          id: string
          idempotency_key: string
          is_demo: boolean
          latest_update: string | null
          resolution_note: string | null
          resolved_at: string | null
          responsible_team: string
          route_id: string | null
          status: string
          ticket_number: number
          updated_at: string
          waste_request_id: string | null
        }
        Insert: {
          category?: string
          collection_event_id?: string | null
          created_at?: string
          description: string
          dispute_id?: string | null
          follow_up_route_id?: string | null
          household_id: string
          id?: string
          idempotency_key?: string
          is_demo?: boolean
          latest_update?: string | null
          resolution_note?: string | null
          resolved_at?: string | null
          responsible_team?: string
          route_id?: string | null
          status?: string
          ticket_number?: never
          updated_at?: string
          waste_request_id?: string | null
        }
        Update: {
          category?: string
          collection_event_id?: string | null
          created_at?: string
          description?: string
          dispute_id?: string | null
          follow_up_route_id?: string | null
          household_id?: string
          id?: string
          idempotency_key?: string
          is_demo?: boolean
          latest_update?: string | null
          resolution_note?: string | null
          resolved_at?: string | null
          responsible_team?: string
          route_id?: string | null
          status?: string
          ticket_number?: never
          updated_at?: string
          waste_request_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "service_tickets_collection_event_id_fkey"
            columns: ["collection_event_id"]
            isOneToOne: false
            referencedRelation: "collection_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_tickets_dispute_id_fkey"
            columns: ["dispute_id"]
            isOneToOne: true
            referencedRelation: "disputes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_tickets_follow_up_route_id_fkey"
            columns: ["follow_up_route_id"]
            isOneToOne: false
            referencedRelation: "routes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_tickets_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_tickets_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "routes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_tickets_waste_request_id_fkey"
            columns: ["waste_request_id"]
            isOneToOne: false
            referencedRelation: "waste_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      streets: {
        Row: {
          active: boolean
          created_at: string
          demand_threshold_percent: number
          demo_code: string | null
          id: string
          is_demo: boolean
          last_completed_collection_at: string | null
          latitude: number | null
          longitude: number | null
          maximum_wait_days: number
          name: string
          neighborhood: string
          preparation_instruction_confirmed: boolean
          preparation_lead_minutes: number
        }
        Insert: {
          active?: boolean
          created_at?: string
          demand_threshold_percent?: number
          demo_code?: string | null
          id?: string
          is_demo?: boolean
          last_completed_collection_at?: string | null
          latitude?: number | null
          longitude?: number | null
          maximum_wait_days?: number
          name: string
          neighborhood?: string
          preparation_instruction_confirmed?: boolean
          preparation_lead_minutes?: number
        }
        Update: {
          active?: boolean
          created_at?: string
          demand_threshold_percent?: number
          demo_code?: string | null
          id?: string
          is_demo?: boolean
          last_completed_collection_at?: string | null
          latitude?: number | null
          longitude?: number | null
          maximum_wait_days?: number
          name?: string
          neighborhood?: string
          preparation_instruction_confirmed?: boolean
          preparation_lead_minutes?: number
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vehicles: {
        Row: {
          capacity_note: string | null
          display_name: string
          id: string
          operational_status: Database["public"]["Enums"]["vehicle_status"]
          plate_number: string
        }
        Insert: {
          capacity_note?: string | null
          display_name: string
          id?: string
          operational_status?: Database["public"]["Enums"]["vehicle_status"]
          plate_number: string
        }
        Update: {
          capacity_note?: string | null
          display_name?: string
          id?: string
          operational_status?: Database["public"]["Enums"]["vehicle_status"]
          plate_number?: string
        }
        Relationships: []
      }
      waste_requests: {
        Row: {
          assigned_route_id: string | null
          closed_at: string | null
          closure_reason: string | null
          created_at: string
          estimated_amount: Database["public"]["Enums"]["waste_amount"]
          household_id: string
          id: string
          is_demo: boolean
          status: Database["public"]["Enums"]["request_status"]
        }
        Insert: {
          assigned_route_id?: string | null
          closed_at?: string | null
          closure_reason?: string | null
          created_at?: string
          estimated_amount: Database["public"]["Enums"]["waste_amount"]
          household_id: string
          id?: string
          is_demo?: boolean
          status?: Database["public"]["Enums"]["request_status"]
        }
        Update: {
          assigned_route_id?: string | null
          closed_at?: string | null
          closure_reason?: string | null
          created_at?: string
          estimated_amount?: Database["public"]["Enums"]["waste_amount"]
          household_id?: string
          id?: string
          is_demo?: boolean
          status?: Database["public"]["Enums"]["request_status"]
        }
        Relationships: [
          {
            foreignKeyName: "waste_requests_assigned_route_id_fkey"
            columns: ["assigned_route_id"]
            isOneToOne: false
            referencedRelation: "routes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waste_requests_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _apply_correction: {
        Args: {
          _c: Database["public"]["Tables"]["collection_corrections"]["Row"]
        }
        Returns: undefined
      }
      _audit: {
        Args: { _action: string; _eid: string; _etype: string; _meta?: Json }
        Returns: undefined
      }
      _expire_confirmations: { Args: never; Returns: number }
      _fmt: { Args: { _t: string }; Returns: string }
      _notify: {
        Args: {
          _body: string
          _dedupe?: string
          _eid: string
          _etype: string
          _title: string
          _type: string
          _user: string
        }
        Returns: undefined
      }
      _notify_dispatchers: {
        Args: {
          _body: string
          _dedupe?: string
          _eid: string
          _etype: string
          _title: string
          _type: string
        }
        Returns: undefined
      }
      _notify_household: {
        Args: {
          _body: string
          _dedupe?: string
          _eid: string
          _etype: string
          _household: string
          _title: string
          _type: string
        }
        Returns: undefined
      }
      _notify_route_households: {
        Args: {
          _body: string
          _dedupe?: string
          _route: string
          _title: string
          _type: string
        }
        Returns: undefined
      }
      _require: {
        Args: { _role: Database["public"]["Enums"]["app_role"] }
        Returns: undefined
      }
      _seed_demo_commitment: { Args: never; Returns: undefined }
      add_street_to_route: {
        Args: {
          p_key: string
          p_position: number
          p_route: string
          p_street: string
        }
        Returns: Json
      }
      assign_open_requests: { Args: { p_route: string }; Returns: number }
      complete_route: {
        Args: { p_note: string; p_route: string }
        Returns: undefined
      }
      correct_collection: {
        Args: {
          p_event: string
          p_note: string
          p_outcome: Database["public"]["Enums"]["driver_outcome"]
          p_reason: string
        }
        Returns: string
      }
      demo_overdue_case: { Args: never; Returns: undefined }
      demo_pay: {
        Args: {
          p_amount: number
          p_fail: boolean
          p_household: string
          p_key: string
        }
        Returns: string
      }
      demo_reset: { Args: never; Returns: undefined }
      demo_signal_house7: { Args: never; Returns: string }
      demo_simulate_72h: { Args: never; Returns: number }
      dispatcher_summary: { Args: never; Returns: Json }
      driver_sees_household: { Args: { _household: string }; Returns: boolean }
      expire_confirmations: { Args: never; Returns: number }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      household_sees_route: { Args: { _route: string }; Returns: boolean }
      import_households: {
        Args: { p_key: string; p_rows: Json }
        Returns: Json
      }
      is_household_member: { Args: { _household: string }; Returns: boolean }
      manage_operational: {
        Args: { p_data: Json; p_kind: string }
        Returns: string
      }
      mark_notifications_read: { Args: { p_ids: string[] }; Returns: undefined }
      operational_dataset: { Args: never; Returns: Json }
      operational_report: {
        Args: { p_from: string; p_to: string }
        Returns: Json
      }
      reassign_route: {
        Args: {
          p_end: string
          p_route: string
          p_start: string
          p_vehicle: string
        }
        Returns: undefined
      }
      record_collection: {
        Args: {
          p_household: string
          p_note: string
          p_outcome: Database["public"]["Enums"]["driver_outcome"]
          p_route: string
        }
        Returns: string
      }
      report_breakdown: {
        Args: { p_note: string; p_route: string }
        Returns: undefined
      }
      respond_collection: {
        Args: { p_description: string; p_event: string; p_response: string }
        Returns: undefined
      }
      review_correction: {
        Args: { p_approve: boolean; p_correction: string; p_note: string }
        Returns: undefined
      }
      schedule_route: {
        Args: {
          p_driver: string
          p_end: string
          p_key: string
          p_start: string
          p_street_ids: string[]
          p_vehicle: string
        }
        Returns: string
      }
      send_route_update: {
        Args: { p_key: string; p_message: string; p_route: string }
        Returns: undefined
      }
      start_route: { Args: { p_route: string }; Returns: undefined }
      street_demand: {
        Args: never
        Returns: {
          active_households: number
          demand_households: number
          demand_threshold_percent: number
          last_completed_collection_at: string
          latitude: number
          longitude: number
          maximum_wait_days: number
          name: string
          neighborhood: string
          next_route_end: string
          next_route_id: string
          next_route_start: string
          next_route_status: Database["public"]["Enums"]["route_status"]
          oldest_open_at: string
          request_count: number
          street_id: string
          unscheduled_households: number
        }[]
      }
      submit_service_ticket: {
        Args: {
          p_category: string
          p_description: string
          p_event: string
          p_household: string
          p_key: string
          p_request: string
          p_route: string
        }
        Returns: string
      }
      submit_waste_request: {
        Args: {
          p_amount: Database["public"]["Enums"]["waste_amount"]
          p_household: string
        }
        Returns: string
      }
      update_dispute: {
        Args: {
          p_dispute: string
          p_follow_up: string
          p_reopen: boolean
          p_resolution: string
          p_status: Database["public"]["Enums"]["dispute_status"]
        }
        Returns: undefined
      }
      update_service_ticket: {
        Args: {
          p_followup: string
          p_resolution: string
          p_status: string
          p_ticket: string
          p_update: string
        }
        Returns: undefined
      }
      withdraw_waste_request: {
        Args: { p_request: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "household" | "driver" | "dispatcher"
      dispute_status: "open" | "in_review" | "resolved"
      driver_outcome:
        | "collected"
        | "not_presented"
        | "partial"
        | "unable_to_collect"
      household_response:
        | "pending"
        | "confirmed"
        | "disputed"
        | "no_response"
        | "not_applicable"
      request_status:
        | "open"
        | "assigned"
        | "awaiting_confirmation"
        | "disputed"
        | "closed"
      route_status:
        | "scheduled"
        | "in_progress"
        | "delayed"
        | "completed"
        | "cancelled"
      vehicle_status: "available" | "assigned" | "broken"
      waste_amount: "one_bag" | "two_to_three_bags" | "more"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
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
      app_role: ["household", "driver", "dispatcher"],
      dispute_status: ["open", "in_review", "resolved"],
      driver_outcome: [
        "collected",
        "not_presented",
        "partial",
        "unable_to_collect",
      ],
      household_response: [
        "pending",
        "confirmed",
        "disputed",
        "no_response",
        "not_applicable",
      ],
      request_status: [
        "open",
        "assigned",
        "awaiting_confirmation",
        "disputed",
        "closed",
      ],
      route_status: [
        "scheduled",
        "in_progress",
        "delayed",
        "completed",
        "cancelled",
      ],
      vehicle_status: ["available", "assigned", "broken"],
      waste_amount: ["one_bag", "two_to_three_bags", "more"],
    },
  },
} as const
