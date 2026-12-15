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
      ai_recommendations: {
        Row: {
          created_at: string
          created_by: string
          distance_km: number | null
          distance_source: string | null
          driver_id: string
          estimated_kg: number
          explanation: string
          household_ids: string[] | null
          id: string
          is_demo: boolean
          organization_id: string
          plan_id: string | null
          planned_end_at: string
          planned_start_at: string
          priority: string
          review_note: string | null
          reviewed_at: string | null
          route_id: string | null
          status: string
          street_ids: string[]
          trip_no: number | null
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          distance_km?: number | null
          distance_source?: string | null
          driver_id: string
          estimated_kg: number
          explanation: string
          household_ids?: string[] | null
          id?: string
          is_demo?: boolean
          organization_id?: string
          plan_id?: string | null
          planned_end_at: string
          planned_start_at: string
          priority: string
          review_note?: string | null
          reviewed_at?: string | null
          route_id?: string | null
          status?: string
          street_ids: string[]
          trip_no?: number | null
          vehicle_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          distance_km?: number | null
          distance_source?: string | null
          driver_id?: string
          estimated_kg?: number
          explanation?: string
          household_ids?: string[] | null
          id?: string
          is_demo?: boolean
          organization_id?: string
          plan_id?: string | null
          planned_end_at?: string
          planned_start_at?: string
          priority?: string
          review_note?: string | null
          reviewed_at?: string | null
          route_id?: string | null
          status?: string
          street_ids?: string[]
          trip_no?: number | null
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_recommendations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_recommendations_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "routes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_recommendations_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_events: {
        Row: {
          action: string
          actor_user_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string
          id: string
          metadata: NonNullable<Json>
          organization_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_user_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: string
          metadata?: NonNullable<Json>
          organization_id?: string
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
          metadata?: NonNullable<Json>
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      breakdown_incidents: {
        Row: {
          id: string
          latitude: number | null
          longitude: number | null
          occurred_at: string
          organization_id: string
          reason: string
          repair_note: string | null
          replacement_vehicle_id: string | null
          reported_by: string
          resolved_at: string | null
          route_id: string
          status: string
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          latitude?: number | null
          longitude?: number | null
          occurred_at?: string
          organization_id?: string
          reason: string
          repair_note?: string | null
          replacement_vehicle_id?: string | null
          reported_by: string
          resolved_at?: string | null
          route_id: string
          status?: string
          vehicle_id: string
        }
        Update: {
          id?: string
          latitude?: number | null
          longitude?: number | null
          occurred_at?: string
          organization_id?: string
          reason?: string
          repair_note?: string | null
          replacement_vehicle_id?: string | null
          reported_by?: string
          resolved_at?: string | null
          route_id?: string
          status?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "breakdown_incidents_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "breakdown_incidents_replacement_vehicle_id_fkey"
            columns: ["replacement_vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "breakdown_incidents_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "routes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "breakdown_incidents_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      business_accounts: {
        Row: {
          activity: string
          created_at: string
          email: string | null
          est_volume_m3: number | null
          est_weight_kg: number | null
          frequency: string
          id: string
          is_demo: boolean
          legal_address: string
          name: string
          org_type: string
          organization_id: string
          owner_user_id: string | null
          phone: string
          representative: string
          service_address: string
          stir: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activity: string
          created_at?: string
          email?: string | null
          est_volume_m3?: number | null
          est_weight_kg?: number | null
          frequency: string
          id?: string
          is_demo?: boolean
          legal_address: string
          name: string
          org_type: string
          organization_id?: string
          owner_user_id?: string | null
          phone: string
          representative: string
          service_address: string
          stir: string
          updated_at?: string
        }
        Update: {
          activity?: string
          created_at?: string
          email?: string | null
          est_volume_m3?: number | null
          est_weight_kg?: number | null
          frequency?: string
          id?: string
          is_demo?: boolean
          legal_address?: string
          name?: string
          org_type?: string
          organization_id?: string
          owner_user_id?: string | null
          phone?: string
          representative?: string
          service_address?: string
          stir?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_accounts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      collection_corrections: {
        Row: {
          collection_event_id: string
          created_at: string
          id: string
          new_note: string | null
          new_outcome: Database["public"]["Enums"]["driver_outcome"]
          organization_id: string
          original_note: string | null
          original_outcome: Database["public"]["Enums"]["driver_outcome"]
          original_response: Database["public"]["Enums"]["household_response"]
          reason: string
          requested_by: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          _apply_correction: undefined | null
        }
        ComputedFields: "_apply_correction"
        Insert: {
          collection_event_id: string
          created_at?: string
          id?: string
          new_note?: string | null
          new_outcome: Database["public"]["Enums"]["driver_outcome"]
          organization_id?: string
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
          organization_id?: string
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
          {
            foreignKeyName: "collection_corrections_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      collection_events: {
        Row: {
          collected_weight_kg: number | null
          collection_vehicle_id: string | null
          driver_note: string | null
          driver_outcome: Database["public"]["Enums"]["driver_outcome"]
          driver_recorded_at: string
          household_id: string
          household_responded_at: string | null
          household_response: Database["public"]["Enums"]["household_response"]
          id: string
          is_demo: boolean
          organization_id: string
          route_id: string
          waste_request_id: string | null
        }
        ComputedFields: never
        Insert: {
          collected_weight_kg?: number | null
          collection_vehicle_id?: string | null
          driver_note?: string | null
          driver_outcome: Database["public"]["Enums"]["driver_outcome"]
          driver_recorded_at?: string
          household_id: string
          household_responded_at?: string | null
          household_response?: Database["public"]["Enums"]["household_response"]
          id?: string
          is_demo?: boolean
          organization_id?: string
          route_id: string
          waste_request_id?: string | null
        }
        Update: {
          collected_weight_kg?: number | null
          collection_vehicle_id?: string | null
          driver_note?: string | null
          driver_outcome?: Database["public"]["Enums"]["driver_outcome"]
          driver_recorded_at?: string
          household_id?: string
          household_responded_at?: string | null
          household_response?: Database["public"]["Enums"]["household_response"]
          id?: string
          is_demo?: boolean
          organization_id?: string
          route_id?: string
          waste_request_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "collection_events_collection_vehicle_id_fkey"
            columns: ["collection_vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_events_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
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
      contract_applications: {
        Row: {
          application_number: number
          business_id: string
          created_at: string
          duration_months: number | null
          est_weight_kg: number
          frequency: string
          id: string
          is_demo: boolean
          note: string | null
          organization_id: string
          reviewed_by: string | null
          service_address: string
          signing_record: string | null
          staff_note: string | null
          start_date: string | null
          status: string
          tariff_uzs_per_tonne: number | null
          updated_at: string
          waste_category: string
        }
        ComputedFields: never
        Insert: {
          application_number?: never
          business_id: string
          created_at?: string
          duration_months?: number | null
          est_weight_kg: number
          frequency: string
          id?: string
          is_demo?: boolean
          note?: string | null
          organization_id?: string
          reviewed_by?: string | null
          service_address: string
          signing_record?: string | null
          staff_note?: string | null
          start_date?: string | null
          status?: string
          tariff_uzs_per_tonne?: number | null
          updated_at?: string
          waste_category: string
        }
        Update: {
          application_number?: never
          business_id?: string
          created_at?: string
          duration_months?: number | null
          est_weight_kg?: number
          frequency?: string
          id?: string
          is_demo?: boolean
          note?: string | null
          organization_id?: string
          reviewed_by?: string | null
          service_address?: string
          signing_record?: string | null
          staff_note?: string | null
          start_date?: string | null
          status?: string
          tariff_uzs_per_tonne?: number | null
          updated_at?: string
          waste_category?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_applications_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "business_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_applications_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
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
          organization_id: string
        }
        ComputedFields: never
        Insert: {
          account_number: string
          balance_uzs?: number
          household_id: string
          id?: string
          organization_id?: string
        }
        Update: {
          account_number?: string
          balance_uzs?: number
          household_id?: string
          id?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "demo_billing_accounts_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: true
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "demo_billing_accounts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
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
          organization_id: string
          receipt_number: string
          status: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          amount_uzs: number
          created_at?: string
          failure_reason?: string | null
          id?: string
          idempotency_key: string
          organization_id?: string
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
          organization_id?: string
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
          {
            foreignKeyName: "demo_payment_transactions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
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
          organization_id: string
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: Database["public"]["Enums"]["dispute_status"]
        }
        ComputedFields: never
        Insert: {
          collection_event_id: string
          created_at?: string
          description: string
          follow_up_note?: string | null
          household_id: string
          id?: string
          is_demo?: boolean
          organization_id?: string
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
          organization_id?: string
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
          {
            foreignKeyName: "disputes_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      efficiency_reports: {
        Row: {
          basis: string
          created_at: string
          created_by: string
          id: string
          inputs: NonNullable<Json>
          organization_id: string
          period_date: string
          title: string
        }
        ComputedFields: never
        Insert: {
          basis: string
          created_at?: string
          created_by: string
          id?: string
          inputs: NonNullable<Json>
          organization_id?: string
          period_date: string
          title: string
        }
        Update: {
          basis?: string
          created_at?: string
          created_by?: string
          id?: string
          inputs?: NonNullable<Json>
          organization_id?: string
          period_date?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "efficiency_reports_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      estimation_settings: {
        Row: {
          id: boolean
          more_max: number
          more_min: number
          one_bag_max: number
          one_bag_min: number
          organization_id: string
          two_three_max: number
          two_three_min: number
          unrequested_household_kg: number
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          more_max?: number
          more_min?: number
          one_bag_max?: number
          one_bag_min?: number
          organization_id?: string
          two_three_max?: number
          two_three_min?: number
          unrequested_household_kg?: number
        }
        Update: {
          id?: boolean
          more_max?: number
          more_min?: number
          one_bag_max?: number
          one_bag_min?: number
          organization_id?: string
          two_three_max?: number
          two_three_min?: number
          unrequested_household_kg?: number
        }
        Relationships: [
          {
            foreignKeyName: "estimation_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      household_members: {
        Row: {
          household_id: string
          organization_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          household_id: string
          organization_id?: string
          user_id: string
        }
        Update: {
          household_id?: string
          organization_id?: string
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
          {
            foreignKeyName: "household_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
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
          organization_id: string
          resident_count: number
          street_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          house_number: string
          id?: string
          is_demo?: boolean
          last_household_confirmed_collection_at?: string | null
          latitude?: number | null
          longitude?: number | null
          organization_id?: string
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
          organization_id?: string
          resident_count?: number
          street_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "households_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "households_street_id_fkey"
            columns: ["street_id"]
            isOneToOne: false
            referencedRelation: "streets"
            referencedColumns: ["id"]
          },
        ]
      }
      hypothesis_validation: {
        Row: {
          evidence_notes: string | null
          id: boolean
          organization_id: string
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          evidence_notes?: string | null
          id?: boolean
          organization_id?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          evidence_notes?: string | null
          id?: boolean
          organization_id?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hypothesis_validation_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      interview_evidence: {
        Row: {
          company_name: string
          created_at: string
          created_by: string
          evidence_notes: string
          id: string
          interview_date: string
          organization_id: string
          pilot_conditions: string | null
          pilot_willing: boolean
          problems: string
          respondent_role: string
        }
        ComputedFields: never
        Insert: {
          company_name: string
          created_at?: string
          created_by: string
          evidence_notes: string
          id?: string
          interview_date: string
          organization_id?: string
          pilot_conditions?: string | null
          pilot_willing?: boolean
          problems: string
          respondent_role: string
        }
        Update: {
          company_name?: string
          created_at?: string
          created_by?: string
          evidence_notes?: string
          id?: string
          interview_date?: string
          organization_id?: string
          pilot_conditions?: string | null
          pilot_willing?: boolean
          problems?: string
          respondent_role?: string
        }
        Relationships: [
          {
            foreignKeyName: "interview_evidence_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      mahallas: {
        Row: {
          active: boolean
          created_at: string
          district: string | null
          id: string
          is_demo: boolean
          name: string
          organization_id: string
          region: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          district?: string | null
          id?: string
          is_demo?: boolean
          name: string
          organization_id?: string
          region?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          district?: string | null
          id?: string
          is_demo?: boolean
          name?: string
          organization_id?: string
          region?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mahallas_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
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
          organization_id: string
          provider_reference: string | null
        }
        ComputedFields: never
        Insert: {
          channel: string
          created_at?: string
          delivery_status: string
          error_message?: string | null
          id?: string
          notification_id: string
          organization_id?: string
          provider_reference?: string | null
        }
        Update: {
          channel?: string
          created_at?: string
          delivery_status?: string
          error_message?: string | null
          id?: string
          notification_id?: string
          organization_id?: string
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
          {
            foreignKeyName: "notification_deliveries_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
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
          organization_id: string
          read_at: string | null
          recipient_user_id: string
          related_entity_id: string | null
          related_entity_type: string | null
          title: string
          type: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          dedupe_key?: string | null
          id?: string
          organization_id?: string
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
          organization_id?: string
          read_at?: string | null
          recipient_user_id?: string
          related_entity_id?: string | null
          related_entity_type?: string | null
          title?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      operational_imports: {
        Row: {
          actor_user_id: string
          created_at: string
          id: string
          organization_id: string
          result: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          actor_user_id: string
          created_at?: string
          id: string
          organization_id?: string
          result: NonNullable<Json>
        }
        Update: {
          actor_user_id?: string
          created_at?: string
          id?: string
          organization_id?: string
          result?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "operational_imports_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_members: {
        Row: {
          created_at: string
          organization_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          organization_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          organization_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          ai_calls: number
          created_at: string
          depot_latitude: number | null
          depot_longitude: number | null
          disposal_latitude: number | null
          disposal_longitude: number | null
          disposal_name: string | null
          expires_at: string | null
          id: string
          is_demo: boolean
          name: string
        }
        ComputedFields: never
        Insert: {
          ai_calls?: number
          created_at?: string
          depot_latitude?: number | null
          depot_longitude?: number | null
          disposal_latitude?: number | null
          disposal_longitude?: number | null
          disposal_name?: string | null
          expires_at?: string | null
          id?: string
          is_demo?: boolean
          name: string
        }
        Update: {
          ai_calls?: number
          created_at?: string
          depot_latitude?: number | null
          depot_longitude?: number | null
          disposal_latitude?: number | null
          disposal_longitude?: number | null
          disposal_name?: string | null
          expires_at?: string | null
          id?: string
          is_demo?: boolean
          name?: string
        }
        Relationships: []
      }
      pilot_projects: {
        Row: {
          actual_metrics: NonNullable<Json>
          approval_status: string
          baseline_metrics: NonNullable<Json>
          company_name: string
          created_at: string
          created_by: string
          district: string
          driver_id: string | null
          duration_days: number
          evidence_notes: string
          household_count: number
          id: string
          mahallas: string
          organization_id: string
          representative: string
          start_date: string
          target_metrics: NonNullable<Json>
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          actual_metrics?: NonNullable<Json>
          approval_status?: string
          baseline_metrics?: NonNullable<Json>
          company_name: string
          created_at?: string
          created_by: string
          district: string
          driver_id?: string | null
          duration_days: number
          evidence_notes: string
          household_count: number
          id?: string
          mahallas: string
          organization_id?: string
          representative: string
          start_date: string
          target_metrics?: NonNullable<Json>
          vehicle_id?: string | null
        }
        Update: {
          actual_metrics?: NonNullable<Json>
          approval_status?: string
          baseline_metrics?: NonNullable<Json>
          company_name?: string
          created_at?: string
          created_by?: string
          district?: string
          driver_id?: string | null
          duration_days?: number
          evidence_notes?: string
          household_count?: number
          id?: string
          mahallas?: string
          organization_id?: string
          representative?: string
          start_date?: string
          target_metrics?: NonNullable<Json>
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pilot_projects_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pilot_projects_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string
          id: string
          phone: string | null
        }
        ComputedFields: never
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
      repeat_visits: {
        Row: {
          classification: string
          created_at: string
          created_by: string
          extra_km: number | null
          extra_minutes: number | null
          id: string
          is_demo: boolean
          note: string | null
          organization_id: string
          reason: string
          route_id: string | null
          street_id: string | null
          visit_date: string
        }
        ComputedFields: never
        Insert: {
          classification: string
          created_at?: string
          created_by: string
          extra_km?: number | null
          extra_minutes?: number | null
          id: string
          is_demo?: boolean
          note?: string | null
          organization_id?: string
          reason: string
          route_id?: string | null
          street_id?: string | null
          visit_date: string
        }
        Update: {
          classification?: string
          created_at?: string
          created_by?: string
          extra_km?: number | null
          extra_minutes?: number | null
          id?: string
          is_demo?: boolean
          note?: string | null
          organization_id?: string
          reason?: string
          route_id?: string | null
          street_id?: string | null
          visit_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "repeat_visits_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repeat_visits_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "routes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repeat_visits_street_id_fkey"
            columns: ["street_id"]
            isOneToOne: false
            referencedRelation: "streets"
            referencedColumns: ["id"]
          },
        ]
      }
      retired_demo_accounts: {
        Row: {
          retired_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          retired_at?: string
          user_id: string
        }
        Update: {
          retired_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "retired_demo_accounts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      route_households: {
        Row: {
          household_id: string
          organization_id: string
          route_id: string
          street_id: string
        }
        ComputedFields: never
        Insert: {
          household_id: string
          organization_id?: string
          route_id: string
          street_id: string
        }
        Update: {
          household_id?: string
          organization_id?: string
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
            foreignKeyName: "route_households_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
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
          organization_id: string
          route_id: string
          stop_order: number
          street_id: string
        }
        ComputedFields: never
        Insert: {
          organization_id?: string
          route_id: string
          stop_order: number
          street_id: string
        }
        Update: {
          organization_id?: string
          route_id?: string
          stop_order?: number
          street_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "route_streets_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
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
          organization_id: string
          planned_end_at: string
          planned_start_at: string
          route_number: number | null
          status: Database["public"]["Enums"]["route_status"]
          vehicle_id: string
        }
        ComputedFields: never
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
          organization_id?: string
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
          organization_id?: string
          planned_end_at?: string
          planned_start_at?: string
          route_number?: number | null
          status?: Database["public"]["Enums"]["route_status"]
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "routes_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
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
          organization_id: string
          resolution_note: string | null
          resolved_at: string | null
          responsible_team: string
          route_id: string | null
          status: string
          ticket_number: number
          updated_at: string
          waste_request_id: string | null
        }
        ComputedFields: never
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
          organization_id?: string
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
          organization_id?: string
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
            foreignKeyName: "service_tickets_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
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
      special_waste_order_events: {
        Row: {
          actor_user_id: string | null
          created_at: string
          id: string
          note: string | null
          order_id: string
          organization_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          order_id: string
          organization_id?: string
          status: string
        }
        Update: {
          actor_user_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          order_id?: string
          organization_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "special_waste_order_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "special_waste_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "special_waste_order_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      special_waste_orders: {
        Row: {
          actual_weight_kg: number | null
          address: string
          business_id: string | null
          closing_note: string | null
          completed_at: string | null
          contact_phone: string
          created_at: string
          customer_kind: string
          description: string
          driver_id: string | null
          est_volume_m3: number | null
          est_weight_kg: number
          household_id: string | null
          id: string
          is_demo: boolean
          order_number: number
          organization_id: string
          photo_paths: string[]
          preferred_date: string | null
          quote_note: string | null
          quote_uzs: number | null
          quoted_at: string | null
          quoted_by: string | null
          requester_user_id: string
          responded_at: string | null
          scheduled_at: string | null
          started_at: string | null
          status: string
          updated_at: string
          vehicle_id: string | null
          waste_type: string
        }
        ComputedFields: never
        Insert: {
          actual_weight_kg?: number | null
          address: string
          business_id?: string | null
          closing_note?: string | null
          completed_at?: string | null
          contact_phone: string
          created_at?: string
          customer_kind: string
          description: string
          driver_id?: string | null
          est_volume_m3?: number | null
          est_weight_kg: number
          household_id?: string | null
          id: string
          is_demo?: boolean
          order_number?: never
          organization_id?: string
          photo_paths?: string[]
          preferred_date?: string | null
          quote_note?: string | null
          quote_uzs?: number | null
          quoted_at?: string | null
          quoted_by?: string | null
          requester_user_id: string
          responded_at?: string | null
          scheduled_at?: string | null
          started_at?: string | null
          status?: string
          updated_at?: string
          vehicle_id?: string | null
          waste_type: string
        }
        Update: {
          actual_weight_kg?: number | null
          address?: string
          business_id?: string | null
          closing_note?: string | null
          completed_at?: string | null
          contact_phone?: string
          created_at?: string
          customer_kind?: string
          description?: string
          driver_id?: string | null
          est_volume_m3?: number | null
          est_weight_kg?: number
          household_id?: string | null
          id?: string
          is_demo?: boolean
          order_number?: never
          organization_id?: string
          photo_paths?: string[]
          preferred_date?: string | null
          quote_note?: string | null
          quote_uzs?: number | null
          quoted_at?: string | null
          quoted_by?: string | null
          requester_user_id?: string
          responded_at?: string | null
          scheduled_at?: string | null
          started_at?: string | null
          status?: string
          updated_at?: string
          vehicle_id?: string | null
          waste_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "special_waste_orders_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "business_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "special_waste_orders_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "special_waste_orders_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "special_waste_orders_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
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
          estimated_demo_weight_kg: number | null
          id: string
          is_demo: boolean
          last_completed_collection_at: string | null
          latitude: number | null
          longitude: number | null
          mahalla_id: string | null
          maximum_wait_days: number
          name: string
          neighborhood: string
          organization_id: string
          preparation_instruction_confirmed: boolean
          preparation_lead_minutes: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          demand_threshold_percent?: number
          demo_code?: string | null
          estimated_demo_weight_kg?: number | null
          id?: string
          is_demo?: boolean
          last_completed_collection_at?: string | null
          latitude?: number | null
          longitude?: number | null
          mahalla_id?: string | null
          maximum_wait_days?: number
          name: string
          neighborhood?: string
          organization_id?: string
          preparation_instruction_confirmed?: boolean
          preparation_lead_minutes?: number
        }
        Update: {
          active?: boolean
          created_at?: string
          demand_threshold_percent?: number
          demo_code?: string | null
          estimated_demo_weight_kg?: number | null
          id?: string
          is_demo?: boolean
          last_completed_collection_at?: string | null
          latitude?: number | null
          longitude?: number | null
          mahalla_id?: string | null
          maximum_wait_days?: number
          name?: string
          neighborhood?: string
          organization_id?: string
          preparation_instruction_confirmed?: boolean
          preparation_lead_minutes?: number
        }
        Relationships: [
          {
            foreignKeyName: "streets_mahalla_id_fkey"
            columns: ["mahalla_id"]
            isOneToOne: false
            referencedRelation: "mahallas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "streets_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      tariffs: {
        Row: {
          amount_uzs: number
          category: string
          created_at: string
          decision_date: string
          decision_number: string
          effective_from: string
          effective_to: string | null
          id: string
          is_demo: boolean
          organization_id: string
          region: string
          source_document_name: string
          source_document_path: string | null
          source_note: string | null
          unit: string
          updated_at: string
          updated_by: string | null
          vat_included: boolean
        }
        ComputedFields: never
        Insert: {
          amount_uzs: number
          category: string
          created_at?: string
          decision_date: string
          decision_number: string
          effective_from: string
          effective_to?: string | null
          id?: string
          is_demo?: boolean
          organization_id?: string
          region: string
          source_document_name: string
          source_document_path?: string | null
          source_note?: string | null
          unit: string
          updated_at?: string
          updated_by?: string | null
          vat_included?: boolean
        }
        Update: {
          amount_uzs?: number
          category?: string
          created_at?: string
          decision_date?: string
          decision_number?: string
          effective_from?: string
          effective_to?: string | null
          id?: string
          is_demo?: boolean
          organization_id?: string
          region?: string
          source_document_name?: string
          source_document_path?: string | null
          source_note?: string | null
          unit?: string
          updated_at?: string
          updated_by?: string | null
          vat_included?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "tariffs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          organization_id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          organization_id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          organization_id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_capacity_records: {
        Row: {
          action: string
          created_at: string
          event_id: string | null
          id: string
          organization_id: string
          route_id: string
          source: string
          vehicle_id: string
          weight_kg: number
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          event_id?: string | null
          id?: string
          organization_id?: string
          route_id: string
          source: string
          vehicle_id: string
          weight_kg: number
        }
        Update: {
          action?: string
          created_at?: string
          event_id?: string | null
          id?: string
          organization_id?: string
          route_id?: string
          source?: string
          vehicle_id?: string
          weight_kg?: number
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_capacity_records_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "collection_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_capacity_records_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_capacity_records_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "routes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_capacity_records_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_mahallas: {
        Row: {
          mahalla_id: string
          organization_id: string
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          mahalla_id: string
          organization_id?: string
          vehicle_id: string
        }
        Update: {
          mahalla_id?: string
          organization_id?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_mahallas_mahalla_id_fkey"
            columns: ["mahalla_id"]
            isOneToOne: false
            referencedRelation: "mahallas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_mahallas_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_mahallas_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicles: {
        Row: {
          assigned_mahallas: string[]
          capacity_note: string | null
          current_load_kg: number
          display_name: string
          fuel_l_per_100km: number | null
          id: string
          is_demo: boolean
          last_inspection_date: string | null
          operational_status: Database["public"]["Enums"]["vehicle_status"]
          organization_id: string
          payload_capacity_kg: number | null
          plate_number: string
          safety_margin_percent: number
          supported_waste: string[]
          vehicle_type: string
        }
        ComputedFields: never
        Insert: {
          assigned_mahallas?: string[]
          capacity_note?: string | null
          current_load_kg?: number
          display_name: string
          fuel_l_per_100km?: number | null
          id?: string
          is_demo?: boolean
          last_inspection_date?: string | null
          operational_status?: Database["public"]["Enums"]["vehicle_status"]
          organization_id?: string
          payload_capacity_kg?: number | null
          plate_number: string
          safety_margin_percent?: number
          supported_waste?: string[]
          vehicle_type?: string
        }
        Update: {
          assigned_mahallas?: string[]
          capacity_note?: string | null
          current_load_kg?: number
          display_name?: string
          fuel_l_per_100km?: number | null
          id?: string
          is_demo?: boolean
          last_inspection_date?: string | null
          operational_status?: Database["public"]["Enums"]["vehicle_status"]
          organization_id?: string
          payload_capacity_kg?: number | null
          plate_number?: string
          safety_margin_percent?: number
          supported_waste?: string[]
          vehicle_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      waste_requests: {
        Row: {
          assigned_route_id: string | null
          closed_at: string | null
          closure_reason: string | null
          created_at: string
          estimated_amount: Database["public"]["Enums"]["waste_amount"]
          estimated_weight_kg: number | null
          household_id: string
          id: string
          is_demo: boolean
          organization_id: string
          status: Database["public"]["Enums"]["request_status"]
          weight_source: string
        }
        ComputedFields: never
        Insert: {
          assigned_route_id?: string | null
          closed_at?: string | null
          closure_reason?: string | null
          created_at?: string
          estimated_amount: Database["public"]["Enums"]["waste_amount"]
          estimated_weight_kg?: number | null
          household_id: string
          id?: string
          is_demo?: boolean
          organization_id?: string
          status?: Database["public"]["Enums"]["request_status"]
          weight_source?: string
        }
        Update: {
          assigned_route_id?: string | null
          closed_at?: string | null
          closure_reason?: string | null
          created_at?: string
          estimated_amount?: Database["public"]["Enums"]["waste_amount"]
          estimated_weight_kg?: number | null
          household_id?: string
          id?: string
          is_demo?: boolean
          organization_id?: string
          status?: Database["public"]["Enums"]["request_status"]
          weight_source?: string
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
          {
            foreignKeyName: "waste_requests_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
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
          _c: Omit<
            Database["public"]["Tables"]["collection_corrections"]["Row"],
            Database["public"]["Tables"]["collection_corrections"]["ComputedFields"]
          >
        }
        Returns: undefined
      }
      _audit: {
        Args: { _action: string; _eid: string; _etype: string; _meta?: Json }
        Returns: undefined
      }
      _expire_confirmations: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      _fmt: { Args: { _t: string }; Returns: string }
      _household_weight: { Args: { p_household: string }; Returns: number }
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
      _reown_definers: { Args: Record<PropertyKey, never>; Returns: undefined }
      _require: {
        Args: { _role: Database["public"]["Enums"]["app_role"] }
        Returns: undefined
      }
      _route_remaining_kg: { Args: { p_route: string }; Returns: number }
      _schedule_trip: {
        Args: {
          p_driver: string
          p_end: string
          p_households: string[]
          p_key: string
          p_start: string
          p_vehicle: string
        }
        Returns: string
      }
      _seed_demo_commitment: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      _trip_check: {
        Args: {
          p_driver: string
          p_end: string
          p_households: string[]
          p_start: string
          p_vehicle: string
        }
        Returns: number
      }
      active_demo_org_count: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      add_street_to_route: {
        Args: {
          p_key: string
          p_position: number
          p_route: string
          p_street: string
        }
        Returns: Json
      }
      ai_dispatch_dataset: { Args: Record<PropertyKey, never>; Returns: Json }
      assign_open_requests: { Args: { p_route: string }; Returns: number }
      complete_route: {
        Args: { p_note: string; p_route: string }
        Returns: undefined
      }
      configure_ai_vehicle: {
        Args: {
          p_capacity: number
          p_categories: string[]
          p_fuel: number
          p_id: string
          p_inspection: string
          p_margin: number
        }
        Returns: undefined
      }
      configure_ai_vehicle_data: { Args: { p_data: Json }; Returns: undefined }
      consume_ai_call: { Args: Record<PropertyKey, never>; Returns: boolean }
      correct_collection: {
        Args: {
          p_event: string
          p_note: string
          p_outcome: Database["public"]["Enums"]["driver_outcome"]
          p_reason: string
        }
        Returns: string
      }
      current_org: { Args: Record<PropertyKey, never>; Returns: string }
      demo_account_access_allowed: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      demo_overdue_case: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      demo_pay: {
        Args: {
          p_amount: number
          p_fail: boolean
          p_household: string
          p_key: string
        }
        Returns: string
      }
      demo_reset: { Args: Record<PropertyKey, never>; Returns: undefined }
      demo_signal_house7: { Args: Record<PropertyKey, never>; Returns: string }
      demo_simulate_72h: { Args: Record<PropertyKey, never>; Returns: number }
      dispatcher_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      driver_sees_household: { Args: { _household: string }; Returns: boolean }
      driver_unload: { Args: { p_route: string }; Returns: undefined }
      expire_confirmations: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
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
      operational_dataset: { Args: Record<PropertyKey, never>; Returns: Json }
      operational_report: {
        Args: { p_from: string; p_to: string }
        Returns: Json
      }
      provision_demo_extras: { Args: { p_user: string }; Returns: undefined }
      provision_demo_org: { Args: { p_user: string }; Returns: string }
      purge_expired_demo_orgs: {
        Args: Record<PropertyKey, never>
        Returns: string[]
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
      record_collection_weight: {
        Args: {
          p_household: string
          p_note: string
          p_outcome: Database["public"]["Enums"]["driver_outcome"]
          p_route: string
          p_weight: number
        }
        Returns: string
      }
      record_repeat_visit: {
        Args: { p_data: Json; p_id: string }
        Returns: string
      }
      release_breakdown_households: {
        Args: { p_incident: string; p_note: string }
        Returns: number
      }
      report_breakdown: {
        Args: { p_note: string; p_route: string }
        Returns: undefined
      }
      resolve_breakdown: {
        Args: {
          p_end: string
          p_incident: string
          p_start: string
          p_vehicle: string
        }
        Returns: undefined
      }
      respond_collection: {
        Args: { p_description: string; p_event: string; p_response: string }
        Returns: undefined
      }
      review_ai_recommendation: {
        Args: { p_approve: boolean; p_id: string; p_note: string }
        Returns: string
      }
      review_contract_application: {
        Args: {
          p_id: string
          p_months: number
          p_note: string
          p_start: string
          p_status: string
          p_tariff: number
        }
        Returns: undefined
      }
      review_correction: {
        Args: { p_approve: boolean; p_correction: string; p_note: string }
        Returns: undefined
      }
      review_daily_plan: {
        Args: { p_approve: boolean; p_note: string; p_plan: string }
        Returns: number
      }
      same_org_user: { Args: { _user: string }; Returns: boolean }
      save_ai_recommendation: {
        Args: {
          p_driver: string
          p_end: string
          p_id: string
          p_start: string
          p_streets: string[]
          p_vehicle: string
        }
        Returns: string
      }
      save_business_account: { Args: { p_data: Json }; Returns: string }
      save_daily_plan: {
        Args: { p_plan: string; p_trips: Json }
        Returns: number
      }
      save_efficiency_report: {
        Args: {
          p_basis: string
          p_date: string
          p_inputs: Json
          p_title: string
        }
        Returns: string
      }
      save_estimation_settings: {
        Args: {
          p_more_max: number
          p_more_min: number
          p_one_max: number
          p_one_min: number
          p_other: number
          p_two_max: number
          p_two_min: number
        }
        Returns: undefined
      }
      save_interview: {
        Args: {
          p_company: string
          p_conditions: string
          p_date: string
          p_evidence: string
          p_problems: string
          p_role: string
          p_willing: boolean
        }
        Returns: string
      }
      save_mahalla: {
        Args: {
          p_active: boolean
          p_district: string
          p_id: string
          p_name: string
          p_region: string
        }
        Returns: string
      }
      save_pilot: {
        Args: {
          p_actual: Json
          p_baseline: Json
          p_company: string
          p_days: number
          p_district: string
          p_driver: string
          p_evidence: string
          p_households: number
          p_mahallas: string
          p_representative: string
          p_start: string
          p_status: string
          p_target: Json
          p_vehicle: string
        }
        Returns: string
      }
      save_tariff: { Args: { p_data: Json; p_id: string }; Returns: string }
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
      set_hypothesis_status: {
        Args: { p_evidence: string; p_status: string }
        Returns: undefined
      }
      set_vehicle_mahallas: {
        Args: { p_mahallas: string[]; p_vehicle: string }
        Returns: number
      }
      special_order_action: {
        Args: { p_action: string; p_data: Json; p_id: string }
        Returns: string
      }
      start_route: { Args: { p_route: string }; Returns: undefined }
      street_demand: {
        Args: Record<PropertyKey, never>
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
      submit_contract_application: {
        Args: { p_data: Json; p_id: string }
        Returns: string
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
      submit_special_order: {
        Args: { p_data: Json; p_id: string }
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
      app_role: "household" | "driver" | "dispatcher" | "business" | "admin"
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
      app_role: ["household", "driver", "dispatcher", "business", "admin"],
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
