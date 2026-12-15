const express = require("express");
const router = express.Router();

const verifyToken = require("../middleware/verifyToken");

const {
    getPreprocessingInfo,
    preprocessDataset,
    getProcessedDataset,
} = require("../controllers/preprocessingController");

const {
    transformDataset,
} = require("../controllers/datasetTransformationController");

const {
    engineerFeatures,
} = require("../controllers/featureEngineeringController");

const {
    getDatasetVersions,
} = require("../controllers/datasetVersionController");

// =====================================================
// NEXORA AI - PREPROCESSING ROUTES
// =====================================================

// Get preprocessing information
router.get(
    "/:id",
    verifyToken,
    getPreprocessingInfo
);

// Run dataset preprocessing
router.post(
    "/:id",
    verifyToken,
    preprocessDataset
);

// Get latest processed dataset
router.get(
    "/:id/processed",
    verifyToken,
    getProcessedDataset
);

// Transform numeric columns and encode categories
router.post(
    "/:id/transform",
    verifyToken,
    transformDataset
);

// Create engineered features
router.post(
    "/:id/features",
    verifyToken,
    engineerFeatures
);

// Get dataset version history
router.get(
    "/:id/versions",
    verifyToken,
    getDatasetVersions
);

module.exports = router;