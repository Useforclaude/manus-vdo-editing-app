CREATE TABLE `aiProviderConfigs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`displayName` varchar(120) NOT NULL,
	`adapterType` enum('openai_compatible','oauth','local_bridge','mcp') NOT NULL,
	`protocol` enum('openai','anthropic','custom') NOT NULL DEFAULT 'openai',
	`baseUrl` varchar(1024),
	`credentialCiphertext` text,
	`modelsJson` text NOT NULL,
	`status` enum('draft','ready','requires_oauth','requires_bridge','error') NOT NULL DEFAULT 'draft',
	`lastError` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `aiProviderConfigs_id` PRIMARY KEY(`id`)
);
