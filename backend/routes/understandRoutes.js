/**
 * ============================================================
 * NEXORA AI - UNDERSTAND ROUTES
 * ============================================================
 */

const router = require("express").Router();

const verifyToken =
    require("../middleware/verifyToken");

const {
    understandDataset,
} = require("../controllers/understandController");


// ============================================================
// UNDERSTAND DATASET
// ============================================================
//
// POST /api/understand/:analysisId
//
// Example:
// POST /api/understand/2
//
// ============================================================

router.post(
    "/:analysisId",
    verifyToken,
    understandDataset
);


// ============================================================
// EXPORT
// ============================================================

module.exports = router;