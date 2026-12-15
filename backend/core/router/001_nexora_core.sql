USE nexora_ai;

-- ============================================================
-- NEXORA AI
-- STEP 1 - ANALYSIS FOUNDATION
--
-- IMPORTANT:
-- This migration EXTENDS the existing database.
-- It does NOT replace or delete existing tables.
-- ============================================================


-- ============================================================
-- 1. ANALYSES
-- ============================================================
--
-- User-facing name:
--
--     + New Analysis
--
-- Internal entity:
--
--     analysis_id
--
-- An analysis/workspace groups datasets and all future work:
--
--     Dataset
--     EDA
--     ML
--     Predictions
--     RAG
--     AI
--     Code
--     Experiments
--     Reports
--
-- ============================================================

CREATE TABLE IF NOT EXISTS analyses (

    id INT NOT NULL AUTO_INCREMENT,

    user_id INT NOT NULL,

    name VARCHAR(255) NOT NULL,

    description TEXT NULL,

    status VARCHAR(50)
        NOT NULL DEFAULT 'created',

    current_stage VARCHAR(100)
        NOT NULL DEFAULT 'created',

    selected_goal VARCHAR(100) NULL,

    detected_task VARCHAR(100) NULL,

    target_column VARCHAR(255) NULL,

    metadata JSON NULL,

    created_at TIMESTAMP
        DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP
        DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (id),

    INDEX idx_analyses_user_id (user_id),

    INDEX idx_analyses_status (status),

    INDEX idx_analyses_stage (current_stage),

    INDEX idx_analyses_created_at (created_at),

    CONSTRAINT fk_analyses_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;


-- ============================================================
-- 2. CONNECT EXISTING DATASETS TO ANALYSES
-- ============================================================
--
-- IMPORTANT:
-- datasets already exists.
--
-- We are ONLY adding analysis_id.
--
-- Existing datasets remain untouched.
--
-- ============================================================

ALTER TABLE datasets
ADD COLUMN analysis_id INT NULL
AFTER user_id;


-- ============================================================
-- INDEX FOR DATASET → ANALYSIS
-- ============================================================

ALTER TABLE datasets
ADD INDEX idx_datasets_analysis_id
    (analysis_id);


-- ============================================================
-- FOREIGN KEY
-- ============================================================

ALTER TABLE datasets
ADD CONSTRAINT fk_datasets_analysis
    FOREIGN KEY (analysis_id)
    REFERENCES analyses(id)
    ON DELETE SET NULL;


-- ============================================================
-- 3. ACTIVITY LOG
-- ============================================================
--
-- This becomes the foundation for:
--
--     Activity page
--     Show My Work
--     Reports
--     Audit history
--     AI context
--
-- ============================================================

CREATE TABLE IF NOT EXISTS activities (

    id INT NOT NULL AUTO_INCREMENT,

    user_id INT NOT NULL,

    analysis_id INT NULL,

    dataset_id INT NULL,

    activity_type VARCHAR(100) NOT NULL,

    title VARCHAR(255) NOT NULL,

    description TEXT NULL,

    metadata JSON NULL,

    created_at TIMESTAMP
        DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),

    INDEX idx_activities_user_id
        (user_id),

    INDEX idx_activities_analysis_id
        (analysis_id),

    INDEX idx_activities_dataset_id
        (dataset_id),

    INDEX idx_activities_type
        (activity_type),

    INDEX idx_activities_created_at
        (created_at),

    CONSTRAINT fk_activities_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_activities_analysis
        FOREIGN KEY (analysis_id)
        REFERENCES analyses(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_activities_dataset
        FOREIGN KEY (dataset_id)
        REFERENCES datasets(id)
        ON DELETE CASCADE

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;


-- ============================================================
-- 4. VERIFY
-- ============================================================

SHOW TABLES;

DESCRIBE analyses;

DESCRIBE datasets;

DESCRIBE activities;