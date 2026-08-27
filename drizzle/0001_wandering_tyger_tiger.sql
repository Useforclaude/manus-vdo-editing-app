CREATE TABLE `reelsProjects` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`title` varchar(160) NOT NULL,
	`status` enum('draft','ready','rendering','complete','failed') NOT NULL DEFAULT 'draft',
	`outputPreset` enum('mp4_9_16') NOT NULL DEFAULT 'mp4_9_16',
	`analysisProvider` enum('gemini','claude','gpt') NOT NULL DEFAULT 'gemini',
	`compositionMode` enum('remotion','hyperframes') NOT NULL DEFAULT 'remotion',
	`sourceCount` int NOT NULL DEFAULT 0,
	`voiceoverName` varchar(255),
	`voiceoverDurationMs` int,
	`edlJson` text NOT NULL,
	`timelineJson` text NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `reelsProjects_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `renderJobs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`userId` int NOT NULL,
	`status` enum('queued','rendering','complete','failed') NOT NULL DEFAULT 'queued',
	`progress` int NOT NULL DEFAULT 0,
	`stage` varchar(96) NOT NULL DEFAULT 'Queued for render',
	`compositionMode` enum('remotion','hyperframes') NOT NULL,
	`outputKey` varchar(512),
	`outputUrl` text,
	`errorMessage` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`completedAt` timestamp,
	CONSTRAINT `renderJobs_id` PRIMARY KEY(`id`)
);
