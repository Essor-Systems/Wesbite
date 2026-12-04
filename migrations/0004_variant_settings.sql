CREATE TABLE `variant_settings` (
	`variant` text PRIMARY KEY,
	`enabled` integer DEFAULT true NOT NULL,
	`updated_at` integer NOT NULL,
	`updated_by` text NOT NULL
);
