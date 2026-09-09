const express = require("express");

const router = express.Router();

const {
    askNexora,
    understandDataset,
    runTool
} = require("../controllers/aiController");

const verifyToken = require("../middleware/verifyToken");

// =====================================================
// ASK NEXORA AI
// POST /api/ai/ask/:id
// =====================================================

router.post(
    "/ask/:id",
    verifyToken,
    askNexora
);


// =====================================================
// UNDERSTAND DATASET
// GET /api/ai/understand/:id
// =====================================================

router.get(
    "/understand/:id",
    verifyToken,
    understandDataset
);


// =====================================================
// DIRECT TOOL TEST
// POST /api/ai/tool/:id
// =====================================================

router.post(
    "/tool/:id",
    verifyToken,
    runTool
);


// =====================================================
// EXPORT
// =====================================================

module.exports = router;