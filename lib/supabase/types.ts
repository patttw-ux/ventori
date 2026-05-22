/**
 * Hand-maintained Database types for Ventori (mirrors `001_initial_schema.sql` +
 * `002_store_settings.sql` + `003_settings_expansion.sql` +
 * `004_product_classification.sql`).
 * Pass as generic to `createClient<Database>()` from `@supabase/supabase-js`.
 */

import type { ProductCategory } from "@/lib/products/category";

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type PurchaseOrderStatus = "draft" | "approved" | "sent";

export interface Database {
  public: {
    Tables: {
      stores: {
        Row: {
          id: string;
          clerk_user_id: string;
          name: string;
          created_at: string;
          industry: string | null;
          default_lead_time_days: number;
          safety_stock_days: number;
          reorder_frequency: string;
          currency: string;
          timezone: string;
          address: string | null;
          phone: string | null;
          tax_id: string | null;
          low_stock_threshold_days: number;
          preferred_unit: string;
          notification_digest: string;
          notification_low_stock: boolean;
          notification_po_reminders: boolean;
          date_format: string;
        };
        Insert: {
          id?: string;
          clerk_user_id: string;
          name: string;
          created_at?: string;
          industry?: string | null;
          default_lead_time_days?: number;
          safety_stock_days?: number;
          reorder_frequency?: string;
          currency?: string;
          timezone?: string;
          address?: string | null;
          phone?: string | null;
          tax_id?: string | null;
          low_stock_threshold_days?: number;
          preferred_unit?: string;
          notification_digest?: string;
          notification_low_stock?: boolean;
          notification_po_reminders?: boolean;
          date_format?: string;
        };
        Update: {
          id?: string;
          clerk_user_id?: string;
          name?: string;
          created_at?: string;
          industry?: string | null;
          default_lead_time_days?: number;
          safety_stock_days?: number;
          reorder_frequency?: string;
          currency?: string;
          timezone?: string;
          address?: string | null;
          phone?: string | null;
          tax_id?: string | null;
          low_stock_threshold_days?: number;
          preferred_unit?: string;
          notification_digest?: string;
          notification_low_stock?: boolean;
          notification_po_reminders?: boolean;
          date_format?: string;
        };
        Relationships: [];
      };
      vendors: {
        Row: {
          id: string;
          store_id: string;
          name: string;
          contact_name: string | null;
          contact_email: string | null;
          contact_phone: string | null;
          lead_time_days: number;
          minimum_order_value: number | null;
          notes: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          store_id: string;
          name: string;
          contact_name?: string | null;
          contact_email?: string | null;
          contact_phone?: string | null;
          lead_time_days?: number;
          minimum_order_value?: number | null;
          notes?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          store_id?: string;
          name?: string;
          contact_name?: string | null;
          contact_email?: string | null;
          contact_phone?: string | null;
          lead_time_days?: number;
          minimum_order_value?: number | null;
          notes?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "vendors_store_id_fkey";
            columns: ["store_id"];
            isOneToOne: false;
            referencedRelation: "stores";
            referencedColumns: ["id"];
          },
        ];
      };
      products: {
        Row: {
          id: string;
          store_id: string;
          sku: string | null;
          name: string;
          unit: string | null;
          category: ProductCategory;
          created_at: string;
        };
        Insert: {
          id?: string;
          store_id: string;
          sku?: string | null;
          name: string;
          unit?: string | null;
          category?: ProductCategory;
          created_at?: string;
        };
        Update: {
          id?: string;
          store_id?: string;
          sku?: string | null;
          name?: string;
          unit?: string | null;
          category?: ProductCategory;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "products_store_id_fkey";
            columns: ["store_id"];
            isOneToOne: false;
            referencedRelation: "stores";
            referencedColumns: ["id"];
          },
        ];
      };
      inventory_snapshots: {
        Row: {
          id: string;
          store_id: string;
          product_id: string;
          quantity_on_hand: number;
          snapshot_date: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          store_id: string;
          product_id: string;
          quantity_on_hand: number;
          snapshot_date: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          store_id?: string;
          product_id?: string;
          quantity_on_hand?: number;
          snapshot_date?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "inventory_snapshots_store_id_fkey";
            columns: ["store_id"];
            isOneToOne: false;
            referencedRelation: "stores";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_snapshots_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      sales_records: {
        Row: {
          id: string;
          store_id: string;
          product_id: string;
          quantity_sold: number;
          sale_date: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          store_id: string;
          product_id: string;
          quantity_sold: number;
          sale_date: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          store_id?: string;
          product_id?: string;
          quantity_sold?: number;
          sale_date?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sales_records_store_id_fkey";
            columns: ["store_id"];
            isOneToOne: false;
            referencedRelation: "stores";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sales_records_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      purchase_orders: {
        Row: {
          id: string;
          store_id: string;
          status: PurchaseOrderStatus;
          generated_at: string;
          approved_at: string | null;
          notes: string | null;
        };
        Insert: {
          id?: string;
          store_id: string;
          status?: PurchaseOrderStatus;
          generated_at?: string;
          approved_at?: string | null;
          notes?: string | null;
        };
        Update: {
          id?: string;
          store_id?: string;
          status?: PurchaseOrderStatus;
          generated_at?: string;
          approved_at?: string | null;
          notes?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "purchase_orders_store_id_fkey";
            columns: ["store_id"];
            isOneToOne: false;
            referencedRelation: "stores";
            referencedColumns: ["id"];
          },
        ];
      };
      purchase_order_items: {
        Row: {
          id: string;
          purchase_order_id: string;
          product_id: string;
          recommended_quantity: number | null;
          approved_quantity: number | null;
          reasoning: string | null;
          unit_price: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          purchase_order_id: string;
          product_id: string;
          recommended_quantity?: number | null;
          approved_quantity?: number | null;
          reasoning?: string | null;
          unit_price?: number | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          purchase_order_id?: string;
          product_id?: string;
          recommended_quantity?: number | null;
          approved_quantity?: number | null;
          reasoning?: string | null;
          unit_price?: number | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "purchase_order_items_purchase_order_id_fkey";
            columns: ["purchase_order_id"];
            isOneToOne: false;
            referencedRelation: "purchase_orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_order_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      current_clerk_user_id: {
        Args: Record<string, never>;
        Returns: string | null;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

export type Store = Database["public"]["Tables"]["stores"]["Row"];
export type StoreInsert = Database["public"]["Tables"]["stores"]["Insert"];
export type StoreUpdate = Database["public"]["Tables"]["stores"]["Update"];

export type Product = Database["public"]["Tables"]["products"]["Row"];
export type ProductInsert = Database["public"]["Tables"]["products"]["Insert"];
export type ProductUpdate = Database["public"]["Tables"]["products"]["Update"];

export type InventorySnapshot =
  Database["public"]["Tables"]["inventory_snapshots"]["Row"];
export type InventorySnapshotInsert =
  Database["public"]["Tables"]["inventory_snapshots"]["Insert"];
export type InventorySnapshotUpdate =
  Database["public"]["Tables"]["inventory_snapshots"]["Update"];

export type SalesRecord = Database["public"]["Tables"]["sales_records"]["Row"];
export type SalesRecordInsert =
  Database["public"]["Tables"]["sales_records"]["Insert"];
export type SalesRecordUpdate =
  Database["public"]["Tables"]["sales_records"]["Update"];

export type PurchaseOrder =
  Database["public"]["Tables"]["purchase_orders"]["Row"];
export type PurchaseOrderInsert =
  Database["public"]["Tables"]["purchase_orders"]["Insert"];
export type PurchaseOrderUpdate =
  Database["public"]["Tables"]["purchase_orders"]["Update"];

export type PurchaseOrderItem =
  Database["public"]["Tables"]["purchase_order_items"]["Row"];
export type PurchaseOrderItemInsert =
  Database["public"]["Tables"]["purchase_order_items"]["Insert"];
export type PurchaseOrderItemUpdate =
  Database["public"]["Tables"]["purchase_order_items"]["Update"];

export type Vendor = Database["public"]["Tables"]["vendors"]["Row"];
export type VendorInsert = Database["public"]["Tables"]["vendors"]["Insert"];
export type VendorUpdate = Database["public"]["Tables"]["vendors"]["Update"];
