CREATE TABLE `batchEditPlans` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`projectId` int NOT NULL,
	`batchId` int NOT NULL,
	`sequenceNumber` int NOT NULL,
	`status` enum('candidate','approved','rejected','queued','rendering','complete','failed') NOT NULL DEFAULT 'candidate',
	`editPlanJson` text NOT NULL,
	`segmentSignature` varchar(512) NOT NULL,
	`openingSignature` varchar(256) NOT NULL,
	`similarityScore` int NOT NULL DEFAULT 0,
	`qualityScore` int NOT NULL DEFAULT 0,
	`rejectReason` text,
	`renderJobId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `batchEditPlans_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `footageAssets` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`projectId` int NOT NULL,
	`filename` varchar(255) NOT NULL,
	`storageKey` varchar(512) NOT NULL,
	`storageUrl` text NOT NULL,
	`contentHash` varchar(96),
	`durationMs` int NOT NULL,
	`width` int,
	`height` int,
	`fps` int,
	`status` enum('uploaded','processing','analyzed','failed') NOT NULL DEFAULT 'uploaded',
	`analysisJson` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `footageAssets_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `footageSegments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`projectId` int NOT NULL,
	`footageId` int NOT NULL,
	`sourceStartMs` int NOT NULL,
	`sourceEndMs` int NOT NULL,
	`durationMs` int NOT NULL,
	`subject` varchar(128),
	`action` varchar(128),
	`camera` varchar(128),
	`shotType` varchar(64),
	`mood` varchar(96),
	`environment` varchar(128),
	`qualityScore` int NOT NULL DEFAULT 0,
	`analysisJson` text NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `footageSegments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `reelBatches` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`projectId` int NOT NULL,
	`voiceoverId` int,
	`label` varchar(160) NOT NULL,
	`requestedCount` int NOT NULL,
	`acceptedCount` int NOT NULL DEFAULT 0,
	`status` enum('draft','planning','review','queued','rendering','complete','failed') NOT NULL DEFAULT 'draft',
	`uniquenessThreshold` int NOT NULL DEFAULT 65,
	`configurationJson` text NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `reelBatches_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `voiceoverAssets` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`projectId` int NOT NULL,
	`label` varchar(255) NOT NULL,
	`source` enum('recorded','uploaded','tts') NOT NULL,
	`storageKey` varchar(512) NOT NULL,
	`storageUrl` text NOT NULL,
	`durationMs` int NOT NULL,
	`language` varchar(16),
	`transcript` text,
	`transcriptJson` text,
	`status` enum('uploaded','transcribed','failed') NOT NULL DEFAULT 'uploaded',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `voiceoverAssets_id` PRIMARY KEY(`id`)
);
