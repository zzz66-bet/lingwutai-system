CREATE TABLE `users` (
  `user_id` text PRIMARY KEY NOT NULL,
  `name` text NOT NULL,
  `department_id` text,
  `department_name` text,
  `job_number` text,
  `avatar` text,
  `role` text NOT NULL DEFAULT 'employee',
  `created_at` text NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` text NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE `categories` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `name` text NOT NULL,
  `code` text NOT NULL UNIQUE,
  `sort_order` integer NOT NULL DEFAULT 0,
  `active` integer NOT NULL DEFAULT 1
);
--> statement-breakpoint
CREATE TABLE `subcategories` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `category_id` integer NOT NULL,
  `name` text NOT NULL,
  `code` text NOT NULL,
  `sort_order` integer NOT NULL DEFAULT 0,
  `active` integer NOT NULL DEFAULT 1,
  FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE restrict,
  UNIQUE(`category_id`,`name`)
);
--> statement-breakpoint
CREATE TABLE `items` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `subcategory_id` integer NOT NULL,
  `name` text NOT NULL,
  `sku` text,
  `unit` text NOT NULL DEFAULT '个',
  `stock` integer NOT NULL DEFAULT 0,
  `safety_stock` integer NOT NULL DEFAULT 0,
  `active` integer NOT NULL DEFAULT 1,
  `updated_at` text NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`subcategory_id`) REFERENCES `subcategories`(`id`) ON UPDATE no action ON DELETE restrict,
  UNIQUE(`subcategory_id`,`name`)
);
--> statement-breakpoint
CREATE TABLE `claims` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `user_id` text NOT NULL,
  `user_name` text NOT NULL,
  `department_name` text,
  `item_id` integer NOT NULL,
  `quantity` integer NOT NULL,
  `status` text NOT NULL DEFAULT 'completed',
  `created_at` text NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` text NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`user_id`) REFERENCES `users`(`user_id`) ON UPDATE no action ON DELETE restrict,
  FOREIGN KEY (`item_id`) REFERENCES `items`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE TABLE `replenishments` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `item_id` integer NOT NULL,
  `suggested_quantity` integer NOT NULL,
  `quantity` integer NOT NULL,
  `status` text NOT NULL DEFAULT 'draft',
  `created_by` text NOT NULL,
  `created_at` text NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` text NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`item_id`) REFERENCES `items`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE TABLE `audit_logs` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `actor_id` text NOT NULL,
  `actor_name` text NOT NULL,
  `action` text NOT NULL,
  `target_type` text NOT NULL,
  `target_id` text,
  `detail` text,
  `created_at` text NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE INDEX `claims_user_idx` ON `claims` (`user_id`);
--> statement-breakpoint
CREATE INDEX `claims_department_idx` ON `claims` (`department_name`);
--> statement-breakpoint
CREATE INDEX `claims_created_idx` ON `claims` (`created_at`);
--> statement-breakpoint
CREATE INDEX `replenishments_status_idx` ON `replenishments` (`status`);

