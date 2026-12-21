-- MasterHRMS Retail & POS v2 Enterprise Upgrade Migration
-- Strictly additive & idempotent PostgreSQL DDL (zero mutations to existing production columns or SaaS Coupon tables).

CREATE TABLE IF NOT EXISTS "stores" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "code" VARCHAR(50) NOT NULL,
  "warehouse_id" VARCHAR(36),
  "branch_id" VARCHAR(36),
  "email" VARCHAR(150),
  "phone" VARCHAR(50),
  "address" TEXT,
  "city" VARCHAR(100),
  "is_default" BOOLEAN NOT NULL DEFAULT false,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "stores_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "stores_tenant_id_code_key" ON "stores"("tenant_id", "code");
CREATE INDEX IF NOT EXISTS "stores_tenant_id_is_active_idx" ON "stores"("tenant_id", "is_active");

CREATE TABLE IF NOT EXISTS "user_store_access" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "user_id" VARCHAR(36) NOT NULL,
  "store_id" VARCHAR(36) NOT NULL,
  "is_default" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_store_access_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "user_store_access_tenant_id_user_id_store_id_key" ON "user_store_access"("tenant_id", "user_id", "store_id");
CREATE INDEX IF NOT EXISTS "user_store_access_tenant_id_user_id_idx" ON "user_store_access"("tenant_id", "user_id");

CREATE TABLE IF NOT EXISTS "store_register_links" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "register_id" VARCHAR(36) NOT NULL,
  "store_id" VARCHAR(36),
  "code" VARCHAR(50) NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "last_shift_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "store_register_links_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "store_register_links_register_id_key" ON "store_register_links"("register_id");
CREATE UNIQUE INDEX IF NOT EXISTS "store_register_links_tenant_id_code_key" ON "store_register_links"("tenant_id", "code");
CREATE INDEX IF NOT EXISTS "store_register_links_tenant_id_store_id_idx" ON "store_register_links"("tenant_id", "store_id");

CREATE TABLE IF NOT EXISTS "shift_retail_meta" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "shift_id" VARCHAR(36) NOT NULL,
  "store_id" VARCHAR(36),
  "closed_by_id" VARCHAR(36),
  "variance_approved_by_id" VARCHAR(36),
  "cash_drops_json" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "shift_retail_meta_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "shift_retail_meta_shift_id_key" ON "shift_retail_meta"("shift_id");
CREATE INDEX IF NOT EXISTS "shift_retail_meta_tenant_id_store_id_idx" ON "shift_retail_meta"("tenant_id", "store_id");

CREATE TABLE IF NOT EXISTS "sale_retail_meta" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "sale_id" VARCHAR(36) NOT NULL,
  "store_id" VARCHAR(36),
  "register_id" VARCHAR(36),
  "shift_id" VARCHAR(36),
  "channel" VARCHAR(30) NOT NULL DEFAULT 'pos',
  "delivery_address" TEXT,
  "shipping_amt" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  "round_off" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  "coupon_code" VARCHAR(60),
  "gift_card_amt" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  "promotion_json" JSONB,
  "lifecycle_status" VARCHAR(30) NOT NULL DEFAULT 'completed',
  "cancelled_at" TIMESTAMP(3),
  "cancelled_by_id" VARCHAR(36),
  "cancel_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "sale_retail_meta_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "sale_retail_meta_sale_id_key" ON "sale_retail_meta"("sale_id");
CREATE INDEX IF NOT EXISTS "sale_retail_meta_tenant_id_store_id_channel_idx" ON "sale_retail_meta"("tenant_id", "store_id", "channel");
CREATE INDEX IF NOT EXISTS "sale_retail_meta_tenant_id_shift_id_idx" ON "sale_retail_meta"("tenant_id", "shift_id");

CREATE TABLE IF NOT EXISTS "product_warranties" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "duration_value" INTEGER NOT NULL DEFAULT 12,
  "duration_unit" VARCHAR(20) NOT NULL DEFAULT 'months',
  "description" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "product_warranties_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "product_warranties_tenant_id_is_active_idx" ON "product_warranties"("tenant_id", "is_active");

CREATE TABLE IF NOT EXISTS "product_retail_meta" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "product_id" VARCHAR(36) NOT NULL,
  "mrp" DECIMAL(15,2),
  "tracking_mode" VARCHAR(20) NOT NULL DEFAULT 'none',
  "warranty_id" VARCHAR(36),
  "shipping_charge" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  "is_featured" BOOLEAN NOT NULL DEFAULT false,
  "manufactured_at" TIMESTAMP(3),
  "expires_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "product_retail_meta_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "product_retail_meta_product_id_key" ON "product_retail_meta"("product_id");
CREATE INDEX IF NOT EXISTS "product_retail_meta_tenant_id_expires_at_idx" ON "product_retail_meta"("tenant_id", "expires_at");

CREATE TABLE IF NOT EXISTS "product_category_meta" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "category_id" VARCHAR(36) NOT NULL,
  "parent_id" VARCHAR(36),
  "slug" VARCHAR(160),
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "product_category_meta_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "product_category_meta_category_id_key" ON "product_category_meta"("category_id");
CREATE INDEX IF NOT EXISTS "product_category_meta_tenant_id_parent_id_idx" ON "product_category_meta"("tenant_id", "parent_id");

CREATE TABLE IF NOT EXISTS "stock_transfer_line_progress" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "transfer_id" VARCHAR(36) NOT NULL,
  "transfer_detail_id" VARCHAR(36) NOT NULL,
  "dispatched_qty" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
  "received_qty" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
  "dispatched_at" TIMESTAMP(3),
  "received_at" TIMESTAMP(3),
  "approved_by_id" VARCHAR(36),
  "dispatched_by_id" VARCHAR(36),
  "received_by_id" VARCHAR(36),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "stock_transfer_line_progress_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "stock_transfer_line_progress_transfer_detail_id_key" ON "stock_transfer_line_progress"("transfer_detail_id");
CREATE INDEX IF NOT EXISTS "stock_transfer_line_progress_tenant_id_transfer_id_idx" ON "stock_transfer_line_progress"("tenant_id", "transfer_id");

CREATE TABLE IF NOT EXISTS "product_batches" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "product_id" VARCHAR(36) NOT NULL,
  "warehouse_id" VARCHAR(36) NOT NULL,
  "store_id" VARCHAR(36),
  "batch_number" VARCHAR(100) NOT NULL,
  "manufactured_at" TIMESTAMP(3),
  "expires_at" TIMESTAMP(3),
  "quantity" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
  "purchase_cost" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  "selling_price" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  "mrp" DECIMAL(15,2),
  "status" VARCHAR(30) NOT NULL DEFAULT 'live',
  "purchase_detail_id" VARCHAR(36),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "product_batches_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "product_batches_tenant_id_product_id_warehouse_id_batch_num_key" ON "product_batches"("tenant_id", "product_id", "warehouse_id", "batch_number");
CREATE INDEX IF NOT EXISTS "product_batches_tenant_id_expires_at_status_idx" ON "product_batches"("tenant_id", "expires_at", "status");
CREATE INDEX IF NOT EXISTS "product_batches_tenant_id_warehouse_id_idx" ON "product_batches"("tenant_id", "warehouse_id");

CREATE TABLE IF NOT EXISTS "stock_takes" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "reference_no" VARCHAR(100) NOT NULL,
  "warehouse_id" VARCHAR(36) NOT NULL,
  "store_id" VARCHAR(36),
  "status" VARCHAR(30) NOT NULL DEFAULT 'counting',
  "notes" TEXT,
  "created_by_id" VARCHAR(36),
  "posted_by_id" VARCHAR(36),
  "posted_at" TIMESTAMP(3),
  "adjustment_id" VARCHAR(36),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "stock_takes_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "stock_takes_tenant_id_reference_no_key" ON "stock_takes"("tenant_id", "reference_no");
CREATE INDEX IF NOT EXISTS "stock_takes_tenant_id_status_idx" ON "stock_takes"("tenant_id", "status");

CREATE TABLE IF NOT EXISTS "stock_take_lines" (
  "id" VARCHAR(36) NOT NULL,
  "stock_take_id" VARCHAR(36) NOT NULL,
  "product_id" VARCHAR(36) NOT NULL,
  "batch_id" VARCHAR(36),
  "system_qty" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
  "counted_qty" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
  "variance_qty" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
  "notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "stock_take_lines_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "stock_take_lines_stock_take_id_idx" ON "stock_take_lines"("stock_take_id");

CREATE TABLE IF NOT EXISTS "variant_attributes" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "variant_attributes_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "variant_attributes_tenant_id_name_key" ON "variant_attributes"("tenant_id", "name");

CREATE TABLE IF NOT EXISTS "variant_options" (
  "id" VARCHAR(36) NOT NULL,
  "attribute_id" VARCHAR(36) NOT NULL,
  "value" VARCHAR(120) NOT NULL,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "variant_options_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "variant_options_attribute_id_value_key" ON "variant_options"("attribute_id", "value");

CREATE TABLE IF NOT EXISTS "product_variants" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "product_id" VARCHAR(36) NOT NULL,
  "name" VARCHAR(200) NOT NULL,
  "sku" VARCHAR(120) NOT NULL,
  "barcode" VARCHAR(120),
  "option_values" JSONB NOT NULL,
  "sale_price" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  "purchase_price" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "product_variants_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "product_variants_tenant_id_sku_key" ON "product_variants"("tenant_id", "sku");
CREATE INDEX IF NOT EXISTS "product_variants_tenant_id_product_id_idx" ON "product_variants"("tenant_id", "product_id");

CREATE TABLE IF NOT EXISTS "product_variant_stocks" (
  "id" VARCHAR(36) NOT NULL,
  "variant_id" VARCHAR(36) NOT NULL,
  "warehouse_id" VARCHAR(36) NOT NULL,
  "quantity" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "product_variant_stocks_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "product_variant_stocks_variant_id_warehouse_id_key" ON "product_variant_stocks"("variant_id", "warehouse_id");

CREATE TABLE IF NOT EXISTS "discount_plans" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "description" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "discount_plans_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "discount_plans_tenant_id_name_key" ON "discount_plans"("tenant_id", "name");

CREATE TABLE IF NOT EXISTS "customer_discount_plans" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "discount_plan_id" VARCHAR(36) NOT NULL,
  "customer_id" VARCHAR(36) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "customer_discount_plans_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "customer_discount_plans_discount_plan_id_customer_id_key" ON "customer_discount_plans"("discount_plan_id", "customer_id");
CREATE INDEX IF NOT EXISTS "customer_discount_plans_tenant_id_customer_id_idx" ON "customer_discount_plans"("tenant_id", "customer_id");

CREATE TABLE IF NOT EXISTS "retail_promotions" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "name" VARCHAR(180) NOT NULL,
  "mode" VARCHAR(30) NOT NULL DEFAULT 'automatic',
  "discount_plan_id" VARCHAR(36),
  "discount_type" VARCHAR(20) NOT NULL DEFAULT 'percentage',
  "discount_value" DECIMAL(12,2) NOT NULL,
  "applies_to" VARCHAR(30) NOT NULL DEFAULT 'all',
  "target_ids" JSONB,
  "days_of_week" JSONB,
  "min_quantity" INTEGER NOT NULL DEFAULT 1,
  "starts_at" TIMESTAMP(3),
  "ends_at" TIMESTAMP(3),
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "retail_promotions_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "retail_promotions_tenant_id_is_active_mode_idx" ON "retail_promotions"("tenant_id", "is_active", "mode");

CREATE TABLE IF NOT EXISTS "retail_coupons" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "code" VARCHAR(60) NOT NULL,
  "discount_type" VARCHAR(20) NOT NULL DEFAULT 'percentage',
  "discount_value" DECIMAL(12,2) NOT NULL,
  "min_order_amount" DECIMAL(15,2),
  "max_discount" DECIMAL(15,2),
  "usage_limit" INTEGER,
  "used_count" INTEGER NOT NULL DEFAULT 0,
  "valid_from" TIMESTAMP(3),
  "valid_until" TIMESTAMP(3),
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "retail_coupons_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "retail_coupons_tenant_id_code_key" ON "retail_coupons"("tenant_id", "code");
CREATE INDEX IF NOT EXISTS "retail_coupons_tenant_id_is_active_idx" ON "retail_coupons"("tenant_id", "is_active");

CREATE TABLE IF NOT EXISTS "retail_coupon_redemptions" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "coupon_id" VARCHAR(36) NOT NULL,
  "sale_id" VARCHAR(36),
  "customer_id" VARCHAR(36),
  "discount_applied" DECIMAL(15,2) NOT NULL,
  "redeemed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "retail_coupon_redemptions_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "retail_coupon_redemptions_tenant_id_coupon_id_idx" ON "retail_coupon_redemptions"("tenant_id", "coupon_id");

CREATE TABLE IF NOT EXISTS "gift_cards" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "code" VARCHAR(60) NOT NULL,
  "customer_id" VARCHAR(36),
  "initial_balance" DECIMAL(15,2) NOT NULL,
  "current_balance" DECIMAL(15,2) NOT NULL,
  "expires_at" TIMESTAMP(3),
  "status" VARCHAR(30) NOT NULL DEFAULT 'active',
  "notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "gift_cards_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "gift_cards_tenant_id_code_key" ON "gift_cards"("tenant_id", "code");
CREATE INDEX IF NOT EXISTS "gift_cards_tenant_id_status_idx" ON "gift_cards"("tenant_id", "status");

CREATE TABLE IF NOT EXISTS "gift_card_transactions" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "gift_card_id" VARCHAR(36) NOT NULL,
  "type" VARCHAR(20) NOT NULL,
  "amount" DECIMAL(15,2) NOT NULL,
  "sale_id" VARCHAR(36),
  "notes" TEXT,
  "created_by_id" VARCHAR(36),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "gift_card_transactions_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "gift_card_transactions_tenant_id_gift_card_id_idx" ON "gift_card_transactions"("tenant_id", "gift_card_id");

CREATE TABLE IF NOT EXISTS "sales_quotations" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "quotation_no" VARCHAR(100) NOT NULL,
  "store_id" VARCHAR(36),
  "warehouse_id" VARCHAR(36),
  "customer_id" VARCHAR(36),
  "customer_name" VARCHAR(255) NOT NULL,
  "customer_email" VARCHAR(255),
  "status" VARCHAR(30) NOT NULL DEFAULT 'draft',
  "subtotal" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  "discount_amt" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  "tax_amt" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  "shipping_amt" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  "total" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  "valid_until" TIMESTAMP(3),
  "converted_sale_id" VARCHAR(36),
  "notes" TEXT,
  "created_by_id" VARCHAR(36),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "sales_quotations_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "sales_quotations_tenant_id_quotation_no_key" ON "sales_quotations"("tenant_id", "quotation_no");
CREATE INDEX IF NOT EXISTS "sales_quotations_tenant_id_status_idx" ON "sales_quotations"("tenant_id", "status");

CREATE TABLE IF NOT EXISTS "sales_quotation_details" (
  "id" VARCHAR(36) NOT NULL,
  "quotation_id" VARCHAR(36) NOT NULL,
  "product_id" VARCHAR(36),
  "product_name" VARCHAR(255) NOT NULL,
  "sku" VARCHAR(100),
  "quantity" DECIMAL(15,3) NOT NULL DEFAULT 1.000,
  "unit_price" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  "tax_rate" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  "tax_amount" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  "discount" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  "subtotal" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  CONSTRAINT "sales_quotation_details_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "sales_quotation_details_quotation_id_idx" ON "sales_quotation_details"("quotation_id");

CREATE TABLE IF NOT EXISTS "pos_approval_overrides" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "store_id" VARCHAR(36),
  "shift_id" VARCHAR(36),
  "sale_id" VARCHAR(36),
  "action_type" VARCHAR(50) NOT NULL,
  "requested_by_id" VARCHAR(36) NOT NULL,
  "approved_by_id" VARCHAR(36) NOT NULL,
  "threshold_value" DECIMAL(15,2) NOT NULL,
  "actual_value" DECIMAL(15,2) NOT NULL,
  "reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pos_approval_overrides_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "pos_approval_overrides_tenant_id_action_type_created_at_idx" ON "pos_approval_overrides"("tenant_id", "action_type", "created_at");

CREATE TABLE IF NOT EXISTS "user_pos_pins" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "user_id" VARCHAR(36) NOT NULL,
  "pin_hash" VARCHAR(255) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_pos_pins_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "user_pos_pins_tenant_id_user_id_key" ON "user_pos_pins"("tenant_id", "user_id");

CREATE TABLE IF NOT EXISTS "pos_account_mappings" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "store_id" VARCHAR(36),
  "payment_method" VARCHAR(50) NOT NULL,
  "account_id" VARCHAR(36) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pos_account_mappings_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "pos_account_mappings_tenant_id_store_id_payment_method_key" ON "pos_account_mappings"("tenant_id", "store_id", "payment_method");
CREATE INDEX IF NOT EXISTS "pos_account_mappings_tenant_id_idx" ON "pos_account_mappings"("tenant_id");
