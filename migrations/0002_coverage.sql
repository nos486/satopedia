CREATE TABLE `coverage` (
	`id` text PRIMARY KEY NOT NULL,
	`positions` text NOT NULL,
	`area_en` text NOT NULL,
	`area_fa` text,
	`countries` text NOT NULL,
	`tv_channels` integer,
	`hd_channels` integer,
	`radio_stations` integer,
	`homes_millions` real,
	`viewers_millions` real,
	`networks` text NOT NULL,
	`platforms` text NOT NULL,
	`source_name` text NOT NULL,
	`source_url` text,
	`as_of` text,
	`visible` integer NOT NULL,
	`locked_fields` text NOT NULL
);
