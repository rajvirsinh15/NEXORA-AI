
const router = require("express").Router();
const verifyToken = require("../middleware/verifyToken");

const {
    runStatisticalTest,
    getStatisticalDatasetInfo,
    getStatisticalColumnValues,
    runDatasetCorrelation,
    runDatasetIndependentTTest,
    runDatasetPairedTTest,
    runDatasetOneWayANOVA,
} = require("../controllers/statisticalTestsController");

const {
    runDatasetNormalityTest,
} = require("../controllers/datasetNormalityController");

const {
    runDatasetLeveneTest,
} = require("../controllers/datasetLeveneController");

const {
    runDatasetTukeyHSD,
} = require("../controllers/datasetTukeyController");

const {
    runDatasetMannWhitney,
} = require("../controllers/datasetMannWhitneyController");

const {
    runDatasetKruskalWallis,
} = require("../controllers/datasetKruskalController");

const {
    runDatasetWilcoxon,
} = require("../controllers/datasetWilcoxonController");

const {
    runDatasetChiSquare,
} = require("../controllers/datasetChiSquareController");

// General statistical tests
router.post("/tests", verifyToken, runStatisticalTest);

// Dataset metadata and column values
router.get(
    "/datasets/:datasetId",
    verifyToken,
    getStatisticalDatasetInfo
);

router.get(
    "/datasets/:datasetId/columns/:columnName/values",
    verifyToken,
    getStatisticalColumnValues
);

// Parametric tests
router.post(
    "/datasets/:datasetId/correlation",
    verifyToken,
    runDatasetCorrelation
);

router.post(
    "/datasets/:datasetId/independent-t-test",
    verifyToken,
    runDatasetIndependentTTest
);

router.post(
    "/datasets/:datasetId/paired-t-test",
    verifyToken,
    runDatasetPairedTTest
);

router.post(
    "/datasets/:datasetId/one-way-anova",
    verifyToken,
    runDatasetOneWayANOVA
);

// Assumption and post-hoc tests
router.post(
    "/datasets/:datasetId/normality",
    verifyToken,
    runDatasetNormalityTest
);

router.post(
    "/datasets/:datasetId/levene",
    verifyToken,
    runDatasetLeveneTest
);

router.post(
    "/datasets/:datasetId/tukey-hsd",
    verifyToken,
    runDatasetTukeyHSD
);

// Non-parametric tests
router.post(
    "/datasets/:datasetId/mann-whitney",
    verifyToken,
    runDatasetMannWhitney
);

router.post(
    "/datasets/:datasetId/kruskal-wallis",
    verifyToken,
    runDatasetKruskalWallis
);

router.post(
    "/datasets/:datasetId/wilcoxon",
    verifyToken,
    runDatasetWilcoxon
);

// Categorical association test
router.post(
    "/datasets/:datasetId/chi-square",
    verifyToken,
    runDatasetChiSquare
);

module.exports = router;
