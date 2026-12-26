CREATE TABLE `live_closures` (
	`plan_id` text PRIMARY KEY NOT NULL,
	`factory_id` text NOT NULL,
	`closed_at` integer NOT NULL,
	`closed_by` text NOT NULL,
	`closed_by_name` text NOT NULL,
	FOREIGN KEY (`plan_id`) REFERENCES `production_plans`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`factory_id`) REFERENCES `factories`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `live_events` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`id` text NOT NULL,
	`factory_id` text NOT NULL,
	`plan_id` text NOT NULL,
	`planned_heat_id` text NOT NULL,
	`kind` text NOT NULL,
	`at` integer NOT NULL,
	`received_at` integer NOT NULL,
	`value` integer,
	`undoes` text,
	`source` text NOT NULL,
	`user_id` text NOT NULL,
	`user_name` text NOT NULL,
	FOREIGN KEY (`factory_id`) REFERENCES `factories`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`plan_id`) REFERENCES `production_plans`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`planned_heat_id`) REFERENCES `planned_heats`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `live_events_id_uq` ON `live_events` (`id`);--> statement-breakpoint
CREATE INDEX `live_events_plan_idx` ON `live_events` (`plan_id`,`seq`);--> statement-breakpoint
CREATE TABLE `live_screens` (
	`plan_id` text NOT NULL,
	`screen` text NOT NULL,
	`last_seen_at` integer NOT NULL,
	PRIMARY KEY(`plan_id`, `screen`),
	FOREIGN KEY (`plan_id`) REFERENCES `production_plans`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `heats` ADD `planned_heat_id` text REFERENCES planned_heats(id) ON UPDATE no action ON DELETE set null;--> statement-breakpoint
CREATE INDEX `heats_planned_heat_idx` ON `heats` (`planned_heat_id`);