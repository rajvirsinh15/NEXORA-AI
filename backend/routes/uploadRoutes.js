const router = require("express").Router();

const verifyToken =
    require("../middleware/verifyToken");

const upload =
    require("../middleware/uploadMiddleware");

const {
    uploadDataset,
    getDatasets,
    getDataset,
    getDatasetPreview,
    deleteDataset,
} = require("../controllers/uploadController");

// =====================================================
// GET USER DATASETS
// =====================================================

router.get(
    "/datasets",
    verifyToken,
    getDatasets
);

// =====================================================
// GET SINGLE DATASET
// =====================================================

router.get(
    "/datasets/:id",
    verifyToken,
    getDataset
);

// =====================================================
// GET DATASET PREVIEW
// =====================================================

router.get(
    "/datasets/:id/preview",
    verifyToken,
    getDatasetPreview
);

// =====================================================
// UPLOAD DATASET
// =====================================================
//
// Final endpoint:
//
// POST /api/upload/dataset
//
// Supports:
// - CSV
// - JSON
// - DOCX
//
// Multipart fields:
// - file
// - analysis_id (optional)
//
// =====================================================

router.post(
    "/dataset",
    verifyToken,
    upload.single("file"),
    uploadDataset
);

// =====================================================
// DELETE DATASET
// =====================================================

router.delete(
    "/datasets/:id",
    verifyToken,
    deleteDataset
);

module.exports = router;