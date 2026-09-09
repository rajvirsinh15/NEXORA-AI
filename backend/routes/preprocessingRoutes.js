const express = require("express");
const router = express.Router();

const verifyToken = require("../middleware/verifyToken");

const {
    getPreprocessingInfo,
    preprocessDataset,
    getProcessedDataset,
} = require("../controllers/preprocessingController");

// =====================================================
// NEXORA AI - PREPROCESSING ROUTES
// =====================================================
//
// Workflow:
//
// Dataset Upload
//      ↓
// Dataset Understanding / Analysis
//      ↓
// Preprocessing
//      ↓
// Analytics
//      ↓
// Visualization
//      ↓
// Machine Learning
//
// All preprocessing routes require authentication.
// =====================================================


// =====================================================
// GET PREPROCESSING INFORMATION
// =====================================================
//
// GET
// /api/preprocessing/:id
//
// Example:
// /api/preprocessing/4
//
// Returns:
//
// - Dataset information
// - Row count
// - Column count
// - Missing values
// - Duplicate rows
// - Column information
// - Detected column types
// - Outliers
//
// =====================================================

router.get(
    "/:id",
    verifyToken,
    getPreprocessingInfo
);


// =====================================================
// RUN PREPROCESSING
// =====================================================
//
// POST
// /api/preprocessing/:id
//
// Example:
// /api/preprocessing/4
//
// Body:
//
// {
//     "missingStrategy": "auto",
//     "removeDuplicates": true,
//     "normalizeText": true,
//     "detectOutliers": true,
//     "emptyColumnAction": "remove"
// }
//
// Supported missing strategies:
//
// - auto
// - none
// - remove_rows
// - mean
// - median
// - mode
//
// =====================================================

router.post(
    "/:id",
    verifyToken,
    preprocessDataset
);


// =====================================================
// GET PROCESSED / CLEANED DATASET
// =====================================================
//
// GET
// /api/preprocessing/:id/processed
//
// Example:
// /api/preprocessing/4/processed
//
// Returns:
//
// - Processed rows
// - Processed columns
// - Row count
// - Column count
// - Missing values
// - Duplicate rows
// - Column information
// - Complete processed data
//
// This endpoint reads the generated
// -processed.csv file.
//
// =====================================================

router.get(
    "/:id/processed",
    verifyToken,
    getProcessedDataset
);


// =====================================================
// EXPORT ROUTER
// =====================================================

module.exports = router;