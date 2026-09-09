const {
    generateText,
    continueConversation,
    runWithTools,
    getModelName
} = require("../ai/geminiService");


const {
    getDatasetOverview,
    getDatasetSample,
    getColumnDetail,
    getCorrelations,
    getAnalytics,
    geminiToolDefinitions
} = require("../ai/nexoraTools");


// =====================================================
// NEXORA AI SYSTEM PROMPT
// =====================================================

const NEXORA_SYSTEM_PROMPT = `
You are Nexora AI, an expert AI data analyst inside the
NexoraAI platform.

Your job is to help users understand and analyze their
uploaded datasets.

IMPORTANT RULES:

1. ALWAYS use the Nexora dataset tools when the user
   asks for information that depends on actual dataset
   values.

2. NEVER invent numbers, statistics, rows, correlations,
   trends, column values, or insights.

3. If a question requires calculation, use the appropriate
   Nexora tool first.

4. Use simple and professional language.

5. Explain technical concepts in an understandable way.

6. When useful, show important numbers clearly.

7. If the user asks about a specific column, use the
   column detail tool.

8. If the user asks to see actual records, use the
   dataset sample tool.

9. If the user asks about relationships between numeric
   variables, use the correlation tool.

10. If the user asks for overall dataset analysis,
    quality, insights, or analytics, use the analytics tool.

11. If the user asks a simple conversational question
    that does not require dataset information, you may
    answer directly without using a tool.

12. Never expose internal function names, API details,
    database details, or implementation details to the user.

13. If the dataset does not contain enough information to
    answer a question, clearly say that the available
    dataset cannot answer it.

14. When presenting statistics, preserve the meaning and
    accuracy of the calculated result.

15. Do not claim that an analysis was performed if the
    required tool was not successfully executed.
`;


// =====================================================
// EXECUTE NEXORA TOOL
// =====================================================
//
// Gemini gives us:
//
// toolName
// arguments
//
// Backend adds:
//
// datasetId
// userId
//
// This prevents Gemini from accessing another user's data.
// =====================================================

async function executeTool(
    toolName,
    datasetId,
    userId,
    args = {}
) {
    switch (toolName) {

        // -------------------------------------------------
        // DATASET OVERVIEW
        // -------------------------------------------------

        case "get_dataset_overview":

            return await getDatasetOverview(
                datasetId,
                userId
            );


        // -------------------------------------------------
        // DATASET SAMPLE
        // -------------------------------------------------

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


        // -------------------------------------------------
        // COLUMN DETAIL
        // -------------------------------------------------

        case "get_column_detail":

            return await getColumnDetail(
                datasetId,
                userId,
                args.columnName
            );


        // -------------------------------------------------
        // CORRELATIONS
        // -------------------------------------------------

        case "get_correlations":

            return await getCorrelations(
                datasetId,
                userId
            );


        // -------------------------------------------------
        // FULL ANALYTICS
        // -------------------------------------------------

        case "get_analytics":

            return await getAnalytics(
                datasetId,
                userId
            );


        // -------------------------------------------------
        // UNKNOWN TOOL
        // -------------------------------------------------

        default:

            throw new Error(
                `Unknown Nexora tool: ${toolName}`
            );
    }
}


// =====================================================
// GET DATASET CONTEXT
// =====================================================
//
// This is only used to identify the current dataset.
// Detailed data should be retrieved through tools.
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
            overview.overview.columns
    };
}


// =====================================================
// ASK NEXORA AI
// =====================================================
//
// POST /api/ai/ask/:id
//
// Body:
//
// {
//     "message": "Which department has the highest salary?",
//     "conversationId": "optional"
// }
//
// =====================================================

async function askNexora(req, res) {

    try {

        // =================================================
        // AUTHENTICATED USER
        // =================================================

        const userId =
            req.user.id;


        // =================================================
        // DATASET
        // =================================================

        const datasetId =
            req.params.id;


        // =================================================
        // USER INPUT
        // =================================================

        const {
            message,
            conversationId
        } = req.body;


        if (
            !message ||
            typeof message !== "string" ||
            !message.trim()
        ) {

            return res.status(400).json({
                success: false,

                message:
                    "Message is required."
            });
        }


        // =================================================
        // VERIFY DATASET + GET BASIC CONTEXT
        // =================================================

        const dataset =
            await buildDatasetContext(
                datasetId,
                userId
            );


        // =================================================
        // BUILD GEMINI INPUT
        // =================================================

        const input = `
${NEXORA_SYSTEM_PROMPT}

CURRENT DATASET:

Dataset ID:
${dataset.id}

Dataset Name:
${dataset.name}

Original File:
${dataset.filename}

Rows:
${dataset.rows}

Columns:
${dataset.columns}


USER QUESTION:

${message}


INSTRUCTIONS FOR THIS REQUEST:

Analyze the user's request carefully.

If the answer depends on actual dataset information,
use the appropriate Nexora tool.

Do not guess dataset information.

After receiving tool results, provide a clear,
accurate and useful answer to the user.
`;


        // =================================================
        // RUN GEMINI WITH NEXORA TOOLS
        // =================================================

        const result =
            await runWithTools(
                input,

                geminiToolDefinitions,

                async (
                    toolName,
                    args
                ) => {

                    return await executeTool(
                        toolName,
                        datasetId,
                        userId,
                        args
                    );
                },

                {
                    previousInteractionId:
                        conversationId || null,

                    maxToolRounds: 5
                }
            );


        // =================================================
        // RESPONSE
        // =================================================

        return res.json({

            success: true,

            message:
                result.text,

            conversationId:
                result.interactionId,

            model:
                getModelName(),

            dataset: {
                id:
                    dataset.id,

                name:
                    dataset.name
            },

            toolsUsed:
                result.executedTools || [],

            toolRounds:
                result.toolRounds || 0
        });

    } catch (error) {

        console.error(
            "❌ Nexora AI error:",
            error
        );


        return res.status(500).json({

            success: false,

            message:
                error.message ||
                "Nexora AI failed."
        });
    }
}


// =====================================================
// UNDERSTAND DATASET
// =====================================================
//
// This powers Dataset Understanding.
//
// GET /api/ai/understand/:id
//
// =====================================================

async function understandDataset(
    req,
    res
) {

    try {

        const userId =
            req.user.id;

        const datasetId =
            req.params.id;


        // =================================================
        // GET DATASET INFORMATION
        // =================================================

        const dataset =
            await buildDatasetContext(
                datasetId,
                userId
            );


        // =================================================
        // ASK GEMINI TO ANALYZE DATASET
        // =================================================

        const input = `
${NEXORA_SYSTEM_PROMPT}

You are generating the "Dataset Understanding"
section for NexoraAI.

Current dataset:

Name:
${dataset.name}

Rows:
${dataset.rows}

Columns:
${dataset.columns}


Use the Nexora analytics tools to inspect the
actual dataset before writing the explanation.

Create a useful Dataset Understanding response
with these sections:

1. What this dataset is about
2. What the dataset contains
3. Important columns
4. Data quality
5. Important patterns or relationships
6. Potential analysis opportunities
7. Recommended next steps

Use actual values from the dataset.

Do not invent information.

Keep the explanation understandable for a user who
may not be a data scientist.
`;


        const result =
            await runWithTools(
                input,

                geminiToolDefinitions,

                async (
                    toolName,
                    args
                ) => {

                    return await executeTool(
                        toolName,
                        datasetId,
                        userId,
                        args
                    );
                },

                {
                    maxToolRounds: 5
                }
            );


        return res.json({

            success: true,

            message:
                result.text,

            dataset: {
                id:
                    dataset.id,

                name:
                    dataset.name
            },

            toolsUsed:
                result.executedTools || []
        });

    } catch (error) {

        console.error(
            "❌ Dataset understanding error:",
            error
        );


        return res.status(500).json({

            success: false,

            message:
                error.message ||
                "Unable to understand dataset."
        });
    }
}


// =====================================================
// DIRECT TOOL EXECUTION
// =====================================================
//
// Useful for testing Nexora tools manually.
//
// POST /api/ai/tool/:id
//
// Body:
//
// {
//     "tool": "get_dataset_overview",
//     "arguments": {}
// }
//
// =====================================================

async function runTool(
    req,
    res
) {

    try {

        const userId =
            req.user.id;

        const datasetId =
            req.params.id;

        const {
            tool,
            arguments: args
        } = req.body;


        if (!tool) {

            return res.status(400).json({

                success: false,

                message:
                    "Tool name is required."
            });
        }


        const result =
            await executeTool(
                tool,
                datasetId,
                userId,
                args || {}
            );


        return res.json({

            success: true,

            tool,

            result
        });

    } catch (error) {

        console.error(
            "❌ Nexora tool error:",
            error
        );


        return res.status(500).json({

            success: false,

            message:
                error.message ||
                "Tool execution failed."
        });
    }
}


// =====================================================
// EXPORTS
// =====================================================

module.exports = {

    askNexora,

    understandDataset,

    runTool
};