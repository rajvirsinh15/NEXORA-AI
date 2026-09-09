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
    // STORAGE PATH
    // -------------------------------------------------

    if (!dataset.storage_path) {
        throw makeError(
            "Dataset storage path not found.",
            404
        );
    }


    const storagePath =
        String(dataset.storage_path).trim();


    // -------------------------------------------------
    // POSSIBLE DATASET LOCATIONS
    // -------------------------------------------------

    const possiblePaths = [

        // Stored absolute path
        storagePath,

        // Relative to backend
        path.resolve(
            __dirname,
            "..",
            storagePath
        ),

        // Relative to project
        path.resolve(
            process.cwd(),
            storagePath
        ),

        // backend/uploads/file.csv
        path.join(
            __dirname,
            "..",
            "uploads",
            path.basename(storagePath)
        ),

        // backend/uploads/processed/file.csv
        path.join(
            __dirname,
            "..",
            "uploads",
            "processed",
            path.basename(storagePath)
        ),

        // backend/storage/file.csv
        path.join(
            __dirname,
            "..",
            "storage",
            path.basename(storagePath)
        ),

        // backend/storage/processed/file.csv
        path.join(
            __dirname,
            "..",
            "storage",
            "processed",
            path.basename(storagePath)
        )
    ];


    // -------------------------------------------------
    // FIND ACTUAL FILE
    // -------------------------------------------------

    const existingPath =
        possiblePaths.find((filePath) => {

            try {

                return (
                    fs.existsSync(filePath) &&
                    fs.statSync(filePath).isFile()
                );

            } catch {

                return false;

            }

        });


    // -------------------------------------------------
    // DATASET FILE NOT FOUND
    // -------------------------------------------------

    if (!existingPath) {

        throw makeError(
            `Dataset file does not exist: ${storagePath}`,
            404
        );

    }


    // -------------------------------------------------
    // RETURN DATASET
    // -------------------------------------------------

    return {
        ...dataset,
        resolved_path: existingPath
    };
}


// =====================================================
// RUN PYTHON ML ENGINE
// =====================================================

function runPython(payload) {

    return new Promise((resolve, reject) => {

        // -------------------------------------------------
        // CHECK PYTHON FILE
        // -------------------------------------------------

        if (!fs.existsSync(ENGINE)) {

            return reject(
                makeError(
                    `ML engine not found: ${ENGINE}`,
                    500
                )
            );

        }


        // -------------------------------------------------
        // CREATE ML MODEL DIRECTORY
        // -------------------------------------------------

        fs.mkdirSync(
            MODELS_DIR,
            {
                recursive: true
            }
        );


        // -------------------------------------------------
        // PYTHON COMMAND
        // -------------------------------------------------

        const pythonCommand =
            process.env.PYTHON_BIN ||
            (
                process.platform === "win32"
                    ? "python"
                    : "python3"
            );


        console.log(
            `[NEXORA ML] Python: ${pythonCommand}`
        );

        console.log(
            `[NEXORA ML] Engine: ${ENGINE}`
        );


        // -------------------------------------------------
        // START PYTHON
        // -------------------------------------------------

        const child = spawn(
            pythonCommand,
            [ENGINE],
            {
                cwd: path.join(
                    __dirname,
                    ".."
                ),

                windowsHide: true
            }
        );


        let stdout = "";
        let stderr = "";


        // -------------------------------------------------
        // PYTHON STDOUT
        // -------------------------------------------------

        child.stdout.on(
            "data",
            (data) => {

                stdout += data.toString();

            }
        );


        // -------------------------------------------------
        // PYTHON STDERR
        // -------------------------------------------------

        child.stderr.on(
            "data",
            (data) => {

                stderr += data.toString();

            }
        );


        // -------------------------------------------------
        // PYTHON START ERROR
        // -------------------------------------------------

        child.on(
            "error",
            (error) => {

                console.error(
                    "[NEXORA ML] Python start error:",
                    error
                );

                reject(
                    makeError(
                        `Unable to start Python ML engine: ${error.message}`,
                        500
                    )
                );

            }
        );


        // -------------------------------------------------
        // PYTHON FINISHED
        // -------------------------------------------------

        child.on(
            "close",
            (code) => {

                console.log(
                    `[NEXORA ML] Python exited with code ${code}`
                );


                // -----------------------------------------
                // PYTHON ERROR
                // -----------------------------------------

                if (code !== 0) {

                    console.error(
                        "[NEXORA ML] Python error:",
                        stderr
                    );

                    return reject(
                        makeError(
                            stderr.trim() ||
                            `ML engine exited with code ${code}`,
                            500
                        )
                    );

                }


                // -----------------------------------------
                // PARSE PYTHON RESPONSE
                // -----------------------------------------

                try {

                    const result =
                        JSON.parse(stdout);


                    if (!result.success) {

                        return reject(
                            makeError(
                                result.message ||
                                "ML operation failed."
                            )
                        );

                    }


                    resolve(result);

                } catch (error) {

                    console.error(
                        "[NEXORA ML] Invalid Python output:"
                    );

                    console.error(stdout);

                    console.error(
                        "[NEXORA ML] Python stderr:"
                    );

                    console.error(stderr);


                    reject(
                        makeError(
                            "ML engine returned invalid JSON output.",
                            500
                        )
                    );

                }

            }
        );


        // -------------------------------------------------
        // SEND REQUEST TO PYTHON
        // -------------------------------------------------

        child.stdin.write(
            JSON.stringify(payload)
        );

        child.stdin.end();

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


        console.log(
            "======================================"
        );

        console.log(
            "[NEXORA ML] TRAINING"
        );

        console.log(
            "[NEXORA ML] Dataset:",
            dataset.name
        );

        console.log(
            "[NEXORA ML] File:",
            dataset.resolved_path
        );

        console.log(
            "[NEXORA ML] Target:",
            target
        );

        console.log(
            "[NEXORA ML] Features:",
            features
        );

        console.log(
            "[NEXORA ML] Task:",
            taskType
        );

        console.log(
            "[NEXORA ML] Test size:",
            testSize
        );

        console.log(
            "[NEXORA ML] Strategy:",
            modelStrategy
        );

        console.log(
            "[NEXORA ML] Selected model:",
            selectedModel
        );

        console.log(
            "======================================"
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

                modelsDir:
                    MODELS_DIR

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

        return res.json(
            frontendResult
        );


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


        console.log(
            "======================================"
        );

        console.log(
            "[NEXORA ML] PREDICTION"
        );

        console.log(
            "[NEXORA ML] Dataset:",
            dataset.name
        );

        console.log(
            "[NEXORA ML] Values:",
            values
        );

        console.log(
            "======================================"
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

                modelsDir:
                    MODELS_DIR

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

        await getDataset(
            id,
            req
        );


        // -------------------------------------------------
        // MODEL FILE
        // -------------------------------------------------

        const modelPath =
            path.join(
                MODELS_DIR,
                `dataset-${id}.joblib`
            );


        // -------------------------------------------------
        // METADATA FILE
        // -------------------------------------------------

        const metadataPath =
            path.join(
                MODELS_DIR,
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