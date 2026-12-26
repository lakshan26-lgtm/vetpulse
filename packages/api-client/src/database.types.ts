export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      appointment_status_history: {
        Row: {
          appointment_id: string
          cancellation_reason: string | null
          changed_by: string
          clinic_id: string
          created_at: string
          id: string
          previous_status: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          appointment_id: string
          cancellation_reason?: string | null
          changed_by: string
          clinic_id: string
          created_at?: string
          id?: string
          previous_status?: string | null
          status: string
          updated_at?: string
        }
        Update: {
          appointment_id?: string
          cancellation_reason?: string | null
          changed_by?: string
          clinic_id?: string
          created_at?: string
          id?: string
          previous_status?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'appointment_status_history_clinic_id_appointment_id_fkey'
            columns: ['clinic_id', 'appointment_id']
            isOneToOne: false
            referencedRelation: 'appointments'
            referencedColumns: ['clinic_id', 'id']
          },
          {
            foreignKeyName: 'appointment_status_history_clinic_id_changed_by_fkey'
            columns: ['clinic_id', 'changed_by']
            isOneToOne: false
            referencedRelation: 'clinic_members'
            referencedColumns: ['clinic_id', 'user_id']
          },
          {
            foreignKeyName: 'appointment_status_history_clinic_id_fkey'
            columns: ['clinic_id']
            isOneToOne: false
            referencedRelation: 'clinics'
            referencedColumns: ['id']
          },
        ]
      }
      appointment_types: {
        Row: {
          clinic_id: string
          colour: string
          created_at: string
          id: string
          minutes: number
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          clinic_id: string
          colour: string
          created_at?: string
          id?: string
          minutes: number
          name: string
          updated_at?: string
        }
        Update: {
          clinic_id?: string
          colour?: string
          created_at?: string
          id?: string
          minutes?: number
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'appointment_types_clinic_id_fkey'
            columns: ['clinic_id']
            isOneToOne: false
            referencedRelation: 'clinics'
            referencedColumns: ['id']
          },
        ]
      }
      appointments: {
        Row: {
          cancellation_reason: string | null
          clinic_id: string
          created_at: string
          created_by: string
          ends_at: string
          id: string
          notes: string | null
          owner_id: string
          pet_id: string
          priority: string
          reason: string
          starts_at: string
          status: string
          type_id: string
          updated_at: string
          vet_id: string
          walk_in: boolean
        }
        ComputedFields: never
        Insert: {
          cancellation_reason?: string | null
          clinic_id: string
          created_at?: string
          created_by: string
          ends_at: string
          id?: string
          notes?: string | null
          owner_id: string
          pet_id: string
          priority: string
          reason: string
          starts_at: string
          status: string
          type_id: string
          updated_at?: string
          vet_id: string
          walk_in?: boolean
        }
        Update: {
          cancellation_reason?: string | null
          clinic_id?: string
          created_at?: string
          created_by?: string
          ends_at?: string
          id?: string
          notes?: string | null
          owner_id?: string
          pet_id?: string
          priority?: string
          reason?: string
          starts_at?: string
          status?: string
          type_id?: string
          updated_at?: string
          vet_id?: string
          walk_in?: boolean
        }
        Relationships: [
          {
            foreignKeyName: 'appointments_clinic_id_created_by_fkey'
            columns: ['clinic_id', 'created_by']
            isOneToOne: false
            referencedRelation: 'clinic_members'
            referencedColumns: ['clinic_id', 'user_id']
          },
          {
            foreignKeyName: 'appointments_clinic_id_fkey'
            columns: ['clinic_id']
            isOneToOne: false
            referencedRelation: 'clinics'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'appointments_clinic_id_owner_id_fkey'
            columns: ['clinic_id', 'owner_id']
            isOneToOne: false
            referencedRelation: 'pet_owners'
            referencedColumns: ['clinic_id', 'id']
          },
          {
            foreignKeyName: 'appointments_clinic_id_pet_id_fkey'
            columns: ['clinic_id', 'pet_id']
            isOneToOne: false
            referencedRelation: 'pets'
            referencedColumns: ['clinic_id', 'id']
          },
          {
            foreignKeyName: 'appointments_clinic_id_type_id_fkey'
            columns: ['clinic_id', 'type_id']
            isOneToOne: false
            referencedRelation: 'appointment_types'
            referencedColumns: ['clinic_id', 'id']
          },
          {
            foreignKeyName: 'appointments_clinic_id_vet_id_fkey'
            columns: ['clinic_id', 'vet_id']
            isOneToOne: false
            referencedRelation: 'clinic_members'
            referencedColumns: ['clinic_id', 'user_id']
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          clinic_id: string | null
          created_at: string
          id: string
          staff_transition: Json | null
          target_id: string
          target_table: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          clinic_id?: string | null
          created_at?: string
          id?: string
          staff_transition?: Json | null
          target_id: string
          target_table: string
          updated_at?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          clinic_id?: string | null
          created_at?: string
          id?: string
          staff_transition?: Json | null
          target_id?: string
          target_table?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'audit_logs_clinic_id_fkey'
            columns: ['clinic_id']
            isOneToOne: false
            referencedRelation: 'clinics'
            referencedColumns: ['id']
          },
        ]
      }
      clinic_members: {
        Row: {
          active: boolean
          clinic_id: string
          created_at: string
          id: string
          invited: boolean
          role: string
          staff_info: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          clinic_id: string
          created_at?: string
          id?: string
          invited?: boolean
          role: string
          staff_info?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          active?: boolean
          clinic_id?: string
          created_at?: string
          id?: string
          invited?: boolean
          role?: string
          staff_info?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'clinic_members_clinic_id_fkey'
            columns: ['clinic_id']
            isOneToOne: false
            referencedRelation: 'clinics'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'clinic_members_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      clinic_settings: {
        Row: {
          clinic_id: string
          created_at: string
          display_name: string
          id: string
          notification_phone: string | null
          notification_retention_days: number
          time_zone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          clinic_id: string
          created_at?: string
          display_name: string
          id?: string
          notification_phone?: string | null
          notification_retention_days?: number
          time_zone?: string
          updated_at?: string
        }
        Update: {
          clinic_id?: string
          created_at?: string
          display_name?: string
          id?: string
          notification_phone?: string | null
          notification_retention_days?: number
          time_zone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'clinic_settings_clinic_id_fkey'
            columns: ['clinic_id']
            isOneToOne: true
            referencedRelation: 'clinics'
            referencedColumns: ['id']
          },
        ]
      }
      clinics: {
        Row: {
          created_at: string
          id: string
          name: string
          trial_end: string
          trial_start: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          trial_end: string
          trial_start: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          trial_end?: string
          trial_start?: string
          updated_at?: string
        }
        Relationships: []
      }
      conversation_assignments: {
        Row: {
          actor: string
          assigned_to: string | null
          clinic_id: string
          conversation_id: string
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          actor: string
          assigned_to?: string | null
          clinic_id: string
          conversation_id: string
          created_at?: string
          id?: string
        }
        Update: {
          actor?: string
          assigned_to?: string | null
          clinic_id?: string
          conversation_id?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'conversation_assignments_clinic_id_actor_fkey'
            columns: ['clinic_id', 'actor']
            isOneToOne: false
            referencedRelation: 'clinic_members'
            referencedColumns: ['clinic_id', 'user_id']
          },
          {
            foreignKeyName: 'conversation_assignments_clinic_id_assigned_to_fkey'
            columns: ['clinic_id', 'assigned_to']
            isOneToOne: false
            referencedRelation: 'clinic_members'
            referencedColumns: ['clinic_id', 'user_id']
          },
          {
            foreignKeyName: 'conversation_assignments_clinic_id_conversation_id_fkey'
            columns: ['clinic_id', 'conversation_id']
            isOneToOne: false
            referencedRelation: 'conversations'
            referencedColumns: ['clinic_id', 'id']
          },
        ]
      }
      conversation_participants: {
        Row: {
          clinic_id: string
          conversation_id: string
          joined_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          clinic_id: string
          conversation_id: string
          joined_at?: string | null
          user_id: string
        }
        Update: {
          clinic_id?: string
          conversation_id?: string
          joined_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'conversation_participants_clinic_id_conversation_id_fkey'
            columns: ['clinic_id', 'conversation_id']
            isOneToOne: false
            referencedRelation: 'conversations'
            referencedColumns: ['clinic_id', 'id']
          },
          {
            foreignKeyName: 'conversation_participants_clinic_id_user_id_fkey'
            columns: ['clinic_id', 'user_id']
            isOneToOne: false
            referencedRelation: 'clinic_members'
            referencedColumns: ['clinic_id', 'user_id']
          },
        ]
      }
      conversations: {
        Row: {
          assigned_to: string | null
          channel: string
          clinic_id: string
          created_at: string
          id: string
          owner_id: string | null
          pet_id: string | null
          status: string
          unmatched_sender: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          channel: string
          clinic_id: string
          created_at?: string
          id?: string
          owner_id?: string | null
          pet_id?: string | null
          status?: string
          unmatched_sender?: string | null
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          channel?: string
          clinic_id?: string
          created_at?: string
          id?: string
          owner_id?: string | null
          pet_id?: string | null
          status?: string
          unmatched_sender?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'conversations_clinic_id_assigned_to_fkey'
            columns: ['clinic_id', 'assigned_to']
            isOneToOne: false
            referencedRelation: 'clinic_members'
            referencedColumns: ['clinic_id', 'user_id']
          },
          {
            foreignKeyName: 'conversations_clinic_id_fkey'
            columns: ['clinic_id']
            isOneToOne: false
            referencedRelation: 'clinics'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'conversations_clinic_id_owner_id_fkey'
            columns: ['clinic_id', 'owner_id']
            isOneToOne: false
            referencedRelation: 'pet_owners'
            referencedColumns: ['clinic_id', 'id']
          },
          {
            foreignKeyName: 'conversations_clinic_id_pet_id_fkey'
            columns: ['clinic_id', 'pet_id']
            isOneToOne: false
            referencedRelation: 'pets'
            referencedColumns: ['clinic_id', 'id']
          },
        ]
      }
      medical_record_attachments: {
        Row: {
          category: string
          clinic_id: string
          filename: string
          id: string
          path: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          clinic_id: string
          filename: string
          id?: string
          path: string
          version_id: string
        }
        Update: {
          category?: string
          clinic_id?: string
          filename?: string
          id?: string
          path?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'medical_record_attachments_clinic_id_version_id_fkey'
            columns: ['clinic_id', 'version_id']
            isOneToOne: false
            referencedRelation: 'medical_record_versions'
            referencedColumns: ['clinic_id', 'id']
          },
        ]
      }
      medical_record_diagnoses: {
        Row: {
          clinic_id: string
          description: string
          id: string
          kind: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          clinic_id: string
          description: string
          id?: string
          kind: string
          version_id: string
        }
        Update: {
          clinic_id?: string
          description?: string
          id?: string
          kind?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'medical_record_diagnoses_clinic_id_version_id_fkey'
            columns: ['clinic_id', 'version_id']
            isOneToOne: false
            referencedRelation: 'medical_record_versions'
            referencedColumns: ['clinic_id', 'id']
          },
        ]
      }
      medical_record_prescriptions: {
        Row: {
          clinic_id: string
          dosage: string
          duration: string
          frequency: string
          id: string
          instructions: string | null
          medication: string
          prescriber: string
          route: string
          unit: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          clinic_id: string
          dosage: string
          duration: string
          frequency: string
          id?: string
          instructions?: string | null
          medication: string
          prescriber: string
          route: string
          unit: string
          version_id: string
        }
        Update: {
          clinic_id?: string
          dosage?: string
          duration?: string
          frequency?: string
          id?: string
          instructions?: string | null
          medication?: string
          prescriber?: string
          route?: string
          unit?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'medical_record_prescriptions_clinic_id_prescriber_fkey'
            columns: ['clinic_id', 'prescriber']
            isOneToOne: false
            referencedRelation: 'clinic_members'
            referencedColumns: ['clinic_id', 'user_id']
          },
          {
            foreignKeyName: 'medical_record_prescriptions_clinic_id_version_id_fkey'
            columns: ['clinic_id', 'version_id']
            isOneToOne: false
            referencedRelation: 'medical_record_versions'
            referencedColumns: ['clinic_id', 'id']
          },
        ]
      }
      medical_record_versions: {
        Row: {
          amendment_reason: string | null
          author: string
          clinic_id: string
          created_at: string
          follow_up: string | null
          id: string
          record_id: string
          revision: number
          soap: NonNullable<Json>
          status: string
        }
        ComputedFields: never
        Insert: {
          amendment_reason?: string | null
          author: string
          clinic_id: string
          created_at?: string
          follow_up?: string | null
          id?: string
          record_id: string
          revision: number
          soap: NonNullable<Json>
          status: string
        }
        Update: {
          amendment_reason?: string | null
          author?: string
          clinic_id?: string
          created_at?: string
          follow_up?: string | null
          id?: string
          record_id?: string
          revision?: number
          soap?: NonNullable<Json>
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: 'medical_record_versions_clinic_id_author_fkey'
            columns: ['clinic_id', 'author']
            isOneToOne: false
            referencedRelation: 'clinic_members'
            referencedColumns: ['clinic_id', 'user_id']
          },
          {
            foreignKeyName: 'medical_record_versions_clinic_id_record_id_fkey'
            columns: ['clinic_id', 'record_id']
            isOneToOne: false
            referencedRelation: 'medical_records'
            referencedColumns: ['clinic_id', 'id']
          },
        ]
      }
      medical_records: {
        Row: {
          appointment_id: string | null
          author: string
          clinic_id: string
          created_at: string
          finalized_at: string | null
          id: string
          pet_id: string
          revision: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          appointment_id?: string | null
          author: string
          clinic_id: string
          created_at?: string
          finalized_at?: string | null
          id?: string
          pet_id: string
          revision?: number
          status?: string
          updated_at?: string
        }
        Update: {
          appointment_id?: string | null
          author?: string
          clinic_id?: string
          created_at?: string
          finalized_at?: string | null
          id?: string
          pet_id?: string
          revision?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'medical_records_clinic_id_appointment_id_fkey'
            columns: ['clinic_id', 'appointment_id']
            isOneToOne: true
            referencedRelation: 'appointments'
            referencedColumns: ['clinic_id', 'id']
          },
          {
            foreignKeyName: 'medical_records_clinic_id_author_fkey'
            columns: ['clinic_id', 'author']
            isOneToOne: false
            referencedRelation: 'clinic_members'
            referencedColumns: ['clinic_id', 'user_id']
          },
          {
            foreignKeyName: 'medical_records_clinic_id_fkey'
            columns: ['clinic_id']
            isOneToOne: false
            referencedRelation: 'clinics'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'medical_records_clinic_id_pet_id_fkey'
            columns: ['clinic_id', 'pet_id']
            isOneToOne: false
            referencedRelation: 'pets'
            referencedColumns: ['clinic_id', 'id']
          },
        ]
      }
      message_attachments: {
        Row: {
          clinic_id: string
          message_id: string
          path: string
        }
        ComputedFields: never
        Insert: {
          clinic_id: string
          message_id: string
          path: string
        }
        Update: {
          clinic_id?: string
          message_id?: string
          path?: string
        }
        Relationships: [
          {
            foreignKeyName: 'message_attachments_clinic_id_message_id_fkey'
            columns: ['clinic_id', 'message_id']
            isOneToOne: false
            referencedRelation: 'messages'
            referencedColumns: ['clinic_id', 'id']
          },
        ]
      }
      message_delivery_events: {
        Row: {
          clinic_id: string
          created_at: string | null
          id: string
          message_id: string
          outcome: string
        }
        ComputedFields: never
        Insert: {
          clinic_id: string
          created_at?: string | null
          id?: string
          message_id: string
          outcome: string
        }
        Update: {
          clinic_id?: string
          created_at?: string | null
          id?: string
          message_id?: string
          outcome?: string
        }
        Relationships: [
          {
            foreignKeyName: 'message_delivery_events_clinic_id_message_id_fkey'
            columns: ['clinic_id', 'message_id']
            isOneToOne: false
            referencedRelation: 'messages'
            referencedColumns: ['clinic_id', 'id']
          },
        ]
      }
      message_read_receipts: {
        Row: {
          clinic_id: string
          message_id: string
          read_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          clinic_id: string
          message_id: string
          read_at?: string | null
          user_id: string
        }
        Update: {
          clinic_id?: string
          message_id?: string
          read_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'message_read_receipts_clinic_id_message_id_fkey'
            columns: ['clinic_id', 'message_id']
            isOneToOne: false
            referencedRelation: 'messages'
            referencedColumns: ['clinic_id', 'id']
          },
          {
            foreignKeyName: 'message_read_receipts_clinic_id_user_id_fkey'
            columns: ['clinic_id', 'user_id']
            isOneToOne: false
            referencedRelation: 'clinic_members'
            referencedColumns: ['clinic_id', 'user_id']
          },
        ]
      }
      messages: {
        Row: {
          actor: string | null
          attempt: number
          body: string
          clinic_id: string
          conversation_id: string
          created_at: string
          delivery: string | null
          id: string
          kind: string
          lease: string | null
          provider_id: string | null
          request_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          attempt?: number
          body: string
          clinic_id: string
          conversation_id: string
          created_at?: string
          delivery?: string | null
          id?: string
          kind: string
          lease?: string | null
          provider_id?: string | null
          request_id?: string | null
        }
        Update: {
          actor?: string | null
          attempt?: number
          body?: string
          clinic_id?: string
          conversation_id?: string
          created_at?: string
          delivery?: string | null
          id?: string
          kind?: string
          lease?: string | null
          provider_id?: string | null
          request_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'messages_clinic_id_actor_fkey'
            columns: ['clinic_id', 'actor']
            isOneToOne: false
            referencedRelation: 'clinic_members'
            referencedColumns: ['clinic_id', 'user_id']
          },
          {
            foreignKeyName: 'messages_clinic_id_conversation_id_fkey'
            columns: ['clinic_id', 'conversation_id']
            isOneToOne: false
            referencedRelation: 'conversations'
            referencedColumns: ['clinic_id', 'id']
          },
        ]
      }
      notification_delivery_attempts: {
        Row: {
          attempt: number
          clinic_id: string
          created_at: string
          id: string
          outcome: string
          provider: string
          queue_id: string
        }
        ComputedFields: never
        Insert: {
          attempt: number
          clinic_id: string
          created_at?: string
          id?: string
          outcome: string
          provider: string
          queue_id: string
        }
        Update: {
          attempt?: number
          clinic_id?: string
          created_at?: string
          id?: string
          outcome?: string
          provider?: string
          queue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'notification_delivery_attempts_clinic_id_queue_id_fkey'
            columns: ['clinic_id', 'queue_id']
            isOneToOne: false
            referencedRelation: 'notification_queue'
            referencedColumns: ['clinic_id', 'id']
          },
        ]
      }
      notification_logs: {
        Row: {
          actor: string | null
          clinic_id: string
          created_at: string
          details: NonNullable<Json>
          event: string
          id: string
          queue_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          clinic_id: string
          created_at?: string
          details?: NonNullable<Json>
          event: string
          id?: string
          queue_id?: string | null
        }
        Update: {
          actor?: string | null
          clinic_id?: string
          created_at?: string
          details?: NonNullable<Json>
          event?: string
          id?: string
          queue_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'notification_logs_clinic_id_fkey'
            columns: ['clinic_id']
            isOneToOne: false
            referencedRelation: 'clinics'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'notification_logs_clinic_id_queue_id_fkey'
            columns: ['clinic_id', 'queue_id']
            isOneToOne: false
            referencedRelation: 'notification_queue'
            referencedColumns: ['clinic_id', 'id']
          },
        ]
      }
      notification_preferences: {
        Row: {
          changed_at: string
          channel: string
          clinic_id: string
          id: string
          language: string
          opt_in: boolean
          owner_id: string
          preferred: boolean
          quiet_end: string | null
          quiet_start: string | null
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          channel: string
          clinic_id: string
          id?: string
          language: string
          opt_in?: boolean
          owner_id: string
          preferred?: boolean
          quiet_end?: string | null
          quiet_start?: string | null
        }
        Update: {
          changed_at?: string
          channel?: string
          clinic_id?: string
          id?: string
          language?: string
          opt_in?: boolean
          owner_id?: string
          preferred?: boolean
          quiet_end?: string | null
          quiet_start?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'notification_preferences_clinic_id_owner_id_fkey'
            columns: ['clinic_id', 'owner_id']
            isOneToOne: false
            referencedRelation: 'pet_owners'
            referencedColumns: ['clinic_id', 'id']
          },
        ]
      }
      notification_queue: {
        Row: {
          attempts: number
          available_at: string
          channel: string
          claim_token: string | null
          clinic_id: string
          created_at: string
          due_on: string | null
          failure_reason: string | null
          id: string
          lease_until: string | null
          manual_retried: boolean
          max_attempts: number
          mock_test: boolean
          owner_id: string | null
          pet_id: string | null
          provider: string | null
          provider_id: string | null
          rule: string
          schedule_id: string | null
          scheduled_at: string
          status: string
          updated_at: string
          vaccine_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          available_at: string
          channel: string
          claim_token?: string | null
          clinic_id: string
          created_at?: string
          due_on?: string | null
          failure_reason?: string | null
          id?: string
          lease_until?: string | null
          manual_retried?: boolean
          max_attempts?: number
          mock_test?: boolean
          owner_id?: string | null
          pet_id?: string | null
          provider?: string | null
          provider_id?: string | null
          rule: string
          schedule_id?: string | null
          scheduled_at: string
          status?: string
          updated_at?: string
          vaccine_id?: string | null
        }
        Update: {
          attempts?: number
          available_at?: string
          channel?: string
          claim_token?: string | null
          clinic_id?: string
          created_at?: string
          due_on?: string | null
          failure_reason?: string | null
          id?: string
          lease_until?: string | null
          manual_retried?: boolean
          max_attempts?: number
          mock_test?: boolean
          owner_id?: string | null
          pet_id?: string | null
          provider?: string | null
          provider_id?: string | null
          rule?: string
          schedule_id?: string | null
          scheduled_at?: string
          status?: string
          updated_at?: string
          vaccine_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'notification_queue_clinic_id_fkey'
            columns: ['clinic_id']
            isOneToOne: false
            referencedRelation: 'clinics'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'notification_queue_clinic_id_owner_id_fkey'
            columns: ['clinic_id', 'owner_id']
            isOneToOne: false
            referencedRelation: 'pet_owners'
            referencedColumns: ['clinic_id', 'id']
          },
          {
            foreignKeyName: 'notification_queue_clinic_id_pet_id_fkey'
            columns: ['clinic_id', 'pet_id']
            isOneToOne: false
            referencedRelation: 'pets'
            referencedColumns: ['clinic_id', 'id']
          },
          {
            foreignKeyName: 'notification_queue_clinic_id_schedule_id_fkey'
            columns: ['clinic_id', 'schedule_id']
            isOneToOne: false
            referencedRelation: 'vaccination_schedules'
            referencedColumns: ['clinic_id', 'id']
          },
          {
            foreignKeyName: 'notification_queue_clinic_id_vaccine_id_fkey'
            columns: ['clinic_id', 'vaccine_id']
            isOneToOne: false
            referencedRelation: 'vaccine_catalog'
            referencedColumns: ['clinic_id', 'id']
          },
          {
            foreignKeyName: 'notification_queue_schedule_id_fkey'
            columns: ['schedule_id']
            isOneToOne: false
            referencedRelation: 'vaccination_schedules'
            referencedColumns: ['id']
          },
        ]
      }
      notification_rules: {
        Row: {
          clinic_id: string
          code: string
          enabled: boolean
          id: string
          offset_days: number
          send_at: string
        }
        ComputedFields: never
        Insert: {
          clinic_id: string
          code: string
          enabled: boolean
          id?: string
          offset_days: number
          send_at: string
        }
        Update: {
          clinic_id?: string
          code?: string
          enabled?: boolean
          id?: string
          offset_days?: number
          send_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'notification_rules_clinic_id_fkey'
            columns: ['clinic_id']
            isOneToOne: false
            referencedRelation: 'clinics'
            referencedColumns: ['id']
          },
        ]
      }
      notification_templates: {
        Row: {
          body: string
          channel: string
          clinic_id: string
          id: string
          language: string
          subject: string
        }
        ComputedFields: never
        Insert: {
          body: string
          channel: string
          clinic_id: string
          id?: string
          language: string
          subject: string
        }
        Update: {
          body?: string
          channel?: string
          clinic_id?: string
          id?: string
          language?: string
          subject?: string
        }
        Relationships: [
          {
            foreignKeyName: 'notification_templates_clinic_id_fkey'
            columns: ['clinic_id']
            isOneToOne: false
            referencedRelation: 'clinics'
            referencedColumns: ['id']
          },
        ]
      }
      patient_vitals: {
        Row: {
          clinic_id: string
          heart_rate: number | null
          id: string
          respiratory_rate: number | null
          temperature_c: number | null
          version_id: string
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          clinic_id: string
          heart_rate?: number | null
          id?: string
          respiratory_rate?: number | null
          temperature_c?: number | null
          version_id: string
          weight_kg?: number | null
        }
        Update: {
          clinic_id?: string
          heart_rate?: number | null
          id?: string
          respiratory_rate?: number | null
          temperature_c?: number | null
          version_id?: string
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'patient_vitals_clinic_id_version_id_fkey'
            columns: ['clinic_id', 'version_id']
            isOneToOne: true
            referencedRelation: 'medical_record_versions'
            referencedColumns: ['clinic_id', 'id']
          },
        ]
      }
      payments: {
        Row: {
          amount: number | null
          clinic_id: string
          created_at: string
          currency: string | null
          id: string
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          submitted_by: string
          subscription_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          clinic_id: string
          created_at?: string
          currency?: string | null
          id?: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_by?: string
          subscription_id: string
          updated_at?: string
        }
        Update: {
          amount?: number | null
          clinic_id?: string
          created_at?: string
          currency?: string | null
          id?: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_by?: string
          subscription_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'payments_clinic_id_fkey'
            columns: ['clinic_id']
            isOneToOne: false
            referencedRelation: 'clinics'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'payments_clinic_id_submitted_by_fkey'
            columns: ['clinic_id', 'submitted_by']
            isOneToOne: false
            referencedRelation: 'clinic_members'
            referencedColumns: ['clinic_id', 'user_id']
          },
          {
            foreignKeyName: 'payments_clinic_id_subscription_id_fkey'
            columns: ['clinic_id', 'subscription_id']
            isOneToOne: false
            referencedRelation: 'subscriptions'
            referencedColumns: ['clinic_id', 'id']
          },
          {
            foreignKeyName: 'payments_reviewed_by_fkey'
            columns: ['reviewed_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      pet_owner_links: {
        Row: {
          clinic_id: string
          created_at: string
          id: string
          owner_id: string
          pet_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          clinic_id: string
          created_at?: string
          id?: string
          owner_id: string
          pet_id: string
          updated_at?: string
        }
        Update: {
          clinic_id?: string
          created_at?: string
          id?: string
          owner_id?: string
          pet_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'pet_owner_links_clinic_id_fkey'
            columns: ['clinic_id']
            isOneToOne: false
            referencedRelation: 'clinics'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'pet_owner_links_clinic_id_owner_id_fkey'
            columns: ['clinic_id', 'owner_id']
            isOneToOne: false
            referencedRelation: 'pet_owners'
            referencedColumns: ['clinic_id', 'id']
          },
          {
            foreignKeyName: 'pet_owner_links_clinic_id_pet_id_fkey'
            columns: ['clinic_id', 'pet_id']
            isOneToOne: false
            referencedRelation: 'pets'
            referencedColumns: ['clinic_id', 'id']
          },
        ]
      }
      pet_owners: {
        Row: {
          address: string | null
          archived: boolean
          channel: string | null
          clinic_id: string
          consent: boolean
          consent_changed_at: string
          created_at: string
          email: string | null
          emergency_contact: string | null
          first_name: string
          id: string
          last_name: string
          notes: string | null
          photo: string | null
          secondary_phone: string | null
          telephone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          archived?: boolean
          channel?: string | null
          clinic_id: string
          consent?: boolean
          consent_changed_at?: string
          created_at?: string
          email?: string | null
          emergency_contact?: string | null
          first_name: string
          id?: string
          last_name: string
          notes?: string | null
          photo?: string | null
          secondary_phone?: string | null
          telephone?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          archived?: boolean
          channel?: string | null
          clinic_id?: string
          consent?: boolean
          consent_changed_at?: string
          created_at?: string
          email?: string | null
          emergency_contact?: string | null
          first_name?: string
          id?: string
          last_name?: string
          notes?: string | null
          photo?: string | null
          secondary_phone?: string | null
          telephone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'pet_owners_clinic_id_fkey'
            columns: ['clinic_id']
            isOneToOne: false
            referencedRelation: 'clinics'
            referencedColumns: ['id']
          },
        ]
      }
      pet_vaccinations: {
        Row: {
          appointment_id: string | null
          clinic_id: string
          created_at: string
          id: string
          pet_id: string
          revision: number
          vaccine_id: string
          vet_id: string
        }
        ComputedFields: never
        Insert: {
          appointment_id?: string | null
          clinic_id: string
          created_at?: string
          id?: string
          pet_id: string
          revision?: number
          vaccine_id: string
          vet_id: string
        }
        Update: {
          appointment_id?: string | null
          clinic_id?: string
          created_at?: string
          id?: string
          pet_id?: string
          revision?: number
          vaccine_id?: string
          vet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'pet_vaccinations_clinic_id_appointment_id_fkey'
            columns: ['clinic_id', 'appointment_id']
            isOneToOne: false
            referencedRelation: 'appointments'
            referencedColumns: ['clinic_id', 'id']
          },
          {
            foreignKeyName: 'pet_vaccinations_clinic_id_fkey'
            columns: ['clinic_id']
            isOneToOne: false
            referencedRelation: 'clinics'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'pet_vaccinations_clinic_id_pet_id_fkey'
            columns: ['clinic_id', 'pet_id']
            isOneToOne: false
            referencedRelation: 'pets'
            referencedColumns: ['clinic_id', 'id']
          },
          {
            foreignKeyName: 'pet_vaccinations_clinic_id_vaccine_id_fkey'
            columns: ['clinic_id', 'vaccine_id']
            isOneToOne: false
            referencedRelation: 'vaccine_catalog'
            referencedColumns: ['clinic_id', 'id']
          },
          {
            foreignKeyName: 'pet_vaccinations_clinic_id_vet_id_fkey'
            columns: ['clinic_id', 'vet_id']
            isOneToOne: false
            referencedRelation: 'clinic_members'
            referencedColumns: ['clinic_id', 'user_id']
          },
        ]
      }
      pets: {
        Row: {
          allergies: string | null
          archived: boolean
          birth_date: string | null
          breed: string | null
          clinic_id: string
          created_at: string
          estimated_age: string | null
          gender: string | null
          id: string
          markings: string | null
          measured_on: string | null
          microchip: string | null
          name: string
          notes: string | null
          patient_status: string | null
          photo: string | null
          primary_owner_id: string
          species: string
          sterilized: boolean | null
          updated_at: string
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          allergies?: string | null
          archived?: boolean
          birth_date?: string | null
          breed?: string | null
          clinic_id: string
          created_at?: string
          estimated_age?: string | null
          gender?: string | null
          id?: string
          markings?: string | null
          measured_on?: string | null
          microchip?: string | null
          name: string
          notes?: string | null
          patient_status?: string | null
          photo?: string | null
          primary_owner_id: string
          species: string
          sterilized?: boolean | null
          updated_at?: string
          weight_kg?: number | null
        }
        Update: {
          allergies?: string | null
          archived?: boolean
          birth_date?: string | null
          breed?: string | null
          clinic_id?: string
          created_at?: string
          estimated_age?: string | null
          gender?: string | null
          id?: string
          markings?: string | null
          measured_on?: string | null
          microchip?: string | null
          name?: string
          notes?: string | null
          patient_status?: string | null
          photo?: string | null
          primary_owner_id?: string
          species?: string
          sterilized?: boolean | null
          updated_at?: string
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'pets_clinic_id_fkey'
            columns: ['clinic_id']
            isOneToOne: false
            referencedRelation: 'clinics'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'pets_clinic_id_id_primary_owner_id_fkey'
            columns: ['clinic_id', 'id', 'primary_owner_id']
            isOneToOne: false
            referencedRelation: 'pet_owner_links'
            referencedColumns: ['clinic_id', 'pet_id', 'owner_id']
          },
        ]
      }
      platform_admins: {
        Row: {
          active: boolean
          created_at: string
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'platform_admins_user_id_fkey'
            columns: ['user_id']
            isOneToOne: true
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          enabled: boolean
          id: string
          is_owner: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name: string
          enabled?: boolean
          id: string
          is_owner?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string
          enabled?: boolean
          id?: string
          is_owner?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      subscription_plans: {
        Row: {
          available: boolean
          created_at: string
          currency: string | null
          description: string
          features: string
          id: string
          instructions: string
          name: string
          price: number | null
          term: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          available?: boolean
          created_at?: string
          currency?: string | null
          description?: string
          features?: string
          id?: string
          instructions?: string
          name: string
          price?: number | null
          term: string
          updated_at?: string
        }
        Update: {
          available?: boolean
          created_at?: string
          currency?: string | null
          description?: string
          features?: string
          id?: string
          instructions?: string
          name?: string
          price?: number | null
          term?: string
          updated_at?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          billing_term: string | null
          clinic_id: string
          created_at: string
          currency: string | null
          ends_at: string
          id: string
          plan_id: string
          plan_name: string | null
          price: number | null
          starts_at: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billing_term?: string | null
          clinic_id: string
          created_at?: string
          currency?: string | null
          ends_at: string
          id?: string
          plan_id: string
          plan_name?: string | null
          price?: number | null
          starts_at: string
          status?: string
          updated_at?: string
        }
        Update: {
          billing_term?: string | null
          clinic_id?: string
          created_at?: string
          currency?: string | null
          ends_at?: string
          id?: string
          plan_id?: string
          plan_name?: string | null
          price?: number | null
          starts_at?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'subscriptions_clinic_id_fkey'
            columns: ['clinic_id']
            isOneToOne: false
            referencedRelation: 'clinics'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'subscriptions_plan_id_fkey'
            columns: ['plan_id']
            isOneToOne: false
            referencedRelation: 'subscription_plans'
            referencedColumns: ['id']
          },
        ]
      }
      vaccination_certificates: {
        Row: {
          clinic_id: string
          content: NonNullable<Json>
          id: string
          issued_at: string
          issued_by: string
          pet_id: string
        }
        ComputedFields: never
        Insert: {
          clinic_id: string
          content: NonNullable<Json>
          id?: string
          issued_at?: string
          issued_by: string
          pet_id: string
        }
        Update: {
          clinic_id?: string
          content?: NonNullable<Json>
          id?: string
          issued_at?: string
          issued_by?: string
          pet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'vaccination_certificates_clinic_id_issued_by_fkey'
            columns: ['clinic_id', 'issued_by']
            isOneToOne: false
            referencedRelation: 'clinic_members'
            referencedColumns: ['clinic_id', 'user_id']
          },
          {
            foreignKeyName: 'vaccination_certificates_clinic_id_pet_id_fkey'
            columns: ['clinic_id', 'pet_id']
            isOneToOne: false
            referencedRelation: 'pets'
            referencedColumns: ['clinic_id', 'id']
          },
        ]
      }
      vaccination_record_versions: {
        Row: {
          administered: string
          amendment_reason: string | null
          author: string
          batch: string
          calculated_due: string | null
          clinic_id: string
          created_at: string
          document_path: string | null
          dose: string
          expiry: string | null
          external: boolean
          id: string
          next_due: string | null
          notes: string | null
          override_reason: string | null
          reactions: string | null
          record_id: string
          revision: number
          route: string | null
          site: string | null
          vaccine_name: string
        }
        ComputedFields: never
        Insert: {
          administered: string
          amendment_reason?: string | null
          author: string
          batch: string
          calculated_due?: string | null
          clinic_id: string
          created_at?: string
          document_path?: string | null
          dose: string
          expiry?: string | null
          external?: boolean
          id?: string
          next_due?: string | null
          notes?: string | null
          override_reason?: string | null
          reactions?: string | null
          record_id: string
          revision: number
          route?: string | null
          site?: string | null
          vaccine_name: string
        }
        Update: {
          administered?: string
          amendment_reason?: string | null
          author?: string
          batch?: string
          calculated_due?: string | null
          clinic_id?: string
          created_at?: string
          document_path?: string | null
          dose?: string
          expiry?: string | null
          external?: boolean
          id?: string
          next_due?: string | null
          notes?: string | null
          override_reason?: string | null
          reactions?: string | null
          record_id?: string
          revision?: number
          route?: string | null
          site?: string | null
          vaccine_name?: string
        }
        Relationships: [
          {
            foreignKeyName: 'vaccination_record_versions_clinic_id_author_fkey'
            columns: ['clinic_id', 'author']
            isOneToOne: false
            referencedRelation: 'clinic_members'
            referencedColumns: ['clinic_id', 'user_id']
          },
          {
            foreignKeyName: 'vaccination_record_versions_clinic_id_record_id_fkey'
            columns: ['clinic_id', 'record_id']
            isOneToOne: false
            referencedRelation: 'pet_vaccinations'
            referencedColumns: ['clinic_id', 'id']
          },
        ]
      }
      vaccination_schedules: {
        Row: {
          administration: string | null
          clinic_id: string
          due_on: string
          generated: boolean
          id: string
          origin: string | null
          pet_id: string
          state: string
          vaccine_id: string
        }
        ComputedFields: never
        Insert: {
          administration?: string | null
          clinic_id: string
          due_on: string
          generated?: boolean
          id?: string
          origin?: string | null
          pet_id: string
          state?: string
          vaccine_id: string
        }
        Update: {
          administration?: string | null
          clinic_id?: string
          due_on?: string
          generated?: boolean
          id?: string
          origin?: string | null
          pet_id?: string
          state?: string
          vaccine_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'vaccination_schedules_clinic_id_administration_pet_id_vacc_fkey'
            columns: ['clinic_id', 'administration', 'pet_id', 'vaccine_id']
            isOneToOne: false
            referencedRelation: 'pet_vaccinations'
            referencedColumns: ['clinic_id', 'id', 'pet_id', 'vaccine_id']
          },
          {
            foreignKeyName: 'vaccination_schedules_clinic_id_fkey'
            columns: ['clinic_id']
            isOneToOne: false
            referencedRelation: 'clinics'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'vaccination_schedules_clinic_id_origin_pet_id_vaccine_id_fkey'
            columns: ['clinic_id', 'origin', 'pet_id', 'vaccine_id']
            isOneToOne: false
            referencedRelation: 'pet_vaccinations'
            referencedColumns: ['clinic_id', 'id', 'pet_id', 'vaccine_id']
          },
          {
            foreignKeyName: 'vaccination_schedules_clinic_id_pet_id_fkey'
            columns: ['clinic_id', 'pet_id']
            isOneToOne: false
            referencedRelation: 'pets'
            referencedColumns: ['clinic_id', 'id']
          },
          {
            foreignKeyName: 'vaccination_schedules_clinic_id_vaccine_id_fkey'
            columns: ['clinic_id', 'vaccine_id']
            isOneToOne: false
            referencedRelation: 'vaccine_catalog'
            referencedColumns: ['clinic_id', 'id']
          },
        ]
      }
      vaccine_catalog: {
        Row: {
          active: boolean
          approved_by: string | null
          booster: string | null
          clinic_id: string
          code: string
          description: string | null
          id: string
          interval_count: number | null
          interval_unit: string | null
          manufacturer: string | null
          name: string
          species: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          approved_by?: string | null
          booster?: string | null
          clinic_id: string
          code: string
          description?: string | null
          id?: string
          interval_count?: number | null
          interval_unit?: string | null
          manufacturer?: string | null
          name: string
          species: string
        }
        Update: {
          active?: boolean
          approved_by?: string | null
          booster?: string | null
          clinic_id?: string
          code?: string
          description?: string | null
          id?: string
          interval_count?: number | null
          interval_unit?: string | null
          manufacturer?: string | null
          name?: string
          species?: string
        }
        Relationships: [
          {
            foreignKeyName: 'vaccine_catalog_clinic_id_approved_by_fkey'
            columns: ['clinic_id', 'approved_by']
            isOneToOne: false
            referencedRelation: 'clinic_members'
            referencedColumns: ['clinic_id', 'user_id']
          },
          {
            foreignKeyName: 'vaccine_catalog_clinic_id_fkey'
            columns: ['clinic_id']
            isOneToOne: false
            referencedRelation: 'clinics'
            referencedColumns: ['id']
          },
        ]
      }
      veterinarian_schedules: {
        Row: {
          clinic_id: string
          closes: string
          created_at: string
          id: string
          is_break: boolean
          opens: string
          updated_at: string
          vet_id: string | null
          weekday: number
        }
        ComputedFields: never
        Insert: {
          clinic_id: string
          closes: string
          created_at?: string
          id?: string
          is_break?: boolean
          opens: string
          updated_at?: string
          vet_id?: string | null
          weekday: number
        }
        Update: {
          clinic_id?: string
          closes?: string
          created_at?: string
          id?: string
          is_break?: boolean
          opens?: string
          updated_at?: string
          vet_id?: string | null
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: 'veterinarian_schedules_clinic_id_fkey'
            columns: ['clinic_id']
            isOneToOne: false
            referencedRelation: 'clinics'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'veterinarian_schedules_clinic_id_vet_id_fkey'
            columns: ['clinic_id', 'vet_id']
            isOneToOne: false
            referencedRelation: 'clinic_members'
            referencedColumns: ['clinic_id', 'user_id']
          },
        ]
      }
      veterinarian_unavailability: {
        Row: {
          clinic_id: string
          created_at: string
          ends_at: string
          id: string
          starts_at: string
          updated_at: string
          vet_id: string
        }
        ComputedFields: never
        Insert: {
          clinic_id: string
          created_at?: string
          ends_at: string
          id?: string
          starts_at: string
          updated_at?: string
          vet_id: string
        }
        Update: {
          clinic_id?: string
          created_at?: string
          ends_at?: string
          id?: string
          starts_at?: string
          updated_at?: string
          vet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'veterinarian_unavailability_clinic_id_fkey'
            columns: ['clinic_id']
            isOneToOne: false
            referencedRelation: 'clinics'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'veterinarian_unavailability_clinic_id_vet_id_fkey'
            columns: ['clinic_id', 'vet_id']
            isOneToOne: false
            referencedRelation: 'clinic_members'
            referencedColumns: ['clinic_id', 'user_id']
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      activate_owner: { Args: { account: string }; Returns: undefined }
      appointment_slots: {
        Args: {
          day_date: string
          duration: number
          editing?: string
          patient: string
          tenant: string
          veterinarian: string
        }
        Returns: {
          slot: string
        }[]
      }
      archive_directory: {
        Args: {
          archive: boolean
          kind: string
          record_id: string
          tenant: string
        }
        Returns: undefined
      }
      book_appointment: {
        Args: { details: Json; tenant: string }
        Returns: string
      }
      calendar_entries: {
        Args: {
          first_day: string
          last_day: string
          patient?: string
          tenant: string
        }
        Returns: {
          cancellation_reason: string | null
          clinic_id: string
          created_at: string
          created_by: string
          ends_at: string
          id: string
          notes: string | null
          owner_id: string
          pet_id: string
          priority: string
          reason: string
          starts_at: string
          status: string
          type_id: string
          updated_at: string
          vet_id: string
          walk_in: boolean
        }[]
        SetofOptions: {
          from: '*'
          to: 'appointments'
          isOneToOne: false
          isSetofReturn: true
        }
      }
      calendar_vets: {
        Args: { tenant: string }
        Returns: {
          available: boolean
          id: string
          name: string
        }[]
      }
      change_appointment_status: {
        Args: {
          booking: string
          next_status: string
          reason?: string
          tenant: string
          version_at: string
        }
        Returns: undefined
      }
      claim_notifications: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          token: string
        }[]
      }
      clinic_dashboard: { Args: { tenant: string }; Returns: Json }
      configure_calendar: {
        Args: { details: Json; operation: string; tenant: string }
        Returns: undefined
      }
      configure_notifications: {
        Args: { details: Json; operation: string; tenant: string }
        Returns: undefined
      }
      confirm_notification_delivery: {
        Args: { receipt: string }
        Returns: undefined
      }
      extend_trial: {
        Args: { tenant: string; until_time: string }
        Returns: undefined
      }
      finish_notification: {
        Args: { job: string; receipt?: string; result: string; token: string }
        Returns: undefined
      }
      generate_notifications: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      inbox_action: {
        Args: { operation: string; payload: Json; tenant: string }
        Returns: string
      }
      inbox_claim: { Args: Record<PropertyKey, never>; Returns: Json }
      inbox_finish: {
        Args: { job: string; receipt: string; result: string; token: number }
        Returns: undefined
      }
      inbox_receive: { Args: { event: Json }; Returns: string }
      inbox_staff: {
        Args: { tenant: string }
        Returns: {
          label: string
          staff: string
        }[]
      }
      issue_vaccination_certificate: {
        Args: { patient: string; tenant: string }
        Returns: string
      }
      manage_notification: {
        Args: {
          channel?: string
          job?: string
          operation: string
          tenant: string
        }
        Returns: string
      }
      manage_staff: {
        Args: {
          actor: string
          operation: string
          payload: Json
          session_key: string
          tenant: string
        }
        Returns: Json
      }
      my_access: {
        Args: Record<PropertyKey, never>
        Returns: {
          account_state: string
          clinic_id: string
          display_name: string
          entitlement: string
          expires_at: string
          hospital: string
          owner_reserved: boolean
          staff_role: string
          super_admin: boolean
        }[]
      }
      my_staff_invites: { Args: Record<PropertyKey, never>; Returns: Json }
      notification_monitor: { Args: Record<PropertyKey, never>; Returns: Json }
      onboard_clinic: {
        Args: {
          ends_at: string
          first_admin: string
          hospital_name: string
          starts_at: string
        }
        Returns: string
      }
      owner_api_v1: {
        Args: {
          actor: string
          op: string
          q: Json
          request_key: string
          session_ref: string
          target: string
        }
        Returns: Json
      }
      patient_history: {
        Args: { patient: string; tenant: string }
        Returns: {
          event: string
          occurred: string
        }[]
      }
      pending_owner_requests: {
        Args: { tenant: string }
        Returns: {
          id: string
          pet_id: string
          vet_id: string
          type_id: string
          starts_at: string
          reason: string
        }[]
      }
      platform_dashboard: { Args: Record<PropertyKey, never>; Returns: Json }
      platform_hospital: { Args: { hospital_id: string }; Returns: Json }
      platform_hospitals: {
        Args: {
          page_number: number
          search_text: string
          sort_by: string
          state_filter: string
        }
        Returns: Json
      }
      request_administrator_invite: {
        Args: { recipient: string }
        Returns: string
      }
      platform_onboard: {
        Args: {
          admin_email: string
          hospital_name: string
          request_id: string
          trial_days: number
        }
        Returns: string
      }
      prepare_notification: {
        Args: { job: string; token: string }
        Returns: Json
      }
      prune_notification_logs: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      report_metrics: {
        Args: {
          appointment_type?: string
          first_day: string
          last_day: string
          report: string
          species_filter?: string
          status_filter?: string
          tenant: string
          vet?: string
        }
        Returns: {
          label: string
          series: string
          value: number
        }[]
      }
      report_vaccine_schedule: {
        Args: { page_offset: number; page_size: number; tenant: string }
        Returns: {
          doses: number
          due_on: string
          species: string
          vaccine: string
        }[]
      }
      reporting_context: { Args: { tenant: string }; Returns: Json }
      release_owner_summary: {
        Args: {
          category: string
          content: string | null
          source: string
          tenant: string
          version_no: number
        }
        Returns: undefined
      }
      review_owner_request: {
        Args: { approve: boolean; request: string; tenant: string }
        Returns: string | null
      }
      verify_owner_link: {
        Args: {
          account: string
          link: string
          proof: string | null
          tenant: string
        }
        Returns: undefined
      }
      review_payment: {
        Args: {
          approve: boolean
          payment_id: string
          reason: string
          reviewer: string
          session_key: string
        }
        Returns: undefined
      }
      save_directory: {
        Args: {
          allow_match?: boolean
          details: Json
          kind: string
          new_owner?: Json
          owners?: string[]
          tenant: string
        }
        Returns: string
      }
      save_medical_record: {
        Args: {
          appointment: string
          content: Json
          expected_revision: number
          operation: string
          patient: string
          record_key: string
          tenant: string
        }
        Returns: string
      }
      staff_directory: { Args: { tenant: string }; Returns: Json }
      staff_photo: {
        Args: { staff_id: string; tenant: string }
        Returns: string
      }
      start_payment: {
        Args: {
          option_id: string
          quoted_at: string
          request_id?: string
          tenant: string
        }
        Returns: string
      }
      uploaded_payments: { Args: Record<PropertyKey, never>; Returns: string[] }
      vaccine_catalog_save: {
        Args: { approve?: boolean; details: Json; tenant: string }
        Returns: string
      }
      vaccine_compliance: { Args: { tenant: string }; Returns: Json }
      vaccine_due_feed: {
        Args: { tenant: string }
        Returns: {
          days_until: number
          due_on: string
          id: string
          pet_id: string
          status: string
          vaccine_id: string
        }[]
      }
      vaccine_due_preview: {
        Args: { administered: string; tenant: string; vaccine: string }
        Returns: string
      }
      vaccine_record_save: {
        Args: { details: Json; tenant: string }
        Returns: string
      }
      vaccine_schedule_save: {
        Args: {
          due: string
          operation: string
          patient: string
          task?: string
          tenant: string
          vaccine: string
        }
        Returns: string
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] &
        DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] &
        DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
