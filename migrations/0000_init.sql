CREATE TABLE `admin_users` (
	`id` text PRIMARY KEY NOT NULL,
	`username` text NOT NULL,
	`password_hash` text NOT NULL,
	`must_change_password` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `admin_users_username_unique` ON `admin_users` (`username`);--> statement-breakpoint
CREATE TABLE `audit_log` (
	`id` text PRIMARY KEY NOT NULL,
	`batch_id` text NOT NULL,
	`user_id` text NOT NULL,
	`at` text NOT NULL,
	`action` text NOT NULL,
	`entity` text NOT NULL,
	`entity_id` text NOT NULL,
	`before` text,
	`after` text
);
--> statement-breakpoint
CREATE INDEX `audit_batch` ON `audit_log` (`batch_id`);--> statement-breakpoint
CREATE INDEX `audit_entity` ON `audit_log` (`entity`,`entity_id`);--> statement-breakpoint
CREATE TABLE `channels` (
	`id` text PRIMARY KEY NOT NULL,
	`transponder_id` text NOT NULL,
	`name` text NOT NULL,
	`encrypted` integer,
	`quality` text,
	FOREIGN KEY (`transponder_id`) REFERENCES `transponders`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `channels_transponder` ON `channels` (`transponder_id`);--> statement-breakpoint
CREATE TABLE `login_attempts` (
	`username` text PRIMARY KEY NOT NULL,
	`failures` integer NOT NULL,
	`last_failed_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `satellites` (
	`slug` text PRIMARY KEY NOT NULL,
	`name_en` text NOT NULL,
	`name_fa` text,
	`description_en` text,
	`description_fa` text,
	`norad_id` integer,
	`orbital_position` real NOT NULL,
	`operator` text NOT NULL,
	`launch_date` text,
	`bands` text NOT NULL,
	`pol_skew_offset_deg` real,
	`status` text NOT NULL,
	`confidence` text NOT NULL,
	`note` text,
	`locked_fields` text NOT NULL,
	`source_name` text NOT NULL,
	`source_url` text,
	`verified_at` text
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `admin_users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `transponders` (
	`id` text PRIMARY KEY NOT NULL,
	`orbital_position` real NOT NULL,
	`satellite_slug` text,
	`frequency_mhz` real NOT NULL,
	`polarization` text NOT NULL,
	`symbol_rate_ks` integer NOT NULL,
	`fec` text,
	`system` text NOT NULL,
	`modulation` text,
	`beam` text,
	`status` text NOT NULL,
	`origin` text NOT NULL,
	`source_name` text NOT NULL,
	`source_url` text,
	`verified_at` text,
	FOREIGN KEY (`satellite_slug`) REFERENCES `satellites`(`slug`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `transponders_tuning` ON `transponders` (`orbital_position`,`polarization`,`frequency_mhz`);--> statement-breakpoint
CREATE INDEX `transponders_status` ON `transponders` (`status`);--> statement-breakpoint
CREATE INDEX `transponders_satellite` ON `transponders` (`satellite_slug`);