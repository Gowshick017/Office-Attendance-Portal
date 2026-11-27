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


-- =========================================================================
-- INITIAL DATA SEED / MIGRATION FROM ATTENDFLOW SQLite DATABASE
-- =========================================================================

SET FOREIGN_KEY_CHECKS = 0;

-- Data for table `departments` (5 records)
INSERT INTO `departments` (`id`, `name`, `code`, `description`, `created_at`) VALUES
  ('dept_se', 'Software Engineering', 'SE', 'Software, AI, Web and Infrastructure engineering teams', '2026-11-11 10:22:08'),
  ('dept_hr', 'Human Resources', 'HR', 'People operations, talent acquisition, payroll, and culture', '2026-11-11 10:22:08'),
  ('dept_ops', 'Operations', 'OPS', 'Company operations, logistics, facilities, and administration', '2026-11-11 10:22:08'),
  ('dept_pd', 'Product & Design', 'PD', 'User research, UI/UX interface design, and product strategy', '2026-11-11 10:22:08'),
  ('dept_fin', 'Finance & Accounting', 'FIN', 'Corporate accounting, treasury, audits, and compliance', '2026-11-11 10:22:08')
ON DUPLICATE KEY UPDATE `id`=`id`;

-- Data for table `positions` (8 records)
INSERT INTO `positions` (`id`, `title`, `department_id`, `level`, `created_at`) VALUES
  ('pos_lead_se', 'Lead Software Engineer', 'dept_se', 4, '2026-11-11 10:22:08'),
  ('pos_sr_se', 'Senior Software Engineer', 'dept_se', 3, '2026-11-11 10:22:08'),
  ('pos_se', 'Software Engineer', 'dept_se', 2, '2026-11-11 10:22:08'),
  ('pos_assoc_se', 'Associate Software Engineer', 'dept_se', 1, '2026-11-11 10:22:08'),
  ('pos_vp_hr', 'VP of Operations & HR', 'dept_hr', 5, '2026-11-11 10:22:08'),
  ('pos_hr_mgr', 'HR Manager', 'dept_hr', 3, '2026-11-11 10:22:08'),
  ('pos_ops_mgr', 'Operations Manager', 'dept_ops', 3, '2026-11-11 10:22:08'),
  ('pos_lead_des', 'Lead Product Designer', 'dept_pd', 4, '2026-11-11 10:22:08')
ON DUPLICATE KEY UPDATE `id`=`id`;

-- Data for table `users` (3 records)
INSERT INTO `users` (`id`, `employee_id`, `name`, `email`, `password_hash`, `department_id`, `position_id`, `department_name`, `position_title`, `role`, `avatar`, `is_active`, `created_at`, `updated_at`) VALUES
  ('usr_admin', 'TT-0001', 'TRIVIK HR Admin', 'admin@triviktech.com', '6cf803bb97097f4cf8bfd0b043ce6da5:41ffc7e3fbe3f65e8d890cf282f6e9b46ec6ff95b9c5957bcfad3a5b6f3b060d4bca49b6d859ec1d24c088894101150c2688ec3011354cf7fc430c2c10b7a421', NULL, NULL, 'Human Resources', 'VP of Operations & HR', 'ADMIN', NULL, 1, '2026-11-15 00:00:00', '2026-11-15 00:00:00'),
  ('usr_gowshick', 'TT-7821', 'T S Gowshick', 'gowshick@triviktech.com', '55d143c7b8e5c5443fa7cb0a6231ee56:88e0bc08e7df5d4a9cf41d22e0e02d8d85f8cf49dc9768ae562723c21a4faae5610815a5fbc40d7ba59dcff1fa48529cb6ba0e44795fe17c8ea3d6f1dfc3330e', NULL, NULL, 'Software Engineering', 'Lead Software Engineer', 'EMPLOYEE', NULL, 1, '2026-11-15 00:00:00', '2026-11-15 00:00:00'),
  ('usr_mani', 'TT-4692', 'Mani Maran', 'mani@triviktech.com', '99e123c7b8e5c5443fa7cb0a6231ee56:88e0bc08e7df5d4a9cf41d22e0e02d8d85f8cf49dc9768ae562723c21a4faae5610815a5fbc40d7ba59dcff1fa48529cb6ba0e44795fe17c8ea3d6f1dfc3330e', NULL, NULL, 'Software Engineering', 'Software Engineer', 'EMPLOYEE', NULL, 1, '2026-11-15 00:00:00', '2026-11-15 00:00:00')
ON DUPLICATE KEY UPDATE `id`=`id`;

-- Data for table `office_locations` (1 records)
INSERT INTO `office_locations` (`id`, `name`, `address`, `latitude`, `longitude`, `radius_meters`, `is_authorized`, `is_primary`, `created_at`, `updated_at`) VALUES
  ('office_brigade_rubix', 'Brigade Rubix - Corporate Office', '602, Block C, 6th Floor, Brigade Rubix, HMT Main Road, Bengaluru – 560 013, India', 13.03754, 77.53582, 200.0, 1, 1, '2026-11-12 14:14:11', '2026-11-12 14:14:11')
ON DUPLICATE KEY UPDATE `id`=`id`;

-- Data for table `leave_categories` (4 records)
INSERT INTO `leave_categories` (`id`, `code`, `name`, `default_days_per_year`, `requires_approval`) VALUES
  ('cat_casual', 'CASUAL', 'Casual Leave', 12, 1),
  ('cat_sick', 'SICK', 'Sick Leave', 10, 1),
  ('cat_paid', 'PAID', 'Paid Leave', 15, 1),
  ('cat_unpaid', 'UNPAID', 'Unpaid Leave', 0, 1)
ON DUPLICATE KEY UPDATE `id`=`id`;

-- Data for table `leave_balances` (12 records)
INSERT INTO `leave_balances` (`id`, `user_id`, `year`, `category_code`, `allocated_days`, `used_days`, `pending_days`, `updated_at`) VALUES
  ('bal_usr_admin_2026_CASUAL', 'usr_admin', 2026, 'CASUAL', 12.0, 0.0, 0.0, '2026-11-15 10:49:15'),
  ('bal_usr_admin_2026_SICK', 'usr_admin', 2026, 'SICK', 10.0, 0.0, 0.0, '2026-11-15 10:49:15'),
  ('bal_usr_admin_2026_PAID', 'usr_admin', 2026, 'PAID', 15.0, 0.0, 0.0, '2026-11-15 10:49:15'),
  ('bal_usr_admin_2026_UNPAID', 'usr_admin', 2026, 'UNPAID', 30.0, 0.0, 0.0, '2026-11-15 10:49:15'),
  ('bal_usr_gowshick_2026_CASUAL', 'usr_gowshick', 2026, 'CASUAL', 12.0, 0.0, 0.0, '2026-11-15 10:49:15'),
  ('bal_usr_gowshick_2026_SICK', 'usr_gowshick', 2026, 'SICK', 10.0, 0.0, 0.0, '2026-11-15 10:49:15'),
  ('bal_usr_gowshick_2026_PAID', 'usr_gowshick', 2026, 'PAID', 15.0, 0.0, 0.0, '2026-11-15 10:49:15'),
  ('bal_usr_gowshick_2026_UNPAID', 'usr_gowshick', 2026, 'UNPAID', 30.0, 0.0, 0.0, '2026-11-15 10:49:15'),
  ('bal_usr_mani_2026_CASUAL', 'usr_mani', 2026, 'CASUAL', 12.0, 0.0, 0.0, '2026-11-15 10:49:15'),
  ('bal_usr_mani_2026_SICK', 'usr_mani', 2026, 'SICK', 10.0, 0.0, 0.0, '2026-11-15 10:49:15'),
  ('bal_usr_mani_2026_PAID', 'usr_mani', 2026, 'PAID', 15.0, 0.0, 0.0, '2026-11-15 10:49:15'),
  ('bal_usr_mani_2026_UNPAID', 'usr_mani', 2026, 'UNPAID', 30.0, 0.0, 0.0, '2026-11-15 10:49:15')
ON DUPLICATE KEY UPDATE `id`=`id`;

-- Data for table `devices` (1 records)
INSERT INTO `devices` (`id`, `user_id`, `device_name`, `hostname`, `os_platform`, `is_primary`, `last_biometric_auth_at`, `created_at`) VALUES
  ('dev_laptop_gowshick', 'usr_gowshick', 'Primary Workstation', 'TRIVIK-LAPTOP', 'Windows 11 x64', 1, '2026-11-12 14:14:11', '2026-11-12 14:14:11')
ON DUPLICATE KEY UPDATE `id`=`id`;

-- Data for table `system_config` (13 records)
INSERT INTO `system_config` (`key`, `value`, `description`, `category`, `updated_at`) VALUES
  ('camera_mode', 'silent', 'Default biometric camera capture mode (silent background or interactive hud)', 'camera', '2026-11-12 14:14:11'),
  ('grace_period_time', '09:30:00', 'Arrival threshold time; arrivals after this are flagged as Late Arrival', 'attendance', '2026-11-12 14:14:11'),
  ('liveness_threshold', '0.65', 'Minimum anti-spoofing micro-motion and eye dynamics score', 'biometrics', '2026-11-12 14:14:11'),
  ('liveness_frames_required', '6', 'Consecutive liveness frames before biometric vector calculation', 'biometrics', '2026-11-12 14:14:11'),
  ('primary_device_owner', 'gowshick@triviktech.com', 'Default owner email for autonomous laptop startup', 'device', '2026-11-12 14:14:11'),
  ('desktop_toast_enabled', 'true', 'Display sleek floating desktop notifications upon clock-in', 'notifications', '2026-11-12 14:14:11'),
  ('sound_chime_enabled', 'true', 'Play audible confirmation chime on clock-in', 'notifications', '2026-11-12 14:14:11'),
  ('office_name', 'Brigade Rubix - Corporate Office', 'Official corporate office name', 'geofencing', '2026-11-12 14:14:11'),
  ('office_address', '602, Block C, 6th Floor, Brigade Rubix, HMT Main Road, Bengaluru – 560 013, India', 'Official authorized office physical address', 'geofencing', '2026-11-12 14:14:11'),
  ('office_latitude', '13.03754', 'Official authorized office latitude', 'geofencing', '2026-11-12 14:14:11'),
  ('office_longitude', '77.53582', 'Official authorized office longitude', 'geofencing', '2026-11-12 14:14:11'),
  ('geofence_radius_meters', '200', 'Geofence boundary radius around office in meters', 'geofencing', '2026-11-12 14:14:11'),
  ('geofence_enabled', 'true', 'Enforce strict GPS geofence work location classification', 'geofencing', '2026-11-12 14:14:11')
ON DUPLICATE KEY UPDATE `key`=`key`;

SET FOREIGN_KEY_CHECKS = 1;

-- =========================================================================
-- MIGRATION COMPLETE: 47 TOTAL ROWS EXPORTED TO attendance_flow
-- =========================================================================
