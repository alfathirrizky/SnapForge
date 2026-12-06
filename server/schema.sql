CREATE DATABASE IF NOT EXISTS `photobooth_mvp`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `photobooth_mvp`;

CREATE TABLE IF NOT EXISTS `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(100) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('creator', 'super_admin') NOT NULL DEFAULT 'creator',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `google_drive_tokens` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `google_email` VARCHAR(191) NULL,
  `access_token` TEXT NULL,
  `refresh_token` TEXT NULL,
  `expiry_date` BIGINT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_gdrive_user_id` (`user_id`),
  CONSTRAINT `fk_gdrive_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `events` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `event_id` VARCHAR(32) NOT NULL,
  `owner_id` INT UNSIGNED NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `slug` VARCHAR(120) NOT NULL,
  `status` ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
  `schedule` JSON NOT NULL,
  `theme_config` JSON NOT NULL,
  `frames` JSON NOT NULL,
  `drive_config` JSON NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_events_event_id` (`event_id`),
  UNIQUE KEY `uk_events_slug` (`slug`),
  KEY `idx_events_owner_id` (`owner_id`),
  CONSTRAINT `fk_events_owner` FOREIGN KEY (`owner_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `photo_sessions` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `photo_id` VARCHAR(32) NOT NULL,
  `event_ref_id` INT UNSIGNED NOT NULL,
  `event_id` VARCHAR(32) NOT NULL,
  `frame_id` VARCHAR(64) NOT NULL DEFAULT '',
  `rendered_url` VARCHAR(512) NOT NULL,
  `raw_urls` JSON NOT NULL,
  `drive_status` ENUM('disabled', 'pending', 'synced', 'failed') NOT NULL DEFAULT 'disabled',
  `drive_folder_id` VARCHAR(128) NULL,
  `drive_folder_url` VARCHAR(512) NULL,
  `drive_file_id` VARCHAR(128) NULL,
  `drive_file_url` VARCHAR(512) NULL,
  `drive_error` TEXT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_photo_sessions_photo_id` (`photo_id`),
  KEY `idx_photo_sessions_event_id` (`event_id`),
  KEY `idx_photo_sessions_event_ref_id` (`event_ref_id`),
  CONSTRAINT `fk_photo_sessions_event` FOREIGN KEY (`event_ref_id`) REFERENCES `events` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
