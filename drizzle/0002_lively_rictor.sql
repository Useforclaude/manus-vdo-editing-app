CREATE TABLE `renderWorkers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`workerId` varchar(96) NOT NULL,
	`label` varchar(128) NOT NULL,
	`version` varchar(64) NOT NULL,
	`capabilitiesJson` text NOT NULL,
	`lastSeenAt` timestamp NOT NULL DEFAULT (now()),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `renderWorkers_id` PRIMARY KEY(`id`),
	CONSTRAINT `renderWorkers_workerId_unique` UNIQUE(`workerId`)
);
--> statement-breakpoint
ALTER TABLE `renderJobs` ADD `workerId` varchar(96);--> statement-breakpoint
ALTER TABLE `renderJobs` ADD `claimedAt` timestamp;