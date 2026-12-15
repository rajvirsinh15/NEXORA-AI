/**
 * ============================================================
 * NEXORA AI - EDA ROUTES
 * ============================================================
 *
 * EDA retrieval endpoints.
 *
 * ============================================================
 */

const router = require("express").Router();

const verifyToken =
    require("../middleware/verifyToken");

const {
    getEDA,
    getEDAByAnalysis,
} = require("../controllers/edaController");


// ============================================================
// GET EDA BY ANALYSIS
// ============================================================
//
// GET /api/eda/analysis/:analysisId
//
// Example:
//
// GET /api/eda/analysis/3
//
// ============================================================

router.get(
    "/analysis/:analysisId",
    verifyToken,
    getEDAByAnalysis
);


// ============================================================
// GET EDA BY DATASET
// ============================================================
//
// GET /api/eda/:datasetId
//
// Example:
//
// GET /api/eda/10
//
// ============================================================

router.get(
    "/:datasetId",
    verifyToken,
    getEDA
);


module.exports = router;