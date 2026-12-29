CREATE TABLE `advertising_campaigns` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`name` text NOT NULL,
	`marketplace` text NOT NULL,
	`type` text NOT NULL,
	`product_id` text,
	`ad_rate` real,
	`daily_budget` real,
	`bid` real,
	`start_at` text,
	`end_at` text,
	`status` text DEFAULT 'brouillon' NOT NULL,
	`notes` text,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `advertising_metrics` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`campaign_id` text NOT NULL,
	`date` text NOT NULL,
	`keyword` text,
	`negative` integer DEFAULT false NOT NULL,
	`impressions` integer DEFAULT 0 NOT NULL,
	`clicks` integer DEFAULT 0 NOT NULL,
	`spend` real DEFAULT 0 NOT NULL,
	`orders` integer DEFAULT 0 NOT NULL,
	`revenue` real DEFAULT 0 NOT NULL,
	FOREIGN KEY (`campaign_id`) REFERENCES `advertising_campaigns`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `metrics_campaign` ON `advertising_metrics` (`campaign_id`);--> statement-breakpoint
CREATE TABLE `ai_configurations` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`purpose` text NOT NULL,
	`provider` text NOT NULL,
	`model` text,
	`base_url` text,
	`cost_per_call` real,
	`monthly_limit` real
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ai_purpose` ON `ai_configurations` (`purpose`);--> statement-breakpoint
CREATE TABLE `audit_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`entity` text NOT NULL,
	`entity_id` text,
	`action` text NOT NULL,
	`detail` text
);
--> statement-breakpoint
CREATE INDEX `audit_entity` ON `audit_logs` (`entity`,`entity_id`);--> statement-breakpoint
CREATE TABLE `bookmarks` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`kind` text NOT NULL,
	`url` text NOT NULL,
	`title` text
);
--> statement-breakpoint
CREATE INDEX `bookmarks_kind` ON `bookmarks` (`kind`);--> statement-breakpoint
CREATE TABLE `financial_transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`date` text NOT NULL,
	`kind` text NOT NULL,
	`category` text NOT NULL,
	`label` text NOT NULL,
	`amount` real NOT NULL,
	`vat_amount` real,
	`receipt_ref` text,
	`notes` text,
	CONSTRAINT "transactions_amount" CHECK("financial_transactions"."amount" >= 0)
);
--> statement-breakpoint
CREATE INDEX `transactions_date` ON `financial_transactions` (`date`);--> statement-breakpoint
CREATE TABLE `generated_images` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`product_id` text,
	`kind` text NOT NULL,
	`mode` text,
	`prompt` text,
	`provider` text,
	`model` text,
	`file` text NOT NULL,
	`mime` text NOT NULL,
	`width` integer,
	`height` integer,
	`parent_id` text,
	`estimated_cost` real,
	`status` text DEFAULT 'a_valider' NOT NULL,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `images_product` ON `generated_images` (`product_id`);--> statement-breakpoint
CREATE TABLE `goals` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`name` text NOT NULL,
	`metric` text NOT NULL,
	`target` real NOT NULL,
	`period` text DEFAULT 'mois' NOT NULL,
	`deadline` text,
	`notes` text
);
--> statement-breakpoint
CREATE TABLE `guide_steps` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`done` integer DEFAULT false NOT NULL,
	`notes` text,
	`verified_at` text
);
--> statement-breakpoint
CREATE TABLE `marketplace_comparisons` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`product_id` text NOT NULL,
	`marketplace` text NOT NULL,
	`url` text,
	`title` text,
	`price` real,
	`shipping` real,
	`pack_qty` integer DEFAULT 1 NOT NULL,
	`sold_count` integer,
	`reviews` integer,
	`rating` real,
	`match_confirmed` integer DEFAULT false NOT NULL,
	`observed_at` text,
	`note` text,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `comparisons_product` ON `marketplace_comparisons` (`product_id`);--> statement-breakpoint
CREATE TABLE `marketplace_listings` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`product_id` text NOT NULL,
	`marketplace` text NOT NULL,
	`language` text DEFAULT 'fr' NOT NULL,
	`country` text DEFAULT 'BE' NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`bullets` text,
	`keywords` text,
	`category` text,
	`price` real,
	`url` text,
	`external_id` text,
	`status` text DEFAULT 'brouillon' NOT NULL,
	`published_at` text,
	`ad_rate` real,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `listings_product` ON `marketplace_listings` (`product_id`);--> statement-breakpoint
CREATE INDEX `listings_status` ON `marketplace_listings` (`status`);--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`kind` text NOT NULL,
	`severity` text NOT NULL,
	`title` text NOT NULL,
	`body` text,
	`route` text,
	`dedupe` text NOT NULL,
	`read` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `notifications_dedupe` ON `notifications` (`dedupe`);--> statement-breakpoint
CREATE TABLE `order_items` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`order_id` text NOT NULL,
	`product_id` text,
	`title` text NOT NULL,
	`quantity` integer DEFAULT 1 NOT NULL,
	`unit_price` real DEFAULT 0 NOT NULL,
	`unit_cost` real DEFAULT 0 NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "items_qty" CHECK("order_items"."quantity" > 0)
);
--> statement-breakpoint
CREATE INDEX `items_order` ON `order_items` (`order_id`);--> statement-breakpoint
CREATE INDEX `items_product` ON `order_items` (`product_id`);--> statement-breakpoint
CREATE TABLE `orders` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`number` text NOT NULL,
	`marketplace` text NOT NULL,
	`status` text DEFAULT 'recue' NOT NULL,
	`ordered_at` text NOT NULL,
	`due_at` text,
	`supplier_id` text,
	`supplier_order_ref` text,
	`revenue` real DEFAULT 0 NOT NULL,
	`goods_cost` real DEFAULT 0 NOT NULL,
	`shipping_cost` real DEFAULT 0 NOT NULL,
	`marketplace_fees` real DEFAULT 0 NOT NULL,
	`ad_cost` real DEFAULT 0 NOT NULL,
	`vat` real DEFAULT 0 NOT NULL,
	`other_cost` real DEFAULT 0 NOT NULL,
	`refunded` real DEFAULT 0 NOT NULL,
	`tracking` text,
	`carrier` text,
	`payout_id` text,
	`ship_to` text,
	`notes` text,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `orders_number` ON `orders` (`marketplace`,`number`);--> statement-breakpoint
CREATE INDEX `orders_date` ON `orders` (`ordered_at`);--> statement-breakpoint
CREATE INDEX `orders_status` ON `orders` (`status`);--> statement-breakpoint
CREATE TABLE `payouts` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`marketplace` text NOT NULL,
	`reference` text,
	`amount` real NOT NULL,
	`expected_at` text,
	`received_at` text,
	`status` text DEFAULT 'attendu' NOT NULL,
	`notes` text
);
--> statement-breakpoint
CREATE TABLE `price_history` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`product_id` text NOT NULL,
	`offer_id` text,
	`kind` text NOT NULL,
	`old_value` real,
	`new_value` real,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`offer_id`) REFERENCES `supplier_offers`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `history_product` ON `price_history` (`product_id`);--> statement-breakpoint
CREATE TABLE `product_scores` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`product_id` text NOT NULL,
	`total` integer NOT NULL,
	`confidence` integer NOT NULL,
	`blocked` integer DEFAULT false NOT NULL,
	`detail` text NOT NULL,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `scores_product` ON `product_scores` (`product_id`);--> statement-breakpoint
CREATE TABLE `product_sources` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`product_id` text NOT NULL,
	`kind` text NOT NULL,
	`url` text NOT NULL,
	`title` text,
	`is_search` integer DEFAULT false NOT NULL,
	`status` text DEFAULT 'non_verifie' NOT NULL,
	`price` real,
	`currency` text,
	`pack_qty` integer,
	`rating` real,
	`reviews` integer,
	`checked_at` text,
	`note` text,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sources_product` ON `product_sources` (`product_id`);--> statement-breakpoint
CREATE TABLE `product_variants` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`product_id` text NOT NULL,
	`name` text NOT NULL,
	`sku` text,
	`ean` text,
	`extra_cost` real,
	`stock` integer,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `variants_product` ON `product_variants` (`product_id`);--> statement-breakpoint
CREATE TABLE `products` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`ref` text NOT NULL,
	`name` text NOT NULL,
	`category` text NOT NULL,
	`status` text DEFAULT 'a_rechercher' NOT NULL,
	`favorite` integer DEFAULT false NOT NULL,
	`archived` integer DEFAULT false NOT NULL,
	`image_url` text,
	`description` text,
	`features` text,
	`dimensions` text,
	`weight_g` real,
	`materials` text,
	`keywords` text,
	`sell_price` real,
	`amazon_fee_pct` real,
	`ebay_fee_pct` real,
	`ad_pct` real,
	`vat_rate` real,
	`customs_cost` real,
	`return_cost` real,
	`origin_country` text,
	`observed_sales` integer,
	`reviews_count` integer,
	`rating` real,
	`competitors_count` integer,
	`demand_index` integer,
	`seasonality` text,
	`return_risk` text,
	`regulatory_risk` text,
	`regulatory_note` text,
	`block_regulatory` integer DEFAULT false NOT NULL,
	`block_counterfeit` integer DEFAULT false NOT NULL,
	`block_policy` integer DEFAULT false NOT NULL,
	`selected_offer_id` text,
	`verified_at` text,
	`notes` text,
	CONSTRAINT "products_price" CHECK("products"."sell_price" is null or "products"."sell_price" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `products_ref` ON `products` (`ref`);--> statement-breakpoint
CREATE INDEX `products_status` ON `products` (`status`);--> statement-breakpoint
CREATE INDEX `products_category` ON `products` (`category`);--> statement-breakpoint
CREATE TABLE `returns` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`order_id` text,
	`reason` text NOT NULL,
	`requested_at` text NOT NULL,
	`refund_amount` real DEFAULT 0 NOT NULL,
	`return_cost` real DEFAULT 0 NOT NULL,
	`supplier_credit` real DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'demande' NOT NULL,
	`notes` text,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `returns_order` ON `returns` (`order_id`);--> statement-breakpoint
CREATE TABLE `shipments` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`order_id` text,
	`carrier` text,
	`tracking` text,
	`tracking_url` text,
	`packaging` text DEFAULT 'neutre' NOT NULL,
	`thank_you_card` integer DEFAULT false NOT NULL,
	`customization_cost` real,
	`return_address_ok` integer DEFAULT false NOT NULL,
	`shipped_at` text,
	`expected_at` text,
	`delivered_at` text,
	`status` text DEFAULT 'a_expedier' NOT NULL,
	`notes` text,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `shipments_order` ON `shipments` (`order_id`);--> statement-breakpoint
CREATE TABLE `supplier_agreements` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`supplier_id` text NOT NULL,
	`product_id` text,
	`status` text DEFAULT 'brouillon' NOT NULL,
	`sent_at` text,
	`message` text,
	`response` text,
	`seller_of_record` integer DEFAULT false NOT NULL,
	`neutral_invoice` integer DEFAULT false NOT NULL,
	`returns_accepted` integer DEFAULT false NOT NULL,
	`document_ref` text,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `agreements_supplier` ON `supplier_agreements` (`supplier_id`);--> statement-breakpoint
CREATE TABLE `supplier_offers` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`product_id` text NOT NULL,
	`supplier_id` text NOT NULL,
	`url` text,
	`unit_price` real,
	`regular_price` real,
	`shipping` real,
	`packaging` real,
	`customization` real,
	`currency` text DEFAULT 'EUR' NOT NULL,
	`fx_to_eur` real DEFAULT 1 NOT NULL,
	`pack_qty` integer DEFAULT 1 NOT NULL,
	`min_qty` integer,
	`stock` integer,
	`delivery_min` integer,
	`delivery_max` integer,
	`ships_from` text,
	`return_address` text,
	`neutral_pack` integer,
	`branded_pack` integer,
	`external_ref` text,
	`checked_at` text,
	`note` text,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "offers_fx" CHECK("supplier_offers"."fx_to_eur" > 0)
);
--> statement-breakpoint
CREATE INDEX `offers_product` ON `supplier_offers` (`product_id`);--> statement-breakpoint
CREATE INDEX `offers_supplier` ON `supplier_offers` (`supplier_id`);--> statement-breakpoint
CREATE TABLE `suppliers` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`name` text NOT NULL,
	`website` text,
	`contact` text,
	`country` text,
	`warehouses` text,
	`catalog` text,
	`is_retailer` integer DEFAULT false NOT NULL,
	`status` text DEFAULT 'a_verifier' NOT NULL,
	`return_policy` text,
	`min_qty` integer,
	`single_unit` integer,
	`blind_dropship` integer,
	`white_label` integer,
	`custom_packaging` integer,
	`custom_label` integer,
	`invoicing` text,
	`contract` integer,
	`deferred_payment` text,
	`stock_sync` integer,
	`api_available` integer,
	`ebay_ok` integer,
	`amazon_ok` integer,
	`compliance_docs` text,
	`reliability` integer,
	`source_note` text,
	`verified_at` text,
	`notes` text,
	CONSTRAINT "suppliers_rel" CHECK("suppliers"."reliability" is null or "suppliers"."reliability" between 0 and 100)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `suppliers_name` ON `suppliers` (`name`);--> statement-breakpoint
CREATE TABLE `tax_settings` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`year` integer NOT NULL,
	`key` text NOT NULL,
	`label` text NOT NULL,
	`value` real,
	`unit` text NOT NULL,
	`source_name` text,
	`source_url` text,
	`verified_at` text,
	`note` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tax_year_key` ON `tax_settings` (`year`,`key`);--> statement-breakpoint
CREATE TABLE `user_settings` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`value` text NOT NULL
);
