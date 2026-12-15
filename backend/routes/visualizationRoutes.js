const router = require("express").Router();

const verifyToken =
    require("../middleware/verifyToken");

const {
    getVisualizationInfo,
    queryVisualization,
    generateVisualization,
} =
    require("../controllers/visualizationController");


// =====================================================
// GET VISUALIZATION INFORMATION
// =====================================================
//
// Returns:
// - Dataset information
// - Available columns
// - Numeric columns
// - Categorical columns
// - Supported chart types
// - Supported aggregations
//
// Example:
//
// GET /api/visualization/4
//
// Authorization:
//
// Bearer <JWT_TOKEN>
//
// =====================================================

router.get(
    "/:id",
    verifyToken,
    getVisualizationInfo
);


// =====================================================
// QUERY VISUALIZATION DATA
// =====================================================
//
// Creates chart-ready aggregated data.
//
// Supports:
//
// - Bar charts
// - Line charts
// - Histogram
// - Scatter plot
//
// Aggregations:
//
// - count
// - sum
// - average
// - minimum
// - maximum
//
// Supports:
//
// - GROUP BY
// - FILTER
// - TOP N
//
// Example:
//
// POST /api/visualization/4/query
//
// Body:
//
// {
//     "chartType": "bar",
//     "xColumn": "department",
//     "yColumn": "salary",
//     "aggregation": "average",
//     "topN": 10
// }
//
// =====================================================

router.post(
    "/:id/query",
    verifyToken,
    queryVisualization
);


// =====================================================
// GENERATE VISUALIZATION
// =====================================================
//
// Alias for the visualization query engine.
//
// Example:
//
// POST /api/visualization/4/generate
//
// Body:
//
// {
//     "chartType": "bar",
//     "xColumn": "department",
//     "yColumn": "salary",
//     "aggregation": "average"
// }
//
// =====================================================

router.post(
    "/:id/generate",
    verifyToken,
    generateVisualization
);


// =====================================================
// EXPORT
// =====================================================

module.exports = router;