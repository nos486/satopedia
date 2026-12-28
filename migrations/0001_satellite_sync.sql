CREATE TABLE `orbits` (
	`norad_id` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`epoch` text NOT NULL,
	`longitude` real NOT NULL,
	`inclination` real NOT NULL,
	`drift_deg_per_day` real NOT NULL
);
--> statement-breakpoint
CREATE TABLE `review_items` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`dismissed` integer NOT NULL,
	`data` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sync_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`source` text NOT NULL,
	`started_at` integer NOT NULL,
	`finished_at` integer,
	`status` text NOT NULL,
	`fetched` integer NOT NULL,
	`error` text,
	`counts` text
);
--> statement-breakpoint
CREATE INDEX `sync_runs_source` ON `sync_runs` (`source`,`started_at`);--> statement-breakpoint
ALTER TABLE `satellites` ADD `cospar_id` text;--> statement-breakpoint
ALTER TABLE `satellites` ADD `purpose` text;--> statement-breakpoint
ALTER TABLE `satellites` ADD `manufacturer` text;--> statement-breakpoint
ALTER TABLE `satellites` ADD `launch_mass_kg` real;--> statement-breakpoint
ALTER TABLE `satellites` ADD `country` text;