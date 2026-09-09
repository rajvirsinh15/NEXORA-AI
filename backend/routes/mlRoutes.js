const express = require("express");
console.log("🔥 mlRoutes.js LOADED");
const router = express.Router();

const verifyToken = require("../middleware/verifyToken");

const {
    trainModel,
    predict,
    status,
} = require("../controllers/mlController");

/*
=====================================================
NEXORA AI - MACHINE LEARNING ROUTES
=====================================================

Base URL:

/api/ml

Endpoints:

POST /api/ml/train/:id
POST /api/ml/predict/:id
GET  /api/ml/status/:id

=====================================================
*/


/*
=====================================================
TRAIN MODEL
=====================================================
*/

router.post(
    "/train/:id",
    verifyToken,
    trainModel
);


/*
=====================================================
MAKE PREDICTION
=====================================================
*/

router.post(
    "/predict/:id",
    verifyToken,
    predict
);


/*
=====================================================
MODEL STATUS
=====================================================
*/

router.get(
    "/status/:id",
    verifyToken,
    status
);


/*
=====================================================
EXPORT
=====================================================
*/

module.exports = router;