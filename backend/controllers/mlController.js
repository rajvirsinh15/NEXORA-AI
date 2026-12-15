const workspaceSource = require("../services/workspaceSource");
const db = require("../config/db");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

// =====================================================
// NEXORA AI - ML CONFIGURATION
// =====================================================

const ML_DIR = path.join(
    __dirname,
    "..",
    "ml"
);

const ENGINE = path.join(
    ML_DIR,
    "ml_engine.py"
);

// IMPORTANT:
// Trained ML models are stored here:
//
// backend/ml/models/
//
// NOT backend/models/
// =====================================================

const MODELS_DIR = path.join(
    ML_DIR,
    "models"
);

// =====================================================
// ERROR HELPER
// =====================================================

function makeError(message, status = 400) {
    const error = new Error(message);
    error.status = status;
    return error;
}

// =====================================================
// FIND DATASET
// =====================================================

async function getDataset(id, req) {

    const [rows] = await db.query(
        `
        SELECT
            id,
            user_id,
            name,
            original_filename,
            storage_path,
            file_type
        FROM datasets
        WHERE id = ?
        LIMIT 1
        `,
        [id]
    );

    // -------------------------------------------------
    // DATASET NOT FOUND
    // -------------------------------------------------

    if (!rows || rows.length === 0) {
        throw makeError(
            "Dataset not found.",
            404
        );
    }

    const dataset = rows[0];

    // -------------------------------------------------
    // USER SECURITY
    // -------------------------------------------------

    if (
        req.user &&
        dataset.user_id &&
        Number(dataset.user_id) !== Number(req.user.id)
    ) {
        throw makeError(
            "You are not authorized to access this dataset.",
            403
        );
    }

    // -------------------------------------------------
    const current = await workspaceSource(dataset,req.user?.id,req.body?.sourceKey);
    if (path.extname(current.filePath).toLowerCase() !== ".csv")
        throw makeError("Training requires a CSV dataset.",400);
    return {...dataset, resolved_path:current.filePath, source_label:current.label,
        modelDir:path.join(MODELS_DIR,current.sourceKey)};
}

// RUN PYTHON ML ENGINE
// =====================================================

function runPython(payload) {
    return new Promise((resolve, reject) => {
        let settled = false;

        const finishResolve = (value) => {
            if (settled) return;
            settled = true;
            resolve(value);
        };

        const finishReject = (error) => {
            if (settled) return;
            settled = true;
            reject(error);
        };

        try {
            // Check Python engine
            if (!fs.existsSync(ENGINE)) {
                return finishReject(
                    makeError(
                        `ML engine not found: ${ENGINE}`,
                        500
                    )
                );
            }

            // Create model directory
            fs.mkdirSync(MODELS_DIR, {
                recursive: true
            });

            // Select Python executable
            const pythonCommand =
                process.env.PYTHON_BIN ||
                (process.platform === "win32"
                    ? "python"
                    : "python3");

            // Start Python process
            const child = spawn(
                pythonCommand,
                ["-u", ENGINE],
                {
                    cwd: path.join(__dirname, ".."),
                    windowsHide: true,
                    stdio: ["pipe", "pipe", "pipe"]
                }
            );

            const timer=setTimeout(()=>child.kill("SIGKILL"),120000);
            child.once("close",()=>clearTimeout(timer));
            let stdout = "";
            let stderr = "";

            child.stdout.on("data", (data) => {
                stdout += data.toString();
            });

            child.stderr.on("data", (data) => {
                stderr += data.toString();
            });

            // Parse JSON, including JSON embedded in other output
            function parsePythonOutput(output) {
                const text = String(output || "").trim();

                if (!text) {
                    return null;
                }

                try {
                    return JSON.parse(text);
                } catch (_) {
                    // Try extracting a JSON object from the output.
                    const firstBrace = text.indexOf("{");
                    const lastBrace = text.lastIndexOf("}");

                    if (firstBrace !== -1 && lastBrace > firstBrace) {
                        try {
                            return JSON.parse(
                                text.substring(firstBrace, lastBrace + 1)
                            );
                        } catch (_) {
                            return null;
                        }
                    }

                    return null;
                }
            }

            child.on("error", (error) => {
                console.error(
                    "[NEXORA ML] Failed to start Python:",
                    error
                );

                finishReject(
                    makeError(
                        `Unable to start Python (${pythonCommand}): ${error.message}`,
                        500
                    )
                );
            });

            child.on("close", (code, signal) => {

                if (stderr.trim()) {
                    console.error("[NEXORA ML] Python stderr:\n", stderr.trim());
                }

                if (stdout.trim()) {
                    
                }

                const result = parsePythonOutput(stdout);

                // Python process failed
                if (code !== 0) {
                    const pythonMessage =
                        result?.message ||
                        result?.error ||
                        result?.details ||
                        result?.traceback ||
                        stderr.trim() ||
                        stdout.trim() ||
                        `Python exited with code ${code}`;

                    const error = makeError(
                        `ML engine failed: ${pythonMessage}`,
                        500
                    );

                    error.details = {
                        exitCode: code,
                        signal: signal || null,
                        pythonMessage
                    };

                    return finishReject(error);
                }

                // Python exited successfully but returned invalid JSON
                if (!result || typeof result !== "object") {
                    return finishReject(
                        makeError(
                            "Python ML engine did not return valid JSON. Check the backend terminal for its output.",
                            500
                        )
                    );
                }

                // Python returned an application-level error
                if (result.success === false) {
                    return finishReject(
                        makeError(
                            result.message ||
                            result.error ||
                            "ML operation failed.",
                            400
                        )
                    );
                }

                finishResolve(result);
            });

            // Send request payload to Python
            child.stdin.on("error", (error) => {
                console.error(
                    "[NEXORA ML] Python stdin error:",
                    error.message
                );
            });

            child.stdin.end(JSON.stringify(payload));
        } catch (error) {
            console.error("[NEXORA ML] runPython error:", error);

            finishReject(
                makeError(
                    error.message || "Unable to execute the Python ML engine.",
                    500
                )
            );
        }
    });
}

// =====================================================
// TRAIN MODEL
// =====================================================
//
// POST
// /api/ml/train/:id
//
// =====================================================

exports.trainModel = async (
    req,
    res,
    next
) => {

    try {

        const {
            id
        } = req.params;

        // -------------------------------------------------
        // REQUEST BODY
        // -------------------------------------------------

        const {
            target,
            features = [],
            taskType = "auto",
            testSize = 0.2,
            modelStrategy = "auto",
            selectedModel = ""
        } = req.body || {};

        // -------------------------------------------------
        // VALIDATE TARGET
        // -------------------------------------------------

        if (!target) {

            throw makeError(
                "Target column is required."
            );

        }

        // -------------------------------------------------
        // VALIDATE FEATURES
        // -------------------------------------------------

        if (!Array.isArray(features)) {

            throw makeError(
                "Features must be an array."
            );

        }

        if (features.length === 0) {

            throw makeError(
                "At least one feature is required."
            );

        }

        // -------------------------------------------------
        // GET DATASET
        // -------------------------------------------------

        const dataset =
            await getDataset(
                id,
                req
            );

        // -------------------------------------------------
        // SEND TO PYTHON
        // -------------------------------------------------

        const result =
            await runPython({

                operation: "train",

                datasetId:
                    String(id),

                datasetName:
                    dataset.name,

                filePath:
                    dataset.resolved_path,

                target,

                features,

                taskType,

                testSize:
                    Number(testSize),

                modelStrategy,

                selectedModel,

                modelsDir: dataset.modelDir

            });

        // -------------------------------------------------
        // NORMALIZE PYTHON RESPONSE
        // FOR NEXORA FRONTEND
        // -------------------------------------------------
        //
        // Python uses:
        //
        // bestModel
        // taskType
        // trainingRows
        // testRows
        // featureImportance
        //
        // Frontend expects:
        //
        // model_name
        // task_type
        // train_rows
        // test_rows
        // feature_importance
        //
        // -------------------------------------------------

        const frontendResult = {
            ...result,

            model_name:
                result.model_name ||
                result.bestModel ||
                result.modelName ||
                null,

            task_type:
                result.task_type ||
                result.taskType ||
                null,

            train_rows:
                result.train_rows ??
                result.trainingRows ??
                null,

            test_rows:
                result.test_rows ??
                result.testRows ??
                null,

            feature_importance:
                result.feature_importance ||
                result.featureImportance ||
                []
        };

        // -------------------------------------------------
        // RETURN RESULT
        // -------------------------------------------------

        return res.json({...frontendResult,source_label:dataset.source_label});

    } catch (error) {

        console.error(
            "[NEXORA ML] Training controller error:",
            error
        );

        next(error);

    }

};

// =====================================================
// MAKE PREDICTION
// =====================================================
//
// POST
// /api/ml/predict/:id
//
// =====================================================

exports.predict = async (
    req,
    res,
    next
) => {

    try {

        const {
            id
        } = req.params;

        // -------------------------------------------------
        // REQUEST VALUES
        // -------------------------------------------------

        const {
            values = {}
        } = req.body || {};

        // -------------------------------------------------
        // VALIDATE
        // -------------------------------------------------

        if (
            !values ||
            typeof values !== "object" ||
            Array.isArray(values)
        ) {

            throw makeError(
                "Prediction values must be an object."
            );

        }

        if (
            Object.keys(values).length === 0
        ) {

            throw makeError(
                "Prediction values are required."
            );

        }

        // -------------------------------------------------
        // CHECK DATASET
        // -------------------------------------------------

        const dataset =
            await getDataset(
                id,
                req
            );

        // -------------------------------------------------
        // RUN PYTHON
        // -------------------------------------------------

        const result =
            await runPython({

                operation: "predict",

                datasetId:
                    String(id),

                filePath:
                    dataset.resolved_path,

                values,

                modelsDir: dataset.modelDir

            });

        // -------------------------------------------------
        // RETURN RESULT
        // -------------------------------------------------

        return res.json(
            result
        );

    } catch (error) {

        console.error(
            "[NEXORA ML] Prediction controller error:",
            error
        );

        next(error);

    }

};

// =====================================================
// MODEL STATUS
// =====================================================
//
// GET
// /api/ml/status/:id
//
// =====================================================

exports.status = async (
    req,
    res,
    next
) => {

    try {

        const {
            id
        } = req.params;

        // -------------------------------------------------
        // CHECK DATASET
        // -------------------------------------------------

        const dataset = await getDataset(
            id,
            req
        );

        // -------------------------------------------------
        // MODEL FILE
        // -------------------------------------------------

        const modelPath =
            path.join(
                dataset.modelDir,
                `dataset-${id}.joblib`
            );

        // -------------------------------------------------
        // METADATA FILE
        // -------------------------------------------------

        const metadataPath =
            path.join(
                dataset.modelDir,
                `dataset-${id}.json`
            );

        // -------------------------------------------------
        // READ METADATA
        // -------------------------------------------------

        let metadata = null;

        if (
            fs.existsSync(
                metadataPath
            )
        ) {

            try {

                metadata =
                    JSON.parse(
                        fs.readFileSync(
                            metadataPath,
                            "utf8"
                        )
                    );

            } catch (error) {

                console.error(
                    "[NEXORA ML] Metadata error:",
                    error
                );

            }

        }

        // -------------------------------------------------
        // RETURN STATUS
        // -------------------------------------------------

        return res.json({

            success: true,

            trained:
                fs.existsSync(
                    modelPath
                ),

            modelPath,

            metadata

        });

    } catch (error) {

        console.error(
            "[NEXORA ML] Status controller error:",
            error
        );

        next(error);

    }

};