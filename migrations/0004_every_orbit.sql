CREATE TABLE `articles` (
	`subject` text PRIMARY KEY NOT NULL,
	`title_en` text,
	`text_en` text,
	`title_fa` text,
	`text_fa` text,
	`photo` text,
	`photo_url` text,
	`photo_page` text,
	`photo_credit` text,
	`photo_licence` text,
	`photo_licence_url` text
);
--> statement-breakpoint
CREATE TABLE `content` (
	`slug` text PRIMARY KEY NOT NULL,
	`name_fa` text,
	`text_fa` text,
	`text_en` text,
	`model` text,
	`photo` text,
	`photo_credit` text,
	`photo_licence` text,
	`photo_page` text,
	`hide_photo` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `photos` (
	`name` text PRIMARY KEY NOT NULL,
	`type` text,
	`data` blob
);
--> statement-breakpoint
CREATE TABLE `spacecraft` (
	`slug` text PRIMARY KEY NOT NULL,
	`norad_id` integer,
	`name` text NOT NULL,
	`members` integer,
	`operator` text NOT NULL,
	`country` text,
	`manufacturer` text,
	`launch_date` text,
	`last_launch_date` text,
	`cospar_id` text,
	`purpose` text,
	`launch_mass_kg` real,
	`orbit` text NOT NULL,
	`perigee_km` real,
	`apogee_km` real,
	`inclination` real
);
--> statement-breakpoint
CREATE INDEX `spacecraft_norad` ON `spacecraft` (`norad_id`);