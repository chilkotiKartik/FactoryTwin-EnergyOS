CREATE TABLE `charge_mixes` (
	`id` text PRIMARY KEY NOT NULL,
	`factory_id` text NOT NULL,
	`name` text NOT NULL,
	`grade_id` text NOT NULL,
	`lines` text NOT NULL,
	`result` text NOT NULL,
	`settings` text NOT NULL,
	`created_by` text,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`factory_id`) REFERENCES `factories`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `charge_mixes_factory_name_uq` ON `charge_mixes` (`factory_id`,`name`);--> statement-breakpoint
CREATE TABLE `delays` (
	`id` text PRIMARY KEY NOT NULL,
	`factory_id` text NOT NULL,
	`heat_id` text,
	`day_date` text NOT NULL,
	`shift` text NOT NULL,
	`code` text NOT NULL,
	`phase` text NOT NULL,
	`start_at` integer NOT NULL,
	`minutes` integer NOT NULL,
	`kwh` real NOT NULL,
	`cost_paise` integer NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`provenance` text NOT NULL,
	`created_by` text,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`factory_id`) REFERENCES `factories`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`heat_id`) REFERENCES `heats`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `delays_factory_start_phase_uq` ON `delays` (`factory_id`,`start_at`,`phase`);--> statement-breakpoint
CREATE INDEX `delays_factory_day_idx` ON `delays` (`factory_id`,`day_date`);--> statement-breakpoint
CREATE TABLE `lining_measurements` (
	`id` text PRIMARY KEY NOT NULL,
	`factory_id` text NOT NULL,
	`lining_id` text NOT NULL,
	`day` text NOT NULL,
	`heats` integer NOT NULL,
	`min_mm` real NOT NULL,
	`position` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`provenance` text NOT NULL,
	`created_by` text,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`factory_id`) REFERENCES `factories`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`lining_id`) REFERENCES `linings`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `lining_measurements_lining_day_uq` ON `lining_measurements` (`lining_id`,`day`);--> statement-breakpoint
CREATE TABLE `linings` (
	`id` text PRIMARY KEY NOT NULL,
	`factory_id` text NOT NULL,
	`furnace_id` text NOT NULL,
	`name` text NOT NULL,
	`material` text DEFAULT '' NOT NULL,
	`installed_on` text NOT NULL,
	`installed_mm` real NOT NULL,
	`limit_mm` real,
	`limit_source` text DEFAULT '' NOT NULL,
	`planned_heats` integer NOT NULL,
	`heats_before` integer DEFAULT 0 NOT NULL,
	`retired_on` text,
	`retire_reason` text,
	`provenance` text NOT NULL,
	`created_by` text,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`factory_id`) REFERENCES `factories`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`furnace_id`) REFERENCES `furnaces`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `linings_factory_idx` ON `linings` (`factory_id`,`installed_on`);--> statement-breakpoint
CREATE TABLE `plant_settings` (
	`id` text PRIMARY KEY NOT NULL,
	`factory_id` text NOT NULL,
	`kind` text NOT NULL,
	`value` text NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`updated_by` text,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`factory_id`) REFERENCES `factories`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `plant_settings_factory_kind_uq` ON `plant_settings` (`factory_id`,`kind`);--> statement-breakpoint
CREATE TABLE `savings_studies` (
	`id` text PRIMARY KEY NOT NULL,
	`factory_id` text NOT NULL,
	`title` text NOT NULL,
	`measure` text NOT NULL,
	`baseline_from` text NOT NULL,
	`baseline_to` text NOT NULL,
	`reporting_from` text NOT NULL,
	`reporting_to` text NOT NULL,
	`drivers` text NOT NULL,
	`issued_result` text,
	`issued_by` text,
	`issued_by_name` text,
	`issued_at` integer,
	`created_by` text NOT NULL,
	`created_by_name` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`factory_id`) REFERENCES `factories`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `savings_studies_factory_idx` ON `savings_studies` (`factory_id`);--> statement-breakpoint
CREATE TABLE `shift_handovers` (
	`id` text PRIMARY KEY NOT NULL,
	`factory_id` text NOT NULL,
	`day_date` text NOT NULL,
	`shift` text NOT NULL,
	`items` text NOT NULL,
	`message` text DEFAULT '' NOT NULL,
	`snapshot` text NOT NULL,
	`outgoing_id` text NOT NULL,
	`outgoing_name` text NOT NULL,
	`signed_at` integer NOT NULL,
	`incoming_id` text,
	`incoming_name` text,
	`accepted_at` integer,
	`question` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`factory_id`) REFERENCES `factories`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `shift_handovers_factory_day_shift_uq` ON `shift_handovers` (`factory_id`,`day_date`,`shift`);--> statement-breakpoint
CREATE TABLE `study_adjustments` (
	`id` text PRIMARY KEY NOT NULL,
	`factory_id` text NOT NULL,
	`study_id` text NOT NULL,
	`day` text NOT NULL,
	`kwh` real NOT NULL,
	`reason` text NOT NULL,
	`created_by_name` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`factory_id`) REFERENCES `factories`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`study_id`) REFERENCES `savings_studies`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `study_adjustments_study_idx` ON `study_adjustments` (`study_id`);--> statement-breakpoint
CREATE TABLE `utility_bills` (
	`id` text PRIMARY KEY NOT NULL,
	`factory_id` text NOT NULL,
	`month` text NOT NULL,
	`total_paise` integer NOT NULL,
	`kwh` real,
	`max_demand_kva` real,
	`note` text DEFAULT '' NOT NULL,
	`provenance` text NOT NULL,
	`created_by` text,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`factory_id`) REFERENCES `factories`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `utility_bills_factory_month_uq` ON `utility_bills` (`factory_id`,`month`);