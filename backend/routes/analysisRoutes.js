const router = require("express").Router();

const verifyToken =
    require("../middleware/verifyToken");

const {
    analyzeDataset,
} = require("../controllers/analysisController");

// =====================================================
// ANALYZE DATASET
// =====================================================

router.post(
    "/:id/analyze",
    verifyToken,
    analyzeDataset
);

module.exports = router;