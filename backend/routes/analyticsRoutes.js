const router = require("express").Router();

const verifyToken =
    require("../middleware/verifyToken");

const {
    getAnalytics,
    generateAnalytics,
} =
    require("../controllers/analyticsController");

// =====================================================
// GET ANALYTICS / EDA
// =====================================================

router.get(
    "/:id",
    verifyToken,
    getAnalytics
);

// =====================================================
// GENERATE ANALYTICS
// =====================================================

router.post(
    "/:id/generate",
    verifyToken,
    generateAnalytics
);

module.exports = router;