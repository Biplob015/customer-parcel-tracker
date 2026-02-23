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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      activity_log: {
        Row: {
          action_type: string
          created_at: string
          details: string | null
          id: string
          note_id: string | null
          user_id: string | null
        }
        Insert: {
          action_type: string
          created_at?: string
          details?: string | null
          id?: string
          note_id?: string | null
          user_id?: string | null
        }
        Update: {
          action_type?: string
          created_at?: string
          details?: string | null
          id?: string
          note_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "activity_log_note_id_fkey"
            columns: ["note_id"]
            isOneToOne: false
            referencedRelation: "courier_notes"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_chat_conversations: {
        Row: {
          created_at: string
          id: string
          title: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          title?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_chat_messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          role: string
        }
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          role: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_chat_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "ai_chat_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          content: string
          created_at: string
          file_name: string | null
          file_type: string | null
          file_url: string | null
          id: string
          is_read: boolean
          receiver_id: string
          sender_id: string
        }
        Insert: {
          content: string
          created_at?: string
          file_name?: string | null
          file_type?: string | null
          file_url?: string | null
          id?: string
          is_read?: boolean
          receiver_id: string
          sender_id: string
        }
        Update: {
          content?: string
          created_at?: string
          file_name?: string | null
          file_type?: string | null
          file_url?: string | null
          id?: string
          is_read?: boolean
          receiver_id?: string
          sender_id?: string
        }
        Relationships: []
      }
      courier_note_edits: {
        Row: {
          edited_at: string
          edited_by: string | null
          id: string
          new_customer_phone: string
          new_issue: string
          note_id: string
          old_customer_phone: string
          old_issue: string
        }
        Insert: {
          edited_at?: string
          edited_by?: string | null
          id?: string
          new_customer_phone: string
          new_issue: string
          note_id: string
          old_customer_phone: string
          old_issue: string
        }
        Update: {
          edited_at?: string
          edited_by?: string | null
          id?: string
          new_customer_phone?: string
          new_issue?: string
          note_id?: string
          old_customer_phone?: string
          old_issue?: string
        }
        Relationships: [
          {
            foreignKeyName: "courier_note_edits_note_id_fkey"
            columns: ["note_id"]
            isOneToOne: false
            referencedRelation: "courier_notes"
            referencedColumns: ["id"]
          },
        ]
      }
      courier_notes: {
        Row: {
          attempt_count: number
          courier_provider: string
          created_at: string
          created_by: string | null
          customer_phone: string
          edit_count: number
          id: string
          issue: string
          resolved_at: string | null
          return_note: string | null
          return_reason: string | null
          status: string
          updated_at: string | null
        }
        Insert: {
          attempt_count?: number
          courier_provider?: string
          created_at?: string
          created_by?: string | null
          customer_phone: string
          edit_count?: number
          id?: string
          issue: string
          resolved_at?: string | null
          return_note?: string | null
          return_reason?: string | null
          status?: string
          updated_at?: string | null
        }
        Update: {
          attempt_count?: number
          courier_provider?: string
          created_at?: string
          created_by?: string | null
          customer_phone?: string
          edit_count?: number
          id?: string
          issue?: string
          resolved_at?: string | null
          return_note?: string | null
          return_reason?: string | null
          status?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      employee_attendance: {
        Row: {
          attendance_date: string
          created_at: string
          created_by: string | null
          employee_id: string
          id: string
          status: string
        }
        Insert: {
          attendance_date: string
          created_at?: string
          created_by?: string | null
          employee_id: string
          id?: string
          status?: string
        }
        Update: {
          attendance_date?: string
          created_at?: string
          created_by?: string | null
          employee_id?: string
          id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_attendance_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          basic_salary: number
          created_at: string
          created_by: string | null
          designation: string | null
          id: string
          is_active: boolean
          name: string
          updated_at: string | null
        }
        Insert: {
          basic_salary?: number
          created_at?: string
          created_by?: string | null
          designation?: string | null
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string | null
        }
        Update: {
          basic_salary?: number
          created_at?: string
          created_by?: string | null
          designation?: string | null
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      fund_flow_entries: {
        Row: {
          closing_balance: number
          closing_cash_in_hand: number
          created_at: string
          created_by: string | null
          entry_date: string
          id: string
          opening_balance: number
          total_advance: number
          total_payment: number
          total_received: number
          updated_at: string | null
          updated_by: string | null
        }
        Insert: {
          closing_balance?: number
          closing_cash_in_hand?: number
          created_at?: string
          created_by?: string | null
          entry_date: string
          id?: string
          opening_balance?: number
          total_advance?: number
          total_payment?: number
          total_received?: number
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          closing_balance?: number
          closing_cash_in_hand?: number
          created_at?: string
          created_by?: string | null
          entry_date?: string
          id?: string
          opening_balance?: number
          total_advance?: number
          total_payment?: number
          total_received?: number
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: []
      }
      fund_flow_items: {
        Row: {
          amount: number
          created_at: string
          entry_id: string
          id: string
          item_type: string
          particulars: string
          sort_order: number
        }
        Insert: {
          amount?: number
          created_at?: string
          entry_id: string
          id?: string
          item_type: string
          particulars: string
          sort_order?: number
        }
        Update: {
          amount?: number
          created_at?: string
          entry_id?: string
          id?: string
          item_type?: string
          particulars?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "fund_flow_items_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "fund_flow_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          id: string
          name?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      salary_sheet_items: {
        Row: {
          advance: number
          basic_salary: number
          bonus: number
          commission: number
          created_at: string
          deduction: number
          duty_days: number
          employee_id: string
          id: string
          is_paid: boolean
          net_payable: number
          other_allowance: number
          other_allowance_note: string | null
          overtime: number
          paid_amount: number
          paid_at: string | null
          sheet_id: string
        }
        Insert: {
          advance?: number
          basic_salary?: number
          bonus?: number
          commission?: number
          created_at?: string
          deduction?: number
          duty_days?: number
          employee_id: string
          id?: string
          is_paid?: boolean
          net_payable?: number
          other_allowance?: number
          other_allowance_note?: string | null
          overtime?: number
          paid_amount?: number
          paid_at?: string | null
          sheet_id: string
        }
        Update: {
          advance?: number
          basic_salary?: number
          bonus?: number
          commission?: number
          created_at?: string
          deduction?: number
          duty_days?: number
          employee_id?: string
          id?: string
          is_paid?: boolean
          net_payable?: number
          other_allowance?: number
          other_allowance_note?: string | null
          overtime?: number
          paid_amount?: number
          paid_at?: string | null
          sheet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "salary_sheet_items_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "salary_sheet_items_sheet_id_fkey"
            columns: ["sheet_id"]
            isOneToOne: false
            referencedRelation: "salary_sheets"
            referencedColumns: ["id"]
          },
        ]
      }
      salary_sheets: {
        Row: {
          created_at: string
          created_by: string | null
          finalized_at: string | null
          id: string
          sheet_month: string
          status: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          finalized_at?: string | null
          id?: string
          sheet_month: string
          status?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          finalized_at?: string | null
          id?: string
          sheet_month?: string
          status?: string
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
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "employee" | "rider_incharge"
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
      app_role: ["admin", "employee", "rider_incharge"],
    },
  },
} as const
