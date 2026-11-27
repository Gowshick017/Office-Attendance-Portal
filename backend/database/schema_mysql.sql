-- =========================================================================
-- TRIVIK TECHNOLOGIES - ATTENDFLOW AI
-- Authoritative MySQL Database Schema (Optimized for MySQL 8.0 & MySQL Workbench)
-- Database / Schema: attendance_flow
-- =========================================================================

CREATE DATABASE IF NOT EXISTS `attendance_flow`
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE `attendance_flow`;

SET FOREIGN_KEY_CHECKS = 0;
SET SQL_MODE = 'NO_AUTO_VALUE_ON_ZERO';

-- -------------------------------------------------------------------------
-- 1. DEPARTMENTS TABLE
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `departments` (
    `id` VARCHAR(64) NOT NULL,
    `name` VARCHAR(128) NOT NULL,
    `code` VARCHAR(32) NOT NULL,
    `description` TEXT,
    `created_at` VARCHAR(64) DEFAULT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_dept_name` (`name`),
    UNIQUE KEY `uq_dept_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 2. POSITIONS (DESIGNATIONS) TABLE
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `positions` (
    `id` VARCHAR(64) NOT NULL,
    `title` VARCHAR(128) NOT NULL,
    `department_id` VARCHAR(64) NOT NULL,
    `level` INT NOT NULL DEFAULT 1,
    `created_at` VARCHAR(64) DEFAULT NULL,
    PRIMARY KEY (`id`),
    KEY `idx_positions_dept` (`department_id`),
    CONSTRAINT `fk_positions_department` FOREIGN KEY (`department_id`) REFERENCES `departments` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 3. USERS (EMPLOYEES & ADMINISTRATORS) TABLE
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `users` (
    `id` VARCHAR(64) NOT NULL,
    `employee_id` VARCHAR(64) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `department_id` VARCHAR(64) DEFAULT NULL,
    `position_id` VARCHAR(64) DEFAULT NULL,
    `department_name` VARCHAR(128) NOT NULL,
    `position_title` VARCHAR(128) NOT NULL,
    `role` VARCHAR(32) NOT NULL DEFAULT 'EMPLOYEE',
    `avatar` LONGTEXT,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_at` VARCHAR(64) DEFAULT NULL,
    `updated_at` VARCHAR(64) DEFAULT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_users_employee_id` (`employee_id`),
    UNIQUE KEY `uq_users_email` (`email`),
    KEY `idx_users_dept_id` (`department_id`),
    KEY `idx_users_pos_id` (`position_id`),
    KEY `idx_users_dept_name` (`department_name`),
    CONSTRAINT `fk_users_department` FOREIGN KEY (`department_id`) REFERENCES `departments` (`id`) ON DELETE SET NULL,
    CONSTRAINT `fk_users_position` FOREIGN KEY (`position_id`) REFERENCES `positions` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 4. FACE BIOMETRICS TABLE (ArcFace 512-D / 128-D Biometric Embeddings)
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `face_biometrics` (
    `id` VARCHAR(64) NOT NULL,
    `user_id` VARCHAR(64) NOT NULL,
    `employee_id` VARCHAR(64) NOT NULL,
    `embedding` LONGTEXT NOT NULL,
    `embedding_dimension` INT NOT NULL DEFAULT 512,
    `face_snapshot` LONGTEXT,
    `confidence_baseline` DOUBLE NOT NULL DEFAULT 0.95,
    `is_primary` TINYINT(1) NOT NULL DEFAULT 1,
    `enrolled_at` VARCHAR(64) DEFAULT NULL,
    `updated_at` VARCHAR(64) DEFAULT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_face_user_primary` (`user_id`, `is_primary`),
    KEY `idx_face_emp_id` (`employee_id`),
    CONSTRAINT `fk_face_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 5. AUTHORIZED OFFICE LOCATIONS & GEOFENCE CONFIGURATION TABLE
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `office_locations` (
    `id` VARCHAR(64) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `address` TEXT NOT NULL,
    `latitude` DOUBLE NOT NULL,
    `longitude` DOUBLE NOT NULL,
    `radius_meters` DOUBLE NOT NULL DEFAULT 200.0,
    `is_authorized` TINYINT(1) NOT NULL DEFAULT 1,
    `is_primary` TINYINT(1) NOT NULL DEFAULT 1,
    `created_at` VARCHAR(64) DEFAULT NULL,
    `updated_at` VARCHAR(64) DEFAULT NULL,
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 6. ATTENDANCE RECORDS TABLE (Daily Clock-Ins & Biometric Verifications)
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `attendance_records` (
    `id` VARCHAR(64) NOT NULL,
    `user_id` VARCHAR(64) NOT NULL,
    `employee_id` VARCHAR(64) NOT NULL,
    `employee_name` VARCHAR(255) NOT NULL,
    `employee_email` VARCHAR(191) NOT NULL,
    `date` VARCHAR(20) NOT NULL,
    `display_date` VARCHAR(50) NOT NULL,
    `short_date` VARCHAR(20) NOT NULL,
    `check_in_time` VARCHAR(50) NOT NULL,
    `check_out_time` VARCHAR(50) DEFAULT NULL,
    `check_in_timestamp` BIGINT NOT NULL,
    `check_out_timestamp` BIGINT DEFAULT NULL,
    `gross_hours` VARCHAR(50) NOT NULL DEFAULT '0h 0m',
    `net_hours` VARCHAR(50) NOT NULL DEFAULT '0h 0m',
    `status` VARCHAR(50) NOT NULL DEFAULT 'On-Time',
    `work_location` VARCHAR(50) NOT NULL DEFAULT 'LOCATION_UNAVAILABLE',
    `latitude` DOUBLE DEFAULT NULL,
    `longitude` DOUBLE DEFAULT NULL,
    `location_accuracy` DOUBLE DEFAULT NULL,
    `distance_from_office_meters` DOUBLE DEFAULT NULL,
    `geofence_status` VARCHAR(50) NOT NULL DEFAULT 'UNAVAILABLE',
    `office_address` TEXT,
    `office_latitude` DOUBLE DEFAULT 13.03754,
    `office_longitude` DOUBLE DEFAULT 77.53582,
    `geofence_radius_meters` DOUBLE DEFAULT 200.0,
    `marked_by` VARCHAR(255) NOT NULL DEFAULT 'Autonomous Laptop Startup Face Recognition Engine',
    `verification_token` VARCHAR(191) NOT NULL,
    `audit_remarks` TEXT,
    `confidence_score` DOUBLE DEFAULT 95.0,
    `anti_spoofing_passed` TINYINT(1) NOT NULL DEFAULT 1,
    `source` VARCHAR(50) NOT NULL DEFAULT 'laptop_startup',
    `created_at` VARCHAR(64) DEFAULT NULL,
    `updated_at` VARCHAR(64) DEFAULT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_attendance_user_date` (`user_id`, `date`),
    UNIQUE KEY `uq_attendance_emp_date` (`employee_id`, `date`),
    UNIQUE KEY `uq_attendance_email_date` (`employee_email`, `date`),
    UNIQUE KEY `uq_attendance_token` (`verification_token`),
    KEY `idx_attendance_date` (`date`),
    KEY `idx_attendance_status` (`status`),
    KEY `idx_attendance_work_location` (`work_location`),
    KEY `idx_attendance_geofence_status` (`geofence_status`),
    CONSTRAINT `fk_attendance_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 7. SEPARATE WORK FROM OFFICE (WFO) ATTENDANCE RECORDS TABLE
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `wfo_attendance_records` (
    `id` VARCHAR(64) NOT NULL,
    `attendance_id` VARCHAR(64) NOT NULL,
    `user_id` VARCHAR(64) NOT NULL,
    `employee_id` VARCHAR(64) NOT NULL,
    `employee_name` VARCHAR(255) NOT NULL,
    `employee_email` VARCHAR(191) NOT NULL,
    `date` VARCHAR(20) NOT NULL,
    `check_in_time` VARCHAR(50) NOT NULL,
    `latitude` DOUBLE NOT NULL,
    `longitude` DOUBLE NOT NULL,
    `location_accuracy` DOUBLE DEFAULT NULL,
    `distance_from_office_meters` DOUBLE NOT NULL,
    `office_address` TEXT NOT NULL,
    `office_latitude` DOUBLE NOT NULL,
    `office_longitude` DOUBLE NOT NULL,
    `geofence_radius_meters` DOUBLE NOT NULL,
    `verification_token` VARCHAR(191) NOT NULL,
    `created_at` VARCHAR(64) DEFAULT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_wfo_user_date` (`user_id`, `date`),
    KEY `idx_wfo_attendance_id` (`attendance_id`),
    KEY `idx_wfo_date` (`date`),
    CONSTRAINT `fk_wfo_attendance` FOREIGN KEY (`attendance_id`) REFERENCES `attendance_records` (`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_wfo_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 8. SEPARATE WORK FROM HOME (WFH) ATTENDANCE RECORDS TABLE
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `wfh_attendance_records` (
    `id` VARCHAR(64) NOT NULL,
    `attendance_id` VARCHAR(64) NOT NULL,
    `user_id` VARCHAR(64) NOT NULL,
    `employee_id` VARCHAR(64) NOT NULL,
    `employee_name` VARCHAR(255) NOT NULL,
    `employee_email` VARCHAR(191) NOT NULL,
    `date` VARCHAR(20) NOT NULL,
    `check_in_time` VARCHAR(50) NOT NULL,
    `latitude` DOUBLE DEFAULT NULL,
    `longitude` DOUBLE DEFAULT NULL,
    `location_accuracy` DOUBLE DEFAULT NULL,
    `distance_from_office_meters` DOUBLE DEFAULT NULL,
    `office_address` TEXT NOT NULL,
    `office_latitude` DOUBLE NOT NULL,
    `office_longitude` DOUBLE NOT NULL,
    `geofence_radius_meters` DOUBLE NOT NULL,
    `verification_token` VARCHAR(191) NOT NULL,
    `created_at` VARCHAR(64) DEFAULT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_wfh_user_date` (`user_id`, `date`),
    KEY `idx_wfh_attendance_id` (`attendance_id`),
    KEY `idx_wfh_date` (`date`),
    CONSTRAINT `fk_wfh_attendance` FOREIGN KEY (`attendance_id`) REFERENCES `attendance_records` (`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_wfh_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 9. LEAVE CATEGORIES TABLE
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `leave_categories` (
    `id` VARCHAR(64) NOT NULL,
    `code` VARCHAR(32) NOT NULL,
    `name` VARCHAR(128) NOT NULL,
    `default_days_per_year` INT NOT NULL DEFAULT 12,
    `requires_approval` TINYINT(1) NOT NULL DEFAULT 1,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_leave_cat_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 10. LEAVE BALANCES TABLE
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `leave_balances` (
    `id` VARCHAR(64) NOT NULL,
    `user_id` VARCHAR(64) NOT NULL,
    `year` INT NOT NULL,
    `category_code` VARCHAR(32) NOT NULL,
    `allocated_days` DOUBLE NOT NULL DEFAULT 12.0,
    `used_days` DOUBLE NOT NULL DEFAULT 0.0,
    `pending_days` DOUBLE NOT NULL DEFAULT 0.0,
    `remaining_days` DOUBLE GENERATED ALWAYS AS (`allocated_days` - `used_days`) VIRTUAL,
    `updated_at` VARCHAR(64) DEFAULT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_leave_balances_user_year_cat` (`user_id`, `year`, `category_code`),
    KEY `idx_leave_balances_user` (`user_id`),
    KEY `idx_leave_balances_cat` (`category_code`),
    CONSTRAINT `fk_leave_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_leave_category` FOREIGN KEY (`category_code`) REFERENCES `leave_categories` (`code`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 11. LEAVE REQUESTS TABLE
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `leave_requests` (
    `id` VARCHAR(64) NOT NULL,
    `user_id` VARCHAR(64) NOT NULL,
    `employee_id` VARCHAR(64) NOT NULL,
    `employee_name` VARCHAR(255) NOT NULL,
    `category_code` VARCHAR(32) NOT NULL,
    `leave_type_name` VARCHAR(128) NOT NULL,
    `start_date` VARCHAR(20) NOT NULL,
    `end_date` VARCHAR(20) NOT NULL,
    `total_days` DOUBLE NOT NULL DEFAULT 1.0,
    `reason` TEXT NOT NULL,
    `status` VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    `reviewer_id` VARCHAR(64) DEFAULT NULL,
    `reviewer_name` VARCHAR(255) DEFAULT 'Pending Review',
    `review_remarks` TEXT,
    `applied_at` VARCHAR(64) DEFAULT NULL,
    `reviewed_at` VARCHAR(64) DEFAULT NULL,
    PRIMARY KEY (`id`),
    KEY `idx_leave_requests_user` (`user_id`),
    KEY `idx_leave_requests_status` (`status`),
    KEY `idx_leave_requests_reviewer` (`reviewer_id`),
    CONSTRAINT `fk_leave_req_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_leave_req_cat` FOREIGN KEY (`category_code`) REFERENCES `leave_categories` (`code`),
    CONSTRAINT `fk_leave_req_reviewer` FOREIGN KEY (`reviewer_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 12. DEVICES (LAPTOP / HARDWARE CLIENT TERMINALS) TABLE
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `devices` (
    `id` VARCHAR(64) NOT NULL,
    `user_id` VARCHAR(64) DEFAULT NULL,
    `device_name` VARCHAR(255) NOT NULL,
    `hostname` VARCHAR(255) DEFAULT NULL,
    `os_platform` VARCHAR(64) DEFAULT 'Windows',
    `is_primary` TINYINT(1) NOT NULL DEFAULT 1,
    `last_biometric_auth_at` VARCHAR(64) DEFAULT NULL,
    `created_at` VARCHAR(64) DEFAULT NULL,
    PRIMARY KEY (`id`),
    KEY `idx_devices_user` (`user_id`),
    CONSTRAINT `fk_devices_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 13. AUDIT LOGS TABLE
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `audit_logs` (
    `id` VARCHAR(64) NOT NULL,
    `user_id` VARCHAR(64) DEFAULT NULL,
    `event_type` VARCHAR(128) NOT NULL,
    `severity` VARCHAR(32) NOT NULL DEFAULT 'INFO',
    `details` TEXT NOT NULL,
    `ip_address` VARCHAR(64) DEFAULT '127.0.0.1',
    `user_agent` VARCHAR(255) DEFAULT 'AttendFlow-Engine',
    `created_at` VARCHAR(64) DEFAULT NULL,
    PRIMARY KEY (`id`),
    KEY `idx_audit_logs_user` (`user_id`),
    KEY `idx_audit_logs_event` (`event_type`),
    KEY `idx_audit_logs_created` (`created_at`),
    CONSTRAINT `fk_audit_logs_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 14. SYSTEM CONFIGURATION TABLE
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `system_config` (
    `key` VARCHAR(128) NOT NULL,
    `value` TEXT NOT NULL,
    `description` TEXT,
    `category` VARCHAR(64) DEFAULT 'general',
    `updated_at` VARCHAR(64) DEFAULT NULL,
    PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 15. REPORTING & ANALYTICS VIEWS
-- -------------------------------------------------------------------------
CREATE OR REPLACE VIEW `v_employee_directory` AS
SELECT 
    u.`id`,
    u.`employee_id`,
    u.`name`,
    u.`email`,
    u.`department_name`,
    u.`position_title`,
    u.`role`,
    u.`is_active`,
    u.`avatar`,
    u.`created_at`,
    CASE WHEN fb.`id` IS NOT NULL THEN 1 ELSE 0 END AS `has_face_enrolled`,
    fb.`enrolled_at` AS `face_enrolled_at`,
    fb.`confidence_baseline`
FROM `users` u
LEFT JOIN `face_biometrics` fb ON u.`id` = fb.`user_id` AND fb.`is_primary` = 1;

CREATE OR REPLACE VIEW `v_daily_attendance_summary` AS
SELECT 
    `date`,
    COUNT(`id`) AS `total_marked`,
    SUM(CASE WHEN `status` = 'On-Time' THEN 1 ELSE 0 END) AS `on_time_count`,
    SUM(CASE WHEN `status` = 'Late Arrival' THEN 1 ELSE 0 END) AS `late_arrival_count`,
    SUM(CASE WHEN `work_location` = 'WFO' THEN 1 ELSE 0 END) AS `wfo_count`,
    SUM(CASE WHEN `work_location` = 'WFH' THEN 1 ELSE 0 END) AS `wfh_count`,
    SUM(CASE WHEN `work_location` = 'LOCATION_UNAVAILABLE' THEN 1 ELSE 0 END) AS `location_unavailable_count`,
    SUM(CASE WHEN `check_out_time` IS NOT NULL THEN 1 ELSE 0 END) AS `checked_out_count`
FROM `attendance_records`
GROUP BY `date`;

CREATE OR REPLACE VIEW `v_wfo_attendance` AS
SELECT 
    ar.*,
    u.`department_name`,
    u.`position_title`
FROM `attendance_records` ar
LEFT JOIN `users` u ON ar.`user_id` = u.`id`
WHERE ar.`work_location` = 'WFO';

CREATE OR REPLACE VIEW `v_wfh_attendance` AS
SELECT 
    ar.*,
    u.`department_name`,
    u.`position_title`
FROM `attendance_records` ar
LEFT JOIN `users` u ON ar.`user_id` = u.`id`
WHERE ar.`work_location` = 'WFH';

CREATE OR REPLACE VIEW `employees` AS
SELECT 
    u.`id`,
    u.`employee_id`,
    u.`name` AS `username`,
    u.`email` AS `email_id`,
    u.`position_title` AS `position`,
    u.`department_name` AS `department`,
    u.`role`,
    u.`is_active`,
    u.`avatar` AS `image`,
    u.`created_at`
FROM `users` u;

SET FOREIGN_KEY_CHECKS = 1;
