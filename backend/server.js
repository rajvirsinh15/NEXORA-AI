const express = require("express");
const cors = require("cors");
require("dotenv").config();

require("./config/db");

// =====================================================
// ROUTES
// =====================================================

const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");

const uploadRoutes = require("./routes/uploadRoutes");
const analysisRoutes = require("./routes/analysisRoutes");
const preprocessingRoutes = require("./routes/preprocessingRoutes");
const analyticsRoutes = require("./routes/analyticsRoutes");
const visualizationRoutes = require("./routes/visualizationRoutes");

// =====================================================
// AI + MACHINE LEARNING ROUTES
// =====================================================

const aiRoutes = require("./routes/aiRoutes");
const mlRoutes = require("./routes/mlRoutes");

// =====================================================
// APP
// =====================================================

const app = express();

// =====================================================
// MIDDLEWARE
// =====================================================

app.use(
    cors({
        origin: "http://localhost:3000",

        methods: [
            "GET",
            "POST",
            "PUT",
            "PATCH",
            "DELETE",
            "OPTIONS",
        ],

        allowedHeaders: [
            "Content-Type",
            "Authorization",
        ],
    })
);

app.use(express.json({ limit: "10mb" }));

// =====================================================
// HEALTH CHECK
// =====================================================

app.get("/", (req, res) => {
    res.status(200).json({
        success: true,
        message: "NEXORA AI Backend Running...",
        version: "1.0.0",
    });
});

// =====================================================
// AUTH
// =====================================================

app.use(
    "/api/auth",
    authRoutes
);

// =====================================================
// ADMIN USERS
// =====================================================

app.use(
    "/api/admin/users",
    userRoutes
);

// =====================================================
// DATASET UPLOAD
// =====================================================

app.use(
    "/api/upload",
    uploadRoutes
);

// =====================================================
// DATASET ANALYSIS
// =====================================================

app.use(
    "/api/analysis",
    analysisRoutes
);

// =====================================================
// DATA PREPROCESSING
// =====================================================

app.use(
    "/api/preprocessing",
    preprocessingRoutes
);

// =====================================================
// DATA ANALYTICS / EDA
// =====================================================

app.use(
    "/api/analytics",
    analyticsRoutes
);

// =====================================================
// DATA VISUALIZATION
// =====================================================

app.use(
    "/api/visualization",
    visualizationRoutes
);

// =====================================================
// NEXORA AI
// =====================================================
//
// Existing AI functionality.
//
// Example:
// /api/ai/...
//
// =====================================================

app.use(
    "/api/ai",
    aiRoutes
);

// =====================================================
// MACHINE LEARNING
// =====================================================
//
// IMPORTANT:
//
// The frontend ML page calls:
//
// POST /api/ml/train/:id
// POST /api/ml/predict/:id
// GET  /api/ml/status/:id
//
// Therefore ML routes MUST be mounted at:
//
// /api/ml
//
// =====================================================

app.use(
    "/api/ml",
    mlRoutes
);

// =====================================================
// 404 HANDLER
// KEEP THIS LAST
// =====================================================

app.use((req, res) => {
    console.error(
        `❌ Route Not Found: ${req.method} ${req.originalUrl}`
    );

    res.status(404).json({
        success: false,
        message: "Route Not Found",
        method: req.method,
        path: req.originalUrl,
    });
});

// =====================================================
// GLOBAL ERROR HANDLER
// =====================================================

app.use(
    (error, req, res, next) => {
        console.error(
            "❌ Server Error:",
            error
        );

        res.status(
            error.status || 500
        ).json({
            success: false,
            message:
                error.message ||
                "Internal Server Error",
        });
    }
);

// =====================================================
// START SERVER
// =====================================================

const PORT =
    process.env.PORT || 5000;

app.listen(
    PORT,
    () => {
        console.log(
            "======================================"
        );

        console.log(
            "🚀 NEXORA AI BACKEND"
        );

        console.log(
            `🚀 Server running on port ${PORT}`
        );

        console.log(
            "======================================"
        );

        console.log(
            "📡 API Routes:"
        );

        console.log(
            "   Auth          → /api/auth"
        );

        console.log(
            "   Admin Users   → /api/admin/users"
        );

        console.log(
            "   Upload        → /api/upload"
        );

        console.log(
            "   Analysis      → /api/analysis"
        );

        console.log(
            "   Preprocessing → /api/preprocessing"
        );

        console.log(
            "   Analytics     → /api/analytics"
        );

        console.log(
            "   Visualization → /api/visualization"
        );

        console.log(
            "   AI            → /api/ai"
        );

        console.log(
            "   ML            → /api/ml"
        );

        console.log(
            "======================================"
        );
    }
);