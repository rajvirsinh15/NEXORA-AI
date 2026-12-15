const router =
    require("express").Router();

const verifyToken =
    require("../middleware/verifyToken");

const {
    analyzeDataset,
} = require("../controllers/analysisController");

const {
    createAnalysis,
    getAnalyses,
    getAnalysis,
    updateAnalysisStage,
    deleteAnalysis,
} = require(
    "../controllers/analysisFoundationController"
);

// =====================================================
// ANALYSIS FOUNDATION
// =====================================================

// Create a new analysis
router.post(
    "/",
    verifyToken,
    createAnalysis
);

// Get all analyses for logged-in user
router.get(
    "/",
    verifyToken,
    getAnalyses
);

// =====================================================
// SINGLE ANALYSIS
// =====================================================

// Get one analysis
router.get(
    "/:id",
    verifyToken,
    getAnalysis
);

// Update analysis stage/configuration
router.patch(
    "/:id",
    verifyToken,
    updateAnalysisStage
);

// Delete analysis
router.delete(
    "/:id",
    verifyToken,
    deleteAnalysis
);

// =====================================================
// EXISTING DATASET ANALYSIS
// =====================================================

// IMPORTANT:
// This existing endpoint continues to use
// dataset ID, not analysis ID.
//
// Existing frontend behavior is preserved.

router.post(
    "/:id/analyze",
    verifyToken,
    analyzeDataset
);

module.exports = router;