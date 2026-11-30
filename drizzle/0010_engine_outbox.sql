CREATE TABLE `engine_outbox` (
	`id` text PRIMARY KEY NOT NULL,
	`event` text NOT NULL,
	`payload_json` text NOT NULL,
	`created_at` integer NOT NULL,
	`processed_at` integer,
	`processed_by` text,
	`attempts` integer DEFAULT 0 NOT NULL,
	`last_error_code` text
);
--> statement-breakpoint
CREATE INDEX `engine_outbox_processed_idx` ON `engine_outbox` (`processed_at`);