CREATE TABLE `administrators` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL COLLATE NOCASE,
	`name` text NOT NULL,
	`password_hash` text NOT NULL,
	`role` text DEFAULT 'super_admin' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	CONSTRAINT `administrators_role_check` CHECK (`role` in ('super_admin', 'admin', 'auditor')),
	CONSTRAINT `administrators_status_check` CHECK (`status` in ('active', 'suspended')),
	CONSTRAINT `administrators_email_check` CHECK (length(trim(`email`)) > 3),
	CONSTRAINT `administrators_name_check` CHECK (length(trim(`name`)) > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `administrators_email_unique` ON `administrators` (`email`);
--> statement-breakpoint
CREATE INDEX `administrators_status_idx` ON `administrators` (`status`);
--> statement-breakpoint
CREATE TABLE `admin_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`administrator_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`expires_at` integer NOT NULL,
	`revoked_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	CONSTRAINT `admin_sessions_status_check` CHECK (`status` in ('active', 'revoked', 'expired')),
	FOREIGN KEY (`administrator_id`) REFERENCES `administrators`(`id`) ON UPDATE cascade ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `admin_sessions_token_hash_unique` ON `admin_sessions` (`token_hash`);
--> statement-breakpoint
CREATE INDEX `admin_sessions_administrator_idx` ON `admin_sessions` (`administrator_id`);
--> statement-breakpoint
CREATE INDEX `admin_sessions_expires_at_idx` ON `admin_sessions` (`expires_at`);
--> statement-breakpoint
CREATE TABLE `teachers` (
	`id` text PRIMARY KEY NOT NULL,
	`external_id` text NOT NULL,
	`email` text COLLATE NOCASE,
	`display_name` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	CONSTRAINT `teachers_status_check` CHECK (`status` in ('active', 'suspended')),
	CONSTRAINT `teachers_external_id_check` CHECK (length(trim(`external_id`)) > 0),
	CONSTRAINT `teachers_display_name_check` CHECK (length(trim(`display_name`)) > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `teachers_external_id_unique` ON `teachers` (`external_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `teachers_email_unique` ON `teachers` (`email`);
--> statement-breakpoint
CREATE INDEX `teachers_status_idx` ON `teachers` (`status`);
--> statement-breakpoint
CREATE TABLE `licenses` (
	`id` text PRIMARY KEY NOT NULL,
	`teacher_id` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`starts_at` integer NOT NULL,
	`ends_at` integer NOT NULL,
	`max_devices` integer DEFAULT 1 NOT NULL,
	`offline_grace_hours` integer DEFAULT 72 NOT NULL,
	`revoked_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	CONSTRAINT `licenses_status_check` CHECK (`status` in ('active', 'suspended', 'revoked', 'expired')),
	CONSTRAINT `licenses_validity_check` CHECK (`ends_at` > `starts_at`),
	CONSTRAINT `licenses_max_devices_check` CHECK (`max_devices` between 1 and 1000),
	CONSTRAINT `licenses_version_check` CHECK (`version` >= 1),
	CONSTRAINT `licenses_offline_grace_hours_check` CHECK (`offline_grace_hours` between 0 and 8760),
	FOREIGN KEY (`teacher_id`) REFERENCES `teachers`(`id`) ON UPDATE cascade ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `licenses_teacher_idx` ON `licenses` (`teacher_id`);
--> statement-breakpoint
CREATE INDEX `licenses_status_idx` ON `licenses` (`status`);
--> statement-breakpoint
CREATE INDEX `licenses_validity_idx` ON `licenses` (`starts_at`, `ends_at`);
--> statement-breakpoint
CREATE TABLE `activation_codes` (
	`id` text PRIMARY KEY NOT NULL,
	`license_id` text NOT NULL,
	`code_hash` text NOT NULL,
	`status` text DEFAULT 'available' NOT NULL,
	`expires_at` integer,
	`redeemed_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	CONSTRAINT `activation_codes_status_check` CHECK (`status` in ('available', 'redeemed', 'revoked', 'expired')),
	FOREIGN KEY (`license_id`) REFERENCES `licenses`(`id`) ON UPDATE cascade ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `activation_codes_code_hash_unique` ON `activation_codes` (`code_hash`);
--> statement-breakpoint
CREATE INDEX `activation_codes_license_idx` ON `activation_codes` (`license_id`);
--> statement-breakpoint
CREATE INDEX `activation_codes_status_idx` ON `activation_codes` (`status`);
--> statement-breakpoint
CREATE INDEX `activation_codes_expires_at_idx` ON `activation_codes` (`expires_at`);
--> statement-breakpoint
CREATE TABLE `activations` (
	`id` text PRIMARY KEY NOT NULL,
	`license_id` text NOT NULL,
	`activation_code_id` text,
	`teacher_id` text NOT NULL,
	`device_id_hash` text NOT NULL,
	`access_token_hash` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`activated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`last_verified_at` integer,
	`app_version` text,
	`device_name` text,
	`revoked_at` integer,
	`released_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	CONSTRAINT `activations_status_check` CHECK (`status` in ('active', 'revoked', 'released', 'expired')),
	FOREIGN KEY (`license_id`) REFERENCES `licenses`(`id`) ON UPDATE cascade ON DELETE restrict,
	FOREIGN KEY (`activation_code_id`) REFERENCES `activation_codes`(`id`) ON UPDATE cascade ON DELETE set null,
	FOREIGN KEY (`teacher_id`) REFERENCES `teachers`(`id`) ON UPDATE cascade ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `activations_access_token_hash_unique` ON `activations` (`access_token_hash`);
--> statement-breakpoint
CREATE UNIQUE INDEX `activations_active_license_device_unique` ON `activations` (`license_id`, `device_id_hash`) WHERE `status` = 'active';
--> statement-breakpoint
CREATE UNIQUE INDEX `activations_activation_code_unique` ON `activations` (`activation_code_id`);
--> statement-breakpoint
CREATE INDEX `activations_license_idx` ON `activations` (`license_id`);
--> statement-breakpoint
CREATE INDEX `activations_teacher_idx` ON `activations` (`teacher_id`);
--> statement-breakpoint
CREATE INDEX `activations_status_idx` ON `activations` (`status`);
--> statement-breakpoint
CREATE TABLE `audit_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`actor_type` text NOT NULL,
	`actor_id` text,
	`action` text NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL,
	`metadata` text DEFAULT '{}' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	CONSTRAINT `audit_logs_actor_type_check` CHECK (`actor_type` in ('admin', 'system', 'teacher', 'activation')),
	CONSTRAINT `audit_logs_action_check` CHECK (length(trim(`action`)) > 0),
	CONSTRAINT `audit_logs_entity_type_check` CHECK (length(trim(`entity_type`)) > 0),
	CONSTRAINT `audit_logs_entity_id_check` CHECK (length(trim(`entity_id`)) > 0),
	CONSTRAINT `audit_logs_metadata_json_check` CHECK (json_valid(`metadata`))
);
--> statement-breakpoint
CREATE INDEX `audit_logs_actor_idx` ON `audit_logs` (`actor_type`, `actor_id`);
--> statement-breakpoint
CREATE INDEX `audit_logs_entity_idx` ON `audit_logs` (`entity_type`, `entity_id`);
--> statement-breakpoint
CREATE INDEX `audit_logs_created_at_idx` ON `audit_logs` (`created_at`);
