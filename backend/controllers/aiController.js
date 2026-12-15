const {

    generateText,

    getModelName

} = require("../ai/aiService");


const {

    getDatasetOverview,

    getDatasetSample,

    getColumnDetail,

    getCorrelations,

    getAnalytics,

    calculateColumnStatistic,

    getMissingValues,

    getDuplicateRows,

    getOutliers,

    calculatePercentage,

    getColumnCorrelation

} = require("../ai/nexoraTools");


const {

    analyze

} = require("../core/analyst/aiAnalystService");


const {

    validateAnswer,

    buildSafeResponse

} = require("../core/evidence/answerValidator");


// =====================================================

// SYSTEM PROMPT

// =====================================================


const NEXORA_SYSTEM_PROMPT = `

You are Nexora AI, an expert AI data analyst.


Use only verified evidence provided by the Nexora

analysis engine.


Rules:


1. Never invent dataset values.

2. Never invent statistics.

3. Never invent correlations.

4. Never invent trends.

5. Never invent document facts.

6. Preserve exact numerical values from evidence.

7. If evidence is insufficient, say so.

8. Do not use outside knowledge for dataset-specific

   questions.

9. Do not claim an operation was performed unless

   evidence confirms it.

10. Use simple professional language.

11. Do not expose internal system architecture.

12. Do not expose database details.

13. Do not expose internal function names.

14. Answer only what the evidence supports.

`;


// =====================================================

// HELPERS

// =====================================================


function normalizeUserId(userId) {


    if (

        userId === undefined ||

        userId === null

    ) {

        throw new Error(

            "Authenticated user is required."

        );

    }


    return userId;

}


function normalizeDatasetId(datasetId) {


    if (

        datasetId === undefined ||

        datasetId === null ||

        String(datasetId).trim() === ""

    ) {

        throw new Error(

            "Dataset ID is required."

        );

    }


    return datasetId;

}


function safeJson(value) {


    try {


        return JSON.stringify(

            value,

            null,

            2

        );


    } catch {


        return "{}";

    }

}


// Keep the second-stage LLM prompt comfortably below provider TPM limits.

// These are character budgets (roughly 4 characters per token for a

// conservative estimate); they do not change the stored/returned evidence.

const PROMPT_LIMITS = {

    maxEvidenceItems: 10,

    maxEvidenceContextChars: 10000,

    maxEvidenceItemChars: 1800,

    maxDatasetColumnsChars: 2500,

    maxObjectKeys: 25,

    maxArrayItems: 12,

    maxStringChars: 1200,

};


function compactForPrompt(value, depth = 0) {


    if (value === null || value === undefined) {

        return value;

    }


    if (typeof value === "string") {


        return value.length > PROMPT_LIMITS.maxStringChars

            ? `${value.slice(0, PROMPT_LIMITS.maxStringChars)}…[truncated]`

            : value;

    }


    if (

        typeof value === "number" ||

        typeof value === "boolean"

    ) {

        return value;

    }


    if (depth >= 5) {

        return "[nested content omitted]";

    }


    if (Array.isArray(value)) {


        const items = value

            .slice(0, PROMPT_LIMITS.maxArrayItems)

            .map(item => compactForPrompt(item, depth + 1));


        if (value.length > items.length) {


            items.push(

                `[${value.length - items.length} additional items omitted]`

            );

        }


        return items;

    }


    if (typeof value === "object") {


        const entries = Object.entries(value);


        const compact = {};


        for (

            const [key, item] of entries.slice(

                0,

                PROMPT_LIMITS.maxObjectKeys

            )

        ) {


            compact[key] = compactForPrompt(

                item,

                depth + 1

            );

        }


        if (entries.length > PROMPT_LIMITS.maxObjectKeys) {


            compact._omittedKeys =

                entries.length - PROMPT_LIMITS.maxObjectKeys;

        }


        return compact;

    }


    return String(value);

}


function compactJson(value, maxChars) {


    const serialized = JSON.stringify(

        compactForPrompt(value)

    );


    if (serialized.length <= maxChars) {

        return serialized;

    }


    return `${serialized.slice(0, maxChars)}…[truncated]`;

}


// =====================================================

// DATASET CONTEXT

// =====================================================


async function buildDatasetContext(

    datasetId,

    userId

) {


    const overview =

        await getDatasetOverview(

            datasetId,

            userId

        );


    return {


        id:

            overview.dataset.id,


        name:

            overview.dataset.name,


        filename:

            overview.dataset.original_filename,


        rows:

            overview.overview.rows,


        columns:

            overview.overview.columns,


        columnTypes:

            overview.column_types ||

            overview.columnTypes ||

            {},


        quality:

            overview.quality ||

            overview.data_quality ||

            null

    };

}


// =====================================================

// DIRECT TOOL EXECUTION

// =====================================================


async function executeTool(

    toolName,

    datasetId,

    userId,

    args = {}

) {


    switch (toolName) {


        case "get_dataset_overview":


            return await getDatasetOverview(

                datasetId,

                userId

            );


        case "get_dataset_sample":


            return await getDatasetSample(

                datasetId,

                userId,

                Math.min(

                    Math.max(

                        Number(args.limit) || 10,

                        1

                    ),

                    25

                )

            );


        case "get_column_detail":


            if (!args.columnName) {


                throw new Error(

                    "columnName is required."

                );

            }


            return await getColumnDetail(

                datasetId,

                userId,

                args.columnName

            );


        case "get_correlations":


            return await getCorrelations(

                datasetId,

                userId

            );


        case "get_analytics":


            return await getAnalytics(

                datasetId,

                userId

            );


        case "calculate_column_statistic":


            return await calculateColumnStatistic(

                datasetId,

                userId,

                args.columnName,

                args.operation

            );


        case "get_missing_values":


            return await getMissingValues(

                datasetId,

                userId

            );


        case "get_duplicate_rows":


            return await getDuplicateRows(

                datasetId,

                userId

            );


        case "get_outliers":


            return await getOutliers(

                datasetId,

                userId,

                args.columnName

            );


        case "calculate_percentage":


            return await calculatePercentage(

                datasetId,

                userId,

                args

            );


        case "get_column_correlation":


            return await getColumnCorrelation(

                datasetId,

                userId,

                args.columnA,

                args.columnB

            );


        default:


            throw new Error(

                `Unknown Nexora tool: ${toolName}`

            );

    }

}


// =====================================================

// EXTRACT EVIDENCE

// =====================================================


function extractEvidence(analysisResult) {


    if (!analysisResult) {

        return [];

    }


    const collected = [];


    const addMany = value => {


        if (Array.isArray(value)) {

            collected.push(...value);

        }

    };


    const addOne = value => {


        if (

            value !== null &&

            value !== undefined

        ) {

            collected.push(value);

        }

    };


    addMany(analysisResult.evidence);


    const engines =

        analysisResult.engines || {};


    const data =

        engines.data;


    if (data) {


        addMany(data.evidence);


        addOne(data.result);


        addOne(data.overview);


        addOne(data.analytics);


        addOne(data.correlations);


        addOne(data.sample);

    }


    const rag =

        engines.rag;


    if (rag) {


        addMany(rag.evidence);


        addMany(

            rag.retrieval?.evidence

        );

    }


    // The analyst often exposes the same evidence at both the top level and

    // under an engine. Deduplicate by citation ID first, then by content hash.

    const seen = new Set();


    return collected.filter(item => {


        if (

            !item ||

            typeof item !== "object"

        ) {

            return false;

        }


        const id =

            item.evidenceId ||

            item.id ||

            item.citationId;


        const key = id

            ? `id:${String(id)}`

            : `json:${JSON.stringify(item)}`;


        if (seen.has(key)) {

            return false;

        }


        seen.add(key);


        return true;

    });

}


// =====================================================

// EVIDENCE CONTEXT

// =====================================================


function buildEvidenceContext(analysisResult) {


    const evidence =

        extractEvidence(analysisResult);


    if (!evidence.length) {

        return "";

    }


    const selected =

        evidence.slice(

            0,

            PROMPT_LIMITS.maxEvidenceItems

        );


    const sections = [];


    let usedChars = 0;


    selected.forEach((item, index) => {


        const id =

            item.evidenceId ||

            item.id ||

            item.citationId ||

            `EVIDENCE_${index + 1}`;


        const compactItem =

            compactForPrompt(item);


        // Keep the citation identifier explicit even if the source object did

        // not contain one, so the model can cite the same ID validation uses.

        if (

            !compactItem.evidenceId &&

            !compactItem.id &&

            !compactItem.citationId

        ) {


            compactItem.evidenceId = id;

        }


        let serialized =

            JSON.stringify(compactItem);


        if (

            serialized.length >

            PROMPT_LIMITS.maxEvidenceItemChars

        ) {


            serialized =

                `${serialized.slice(

                    0,

                    PROMPT_LIMITS.maxEvidenceItemChars

                )}…[item truncated]`;

        }


        const section =

            `[EVIDENCE ${id}]\n${serialized}`;


        const remaining =

            PROMPT_LIMITS.maxEvidenceContextChars -

            usedChars;


        if (remaining <= 0) {

            return;

        }


        if (section.length > remaining) {


            if (remaining > 100) {


                sections.push(

                    `${section.slice(

                        0,

                        remaining - 20

                    )}…[context truncated]`

                );

            }


            usedChars =

                PROMPT_LIMITS.maxEvidenceContextChars;


            return;

        }


        sections.push(section);


        usedChars += section.length + 2;

    });


    if (evidence.length > selected.length) {


        sections.push(

            `[${evidence.length - selected.length} additional evidence items were not added to the AI prompt. They remain available to citation validation.]`

        );

    }


    return sections.join("\n\n");

}


// =====================================================

// CITATION MAP

// =====================================================


function buildCitationMap(

    analysisResult

) {


    const evidence =

        extractEvidence(

            analysisResult

        );


    const map = {};


    evidence.forEach(

        (item, index) => {


            const id =

                item.evidenceId ||

                item.id ||

                item.citationId ||

                `EVIDENCE_${index + 1}`;


            map[id] =

                item;

        }

    );


    return map;

}


// =====================================================

// EXTRACT CITATIONS

// =====================================================


function extractCitations(

    text

) {


    if (!text) {

        return [];

    }


    const matches =

        text.match(/\[([A-Za-z0-9_-]+)\]/g

        ) || [];


    return [

        ...new Set(

            matches.map(

                value =>

                    value.substring(

                        1,

                        value.length - 1

                    )

            )

        )

    ];

}


// =====================================================

// GROUNDED AI PROMPT

// =====================================================


function buildGroundedPrompt({


    question,


    dataset,


    analysisResult,


    evidenceContext


}) {


    const routing =

        analysisResult?.routing ||

        {};


    const operation =

        routing.operation ||

        analysisResult?.operation ||

        "GENERAL";


    return `

${NEXORA_SYSTEM_PROMPT}


\====================================================

DATASET

\====================================================


Dataset ID:

${dataset.id}


Dataset Name:

${dataset.name}


Rows:

${dataset.rows}


Columns:

${compactJson(

    dataset.columns,

    PROMPT_LIMITS.maxDatasetColumnsChars

)}


\====================================================

ROUTING

\====================================================


Type:

${routing.type || routing.route || "unknown"}


Operation:

${operation}


\====================================================

QUESTION

\====================================================


${question}


\====================================================

VERIFIED EVIDENCE

\====================================================


${evidenceContext || "NO VERIFIED EVIDENCE"}


\====================================================

INSTRUCTIONS

\====================================================


Answer only using verified evidence.


Preserve exact numerical values.


Do not invent information.


If evidence is insufficient, say:


"I don't have enough information in the available

dataset or documents to answer that accurately."


If evidence IDs exist, preserve them.


\====================================================

ANSWER

\====================================================

`;

}


// =====================================================

// AI GENERATION

// =====================================================


async function generateGroundedAnswer({


    question,


    dataset,


    analysisResult,


    evidenceContext


}) {


    const prompt =

        buildGroundedPrompt({


            question,


            dataset,


            analysisResult,


            evidenceContext

        });


    const estimatedInputTokens =

        Math.ceil(prompt.length / 4);


    console.log(

        "Nexora grounded prompt size:",

        {

            characters:

                prompt.length,


            estimatedInputTokens,


            evidenceContextCharacters:

                evidenceContext?.length || 0

        }

    );


    const result =

        await generateText(

            prompt,

            {

                temperature: 0.1,

                maxOutputTokens: 1000

            }

        );


    const text =

        typeof result === "string"

            ? result

            : result?.text;


    if (

        !text ||

        !String(text).trim()

    ) {


        throw new Error(

            "AI provider returned an empty answer."

        );

    }


    return {


        text:

            String(text).trim(),


        raw:

            result

    };

}

// =====================================================

// VALIDATE AI ANSWER

// =====================================================


function validateGeneratedAnswer({


    answer,


    analysisResult


}) {


    const evidence =

        extractEvidence(

            analysisResult

        );


    if (!evidence.length) {


        return {


            valid: false,


            safeResponse: {


                success: true,


                message:

                    "I don't have enough information in the available dataset or documents to answer that accurately.",


                grounded: false,


                validation: {


                    decision:

                        "INSUFFICIENT",


                    reason:

                        "NO_EVIDENCE"

                }

            }

        };

    }


    const citationMap =

        buildCitationMap(

            analysisResult

        );


    const citations =

        extractCitations(

            answer

        );


    const invalidCitations =

        citations.filter(

            id =>

                !citationMap[id]

        );


    if (

        invalidCitations.length

    ) {


        return {


            valid: false,


            safeResponse: {


                success: true,


                message:

                    "I found evidence related to your question, but I could not safely validate the generated answer.",


                grounded: false,


                validation: {


                    decision:

                        "REJECT",


                    reason:

                        "INVALID_CITATIONS",


                    invalidCitations

                }

            }

        };

    }


    try {


        const validation =

            validateAnswer(

                answer,

                evidence,

                {

                    requireCitations:

                        false

                }

            );


        if (

            validation &&

            validation.valid === false

        ) {


            return {


                valid: false,


                safeResponse:

                    buildSafeResponse(

                        validation,

                        {

                            fallbackMessage:

                                "I found relevant evidence, but I could not safely verify the generated answer."

                        }

                    )

            };

        }


        if (

            validation &&

            validation.decision === "REJECT"

        ) {


            return {


                valid: false,


                safeResponse:

                    buildSafeResponse(

                        validation,

                        {

                            fallbackMessage:

                                "I found relevant evidence, but I could not safely verify the generated answer."

                        }

                    )

            };

        }


        return {


            valid: true,


            validation

        };


    } catch (error) {


        console.warn(

            "Answer validator warning:",

            error.message

        );


        return {


            valid: true,


            validation: {


                decision:

                    "ACCEPT",


                reason:

                    "EVIDENCE_AVAILABLE"

            }

        };

    }

}


// =====================================================

// DIRECT DETERMINISTIC DATA ANSWER

//

// Exact calculations NEVER need a language model.

// =====================================================


function buildDirectDeterministicAnswer(

    analysisResult

) {


    const data =

        analysisResult?.engines?.data;


    if (

        !data ||

        data.success !== true

    ) {


        return null;

    }


    const operation =

        String(

            data.operation ||

            analysisResult?.routing?.operation ||

            ""

        )

        .trim()

        .toUpperCase();


    const result =

        data.result;


    if (

        !result ||

        result.success === false

    ) {


        return null;

    }


    // =================================================

    // AVERAGE, MEDIAN, MINIMUM, MAXIMUM, SUM, COUNT

    // =================================================


    if (

        [

            "AVERAGE",

            "MEDIAN",

            "MINIMUM",

            "MAXIMUM",

            "SUM",

            "COUNT"

        ].includes(operation)

    ) {


        const value =

            Number(result.value);


        if (

            !Number.isFinite(value)

        ) {


            return null;

        }


        const column =

            result.column ||

            data.column ||

            "the requested column";


        const labels = {


            AVERAGE:

                "average",


            MEDIAN:

                "median",


            MINIMUM:

                "minimum",


            MAXIMUM:

                "maximum",


            SUM:

                "total",


            COUNT:

                "count"

        };


        const formattedValue =

            new Intl.NumberFormat(

                "en-IN",

                {

                    maximumFractionDigits: 6

                }

            ).format(value);


        let answer;


        if (

            operation === "COUNT"

        ) {


            answer =

                `There are ${formattedValue} valid values in ${column}.`;


        } else if (

            operation === "SUM"

        ) {


            answer =

                `The total of ${column} is ${formattedValue}.`;


        } else {


            answer =

                `The ${labels[operation]} ${column} is ${formattedValue}.`;

        }


        return {


            answer,


            operation,


            column,


            value,


            calculations: [


                {


                    operation,


                    column,


                    value,


                    validValues:

                        result.valid_values ??

                        null,


                    totalRows:

                        result.total_rows ??

                        null,


                    missingValues:

                        result.missing_values ??

                        null,


                    source:

                        result.source ||

                        "raw_dataset"

                }


            ]

        };

    }


    // =================================================

    // MISSING VALUES

    // =================================================


    if (

        operation === "MISSING_VALUES"

    ) {


        const total =

            Number(

                result.total_missing_values

            );


        if (

            !Number.isFinite(total)

        ) {


            return null;

        }


        return {


            answer:

                `The dataset contains ${total} missing value${total === 1 ? "" : "s"}.`,


            operation,


            value:

                total,


            calculations: [


                {


                    operation,


                    totalMissingValues:

                        total

                }


            ]

        };

    }


    // =================================================

    // DUPLICATES

    // =================================================


    if (

        operation === "DUPLICATES"

    ) {


        const duplicates =

            Number(

                result.duplicate_rows ??

                result.duplicates ??

                result.count

            );


        if (

            !Number.isFinite(

                duplicates

            )

        ) {


            return null;

        }


        return {


            answer:

                `The dataset contains ${duplicates} duplicate row${duplicates === 1 ? "" : "s"}.`,


            operation,


            value:

                duplicates,


            calculations: [


                {


                    operation,


                    duplicateRows:

                        duplicates

                }


            ]

        };

    }


    // =================================================

    // OUTLIERS

    // =================================================


    if (

        operation === "OUTLIERS"

    ) {


        const values =

            Array.isArray(

                result.outliers

            )

                ? result.outliers

                : Array.isArray(

                    result.values

                )

                    ? result.values

                    : [];


        const column =

            result.column ||

            data.column ||

            "the requested column";


        return {


            answer:

                `I found ${values.length} outlier${values.length === 1 ? "" : "s"} in ${column}.`,


            operation,


            column,


            value:

                values.length,


            calculations: [


                {


                    operation,


                    column,


                    outlierCount:

                        values.length,


                    values

                }


            ]

        };

    }


    // =================================================

    // CORRELATION

    // =================================================


    if (

        operation === "CORRELATION"

    ) {


        const correlation =

            Number(

                result.correlation

            );


        const columnA =

            result.column_x ||

            result.columnX ||

            result.x ||

            data.columnX ||

            data.columnA;


        const columnB =

            result.column_y ||

            result.columnY ||

            result.y ||

            data.columnY ||

            data.columnB;


        if (

            !Number.isFinite(

                correlation

            ) ||

            !columnA ||

            !columnB

        ) {


            return null;

        }


        return {


            answer:

                `The correlation between ${columnA} and ${columnB} is ${correlation.toFixed(4)}.`,


            operation,


            columnA,


            columnB,


            value:

                correlation,


            calculations: [


                {


                    operation,


                    columnA,


                    columnB,


                    correlation,


                    pairs:

                        result.pairs ??

                        null

                }


            ]

        };

    }


    return null;

}


// =====================================================

// ASK NEXORA AI

//

// POST /api/ai/ask/:id

// =====================================================


async function askNexora(

    req,

    res

) {


    try {


        // -------------------------------------------------

        // AUTH

        // -------------------------------------------------


        const userId =

            normalizeUserId(

                req.user?.id

            );


        // -------------------------------------------------

        // DATASET ID

        // -------------------------------------------------


        const datasetId =

            normalizeDatasetId(

                req.params.id

            );


        // -------------------------------------------------

        // QUESTION

        // -------------------------------------------------


        const question =

            String(

                req.body?.question ||

                req.body?.message ||

                ""

            ).trim();


        if (!question) {


            return res.status(400).json({


                success: false,


                message:

                    "Please provide a question."

            });

        }


        if (question.length > 5000) {


            return res.status(400).json({


                success: false,


                message:

                    "Question is too long. Please keep it under 5000 characters."

            });

        }


        // -------------------------------------------------

        // DATASET CONTEXT

        // -------------------------------------------------


        const dataset =

            await buildDatasetContext(

                datasetId,

                userId

            );


        // -------------------------------------------------

        // ANALYZE QUESTION

        // -------------------------------------------------


        const analysisResult =

            await analyze({


                question,


                datasetId,


                userId

            });


        if (

            !analysisResult ||

            analysisResult.success === false

        ) {


            return res.status(200).json({


                success: true,


                message:

                    "I could not complete the analysis for this question.",


                grounded: false,


                analysis:

                    analysisResult || null

            });

        }


        // -------------------------------------------------

        // EXTRACT EVIDENCE

        // -------------------------------------------------


        const evidence =

            extractEvidence(

                analysisResult

            );


        const citationMap =

            buildCitationMap(

                analysisResult

            );


        // -------------------------------------------------

        // DIRECT DETERMINISTIC ANSWER

        // -------------------------------------------------


        const directAnswer =

            buildDirectDeterministicAnswer(

                analysisResult

            );


        if (directAnswer) {


            return res.status(200).json({


                success: true,


                question,


                answer:

                    directAnswer.answer,


                message:

                    directAnswer.answer,


                grounded: true,


                source:

                    "deterministic",


                operation:

                    directAnswer.operation,


                calculations:

                    directAnswer.calculations,


                citations:

                    Object.keys(citationMap),


                evidence,


                dataset: {


                    id:

                        dataset.id,


                    name:

                        dataset.name

                },


                model:

                    getModelName?.() || null

            });

        }


        // -------------------------------------------------

        // BUILD COMPACT EVIDENCE CONTEXT

        // -------------------------------------------------


        const evidenceContext =

            buildEvidenceContext(

                analysisResult

            );


        // -------------------------------------------------

        // NO EVIDENCE FALLBACK

        // -------------------------------------------------


        if (!evidence.length) {


            return res.status(200).json({


                success: true,


                question,


                answer:

                    "I don't have enough information in the available dataset or documents to answer that accurately.",


                message:

                    "I don't have enough information in the available dataset or documents to answer that accurately.",


                grounded: false,


                validation: {


                    decision:

                        "INSUFFICIENT",


                    reason:

                        "NO_EVIDENCE"

                },


                evidence: [],


                citations: []

            });

        }


        // -------------------------------------------------

        // GENERATE GROUNDED ANSWER

        // -------------------------------------------------


        const generated =

            await generateGroundedAnswer({


                question,


                dataset,


                analysisResult,


                evidenceContext

            });


        // -------------------------------------------------

        // VALIDATE ANSWER

        // -------------------------------------------------


        const validation =

            validateGeneratedAnswer({


                answer:

                    generated.text,


                analysisResult

            });


        if (!validation.valid) {


            return res.status(200).json({


                ...validation.safeResponse,


                question,


                evidence,


                citations:

                    Object.keys(citationMap),


                dataset: {


                    id:

                        dataset.id,


                    name:

                        dataset.name

                }

            });

        }


        // -------------------------------------------------

        // SUCCESS RESPONSE

        // -------------------------------------------------


        return res.status(200).json({


            success: true,


            question,


            answer:

                generated.text,


            message:

                generated.text,


            grounded: true,


            source:

                "ai",


            model:

                getModelName?.() || null,


            validation:

                validation.validation,


            citations:

                extractCitations(

                    generated.text

                ),


            evidence,


            dataset: {


                id:

                    dataset.id,


                name:

                    dataset.name

            },


            analysis: {


                routing:

                    analysisResult.routing ||

                    null,


                operation:

                    analysisResult.operation ||

                    null

            }

        });


    } catch (error) {


        console.error(

            "Nexora AI ask error:",

            error

        );


        return res.status(

            error.statusCode || 500

        ).json({


            success: false,


            message:

                error.message ||

                "An unexpected error occurred while processing your question."

        });

    }

}

// =====================================================
// EXPORTS
// =====================================================
// =====================================================
// UNDERSTAND DATASET
// GET /api/ai/understand/:id
// =====================================================

async function understandDataset(req, res) {
    try {
        const userId = normalizeUserId(req.user?.id);
        const datasetId = normalizeDatasetId(req.params.id);

        const dataset = await buildDatasetContext(datasetId, userId);

        return res.status(200).json({
            success: true,
            message: "Dataset information retrieved successfully.",
            dataset
        });

    } catch (error) {
        console.error("Understand dataset error:", error);

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.message || "Unable to understand dataset."
        });
    }
}


// =====================================================
// DIRECT TOOL EXECUTION
// POST /api/ai/tool/:id
// =====================================================

async function runTool(req, res) {
    try {
        const userId = normalizeUserId(req.user?.id);
        const datasetId = normalizeDatasetId(req.params.id);

        const toolName = String(
            req.body?.toolName ||
            req.body?.tool ||
            ""
        ).trim();

        const args = req.body?.args || {};

        if (!toolName) {
            return res.status(400).json({
                success: false,
                message: "Please provide a toolName."
            });
        }

        const result = await executeTool(
            toolName,
            datasetId,
            userId,
            args
        );

        return res.status(200).json({
            success: true,
            tool: toolName,
            result
        });

    } catch (error) {
        console.error("Nexora tool execution error:", error);

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.message || "Tool execution failed."
        });
    }
}

module.exports = {
    askNexora,
    understandDataset,
    runTool
};