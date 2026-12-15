const express = require("express");
const router = express.Router();

// Authentication middleware
const verifyToken = require("../middleware/verifyToken");

// PDF report controller
const reportController = require("../controllers/reportController");

// =====================================================
// PDF REPORT ROUTES
// =====================================================

// GET /api/reports/dataset/:datasetId/pdf
// Generates and downloads a PDF report for the authenticated user.

router.get(
    "/dataset/:datasetId/pdf",
    verifyToken,
    reportController.generateDatasetPDF
);

// =====================================================
// EXPORT ROUTER
// =====================================================

module.exports = router;