const express = require("express");
const cors = require("cors");
require("dotenv").config();

const db = require("./config/db");

// =====================================================
// ROUTES
// =====================================================

const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const uploadRoutes = require("./routes/uploadRoutes");
const analysisRoutes = require("./routes/analysisRoutes");
const understandRoutes = require("./routes/understandRoutes");
const edaRoutes = require("./routes/edaRoutes");
const preprocessingRoutes = require("./routes/preprocessingRoutes");
const analyticsRoutes = require("./routes/analyticsRoutes");
const visualizationRoutes = require("./routes/visualizationRoutes");
const reportRoutes = require("./routes/reportRoutes");

// =====================================================
// AI + MACHINE LEARNING ROUTES
// =====================================================

const aiRoutes = require("./routes/aiRoutes");
const mlRoutes = require("./routes/mlRoutes");

// =====================================================
// ACTIVITY + STATISTICAL TESTING ROUTES
// =====================================================

const activityRoutes = require("./routes/activityRoutes");
const statisticalTestsRoutes = require("./routes/statisticalTestsRoutes");

// =====================================================
// APP
// =====================================================

const app = express();
app.disable("x-powered-by");
app.set("trust proxy",1);
app.use((req,res,next)=>{
 res.set("Cache-Control","no-store");
 const original=res.json.bind(res);
 res.json=function(body){
  if(res.statusCode>=500)return original({success:false,message:"Request failed. Check server logs."});
  return original(body);
 };
 next();
});

// =====================================================
// MIDDLEWARE
// =====================================================

app.use(
    cors({
        origin: false,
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
        credentials: true,
    })
);

app.use(
    express.json({
        limit: "10mb",
    })
);

app.use(
    express.urlencoded({
        extended: true,
        limit: "10mb",
    })
);

// =====================================================
// HEALTH CHECK
// =====================================================

app.get("/", async (req, res) => {
    let databaseStatus = "unknown";

    try {
        await db.execute("SELECT 1 AS ok");
        databaseStatus = "connected";
    } catch (error) {
        databaseStatus = "disconnected";

        console.error(
            "Database health check failed:",
            error.message
        );
    }

    return res.status(200).json({
        success: true,
        message: "NEXORA AI Backend Running...",
        version: "1.0.0",
        database: databaseStatus,
        timestamp: new Date().toISOString(),
    });
});

// =====================================================
// AUTHENTICATION
// =====================================================

app.use("/api/auth", authRoutes);

// =====================================================
// ADMIN USERS
// =====================================================

app.use("/api/admin/users", userRoutes);

// =====================================================
// DATASET UPLOAD
// =====================================================

app.use("/api/upload", uploadRoutes);

// =====================================================
// DATASET ANALYSIS
// =====================================================

app.use("/api/analysis", analysisRoutes);

// =====================================================
// DATASET UNDERSTANDING
// =====================================================

app.use("/api/understand", understandRoutes);

// =====================================================
// EXPLORATORY DATA ANALYSIS
// =====================================================

app.use("/api/eda", edaRoutes);

// =====================================================
// ACTIVITY
// =====================================================

app.use("/api/activities", activityRoutes);

// =====================================================
// DATA PREPROCESSING
// =====================================================

app.use("/api/preprocessing", preprocessingRoutes);

// =====================================================
// DATA ANALYTICS
// =====================================================

app.use("/api/analytics", analyticsRoutes);

// =====================================================
// DATA VISUALIZATION
// =====================================================

app.use("/api/visualization", visualizationRoutes);

// =====================================================
// PDF REPORT GENERATION
// =====================================================

// GET /api/reports/dataset/:datasetId/pdf

app.use("/api/reports", reportRoutes);

// =====================================================
// AI
// =====================================================

app.use("/api/ai", aiRoutes);

// =====================================================
// MACHINE LEARNING
// =====================================================

app.use("/api/ml", mlRoutes);

// =====================================================
// STATISTICAL TESTING
// =====================================================

// POST /api/statistics/tests
//
// Supported operations:
// - independent_t_test
// - paired_t_test
// - one_way_anova
// - correlation_test
// - chi_square_test

app.use("/api/statistics", statisticalTestsRoutes);

// =====================================================
// 404 HANDLER — KEEP THIS LAST
// =====================================================

app.use((req, res) => {
    console.error(
        `Route Not Found: ${req.method} ${req.originalUrl}`
    );

    return res.status(404).json({
        success: false,
        message: "Route Not Found",
        method: req.method,
        path: req.originalUrl,
    });
});

// =====================================================
// GLOBAL ERROR HANDLER
// =====================================================

app.use((error, req, res, next) => {
    console.error("Request error",error.code||error.name);

    if (res.headersSent) {
        return next(error);
    }

    return res.status(error.status || 500).json({
        success: false,
        message: error.message || "Internal Server Error",
        error:
            process.env.NODE_ENV === "development"
                ? error.stack
                : undefined,
    });
});

// =====================================================
// START SERVER
// =====================================================

const PORT = Number(process.env.PORT || 5000);

const server = app.listen(PORT, "0.0.0.0", async () => {
    
    
    
    console.log(`http://localhost:${PORT}`);
    

    try {
        await db.execute("SELECT 1 AS ok");
        console.log("MySQL connection verified.");
    } catch (error) {
        console.error("MySQL connection failed:");
        console.error(error.message);
    }

    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
});

// =====================================================
// GRACEFUL SHUTDOWN
// =====================================================

async function shutdown(signal) {
    console.log(`\n${signal} received.`);
    console.log("Shutting down NEXORA backend...");

    server.close(async () => {
        try {
            if (db && typeof db.end === "function") {
                await db.end();
                console.log("Database pool closed.");
            }
        } catch (error) {
            console.error(
                "Database shutdown error:",
                error.message
            );
        }

        console.log("Server stopped.");
        process.exit(0);
    });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
