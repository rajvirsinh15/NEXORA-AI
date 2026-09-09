const { GoogleGenAI } = require("@google/genai");


// =====================================================
// GEMINI CONFIGURATION
// =====================================================

const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
    console.warn(
        "⚠️ GEMINI_API_KEY is not configured. Gemini AI features will not work."
    );
}

const ai = apiKey
    ? new GoogleGenAI({ apiKey })
    : null;

const GEMINI_MODEL =
    process.env.GEMINI_MODEL ||
    "gemini-3.7-flash";


// =====================================================
// VALIDATE GEMINI
// =====================================================

function validateGemini() {
    if (!ai) {
        throw new Error(
            "Gemini API key is missing. Add GEMINI_API_KEY to backend/.env"
        );
    }
}


// =====================================================
// SIMPLE TEXT GENERATION
// =====================================================

async function generateText(
    prompt,
    options = {}
) {
    validateGemini();

    if (
        !prompt ||
        typeof prompt !== "string"
    ) {
        throw new Error(
            "Gemini prompt must be a non-empty string."
        );
    }

    const interaction =
        await ai.interactions.create({
            model:
                options.model ||
                GEMINI_MODEL,

            input: prompt,

            ...(options.tools
                ? {
                    tools:
                        options.tools
                }
                : {})
        });

    return {
        text:
            interaction.output_text ||
            "",

        interactionId:
            interaction.id ||
            null,

        steps:
            interaction.steps ||
            [],

        raw:
            interaction
    };
}


// =====================================================
// CONTINUE CONVERSATION
// =====================================================

async function continueConversation(
    previousInteractionId,
    input,
    options = {}
) {
    validateGemini();

    if (!previousInteractionId) {
        throw new Error(
            "previousInteractionId is required."
        );
    }

    if (!input) {
        throw new Error(
            "Conversation input is required."
        );
    }

    const interaction =
        await ai.interactions.create({
            model:
                options.model ||
                GEMINI_MODEL,

            previous_interaction_id:
                previousInteractionId,

            input,

            ...(options.tools
                ? {
                    tools:
                        options.tools
                }
                : {})
        });

    return {
        text:
            interaction.output_text ||
            "",

        interactionId:
            interaction.id ||
            null,

        steps:
            interaction.steps ||
            [],

        raw:
            interaction
    };
}


// =====================================================
// FUNCTION-CALLING INTERACTION
// =====================================================
//
// Gemini
//    ↓
// requests Nexora function
//    ↓
// backend executes function
//    ↓
// function result returned to Gemini
//    ↓
// Gemini analyzes result
//    ↓
// final answer
//
// Supports:
// - Multiple tools
// - Multiple tool rounds
// - Conversation continuation
// - Tool execution logging
//
// =====================================================

async function runWithTools(
    input,
    tools,
    executeTool,
    options = {}
) {
    validateGemini();

    if (!input) {
        throw new Error(
            "Gemini input is required."
        );
    }

    if (
        !Array.isArray(tools) ||
        tools.length === 0
    ) {
        throw new Error(
            "At least one Gemini tool is required."
        );
    }

    if (
        typeof executeTool !== "function"
    ) {
        throw new Error(
            "executeTool function is required."
        );
    }


    // =================================================
    // FIRST REQUEST
    // =================================================

    const firstRequest = {
        model:
            options.model ||
            GEMINI_MODEL,

        input,

        tools
    };


    // =================================================
    // CONTINUE EXISTING CONVERSATION
    // =================================================

    if (
        options.previousInteractionId
    ) {
        firstRequest.previous_interaction_id =
            options.previousInteractionId;
    }


    let interaction =
        await ai.interactions.create(
            firstRequest
        );


    // =================================================
    // TOOL ROUND CONFIGURATION
    // =================================================

    const maxToolRounds =
        Number(
            options.maxToolRounds || 5
        );

    let round = 0;

    const executedTools = [];


    // =================================================
    // TOOL LOOP
    // =================================================

    while (
        round < maxToolRounds
    ) {
        round++;

        const steps =
            interaction.steps || [];


        // -------------------------------------------------
        // FIND FUNCTION CALLS
        // -------------------------------------------------

        const functionCalls =
            steps.filter(
                step =>
                    step.type ===
                    "function_call"
            );


        // -------------------------------------------------
        // GEMINI DID NOT REQUEST A TOOL
        // -------------------------------------------------

        if (
            functionCalls.length === 0
        ) {
            break;
        }


        // -------------------------------------------------
        // TOOL RESULTS
        // -------------------------------------------------

        const functionResults = [];


        // -------------------------------------------------
        // EXECUTE REQUESTED TOOLS
        // -------------------------------------------------

        for (
            const call
            of functionCalls
        ) {
            const toolName =
                call.name;

            let argumentsObject =
                call.arguments || {};


            // ---------------------------------------------
            // GEMINI MAY RETURN STRING ARGUMENTS
            // ---------------------------------------------

            if (
                typeof argumentsObject ===
                "string"
            ) {
                try {
                    argumentsObject =
                        JSON.parse(
                            argumentsObject
                        );
                } catch {
                    argumentsObject = {};
                }
            }


            console.log(
                `🤖 Gemini requested tool: ${toolName}`
            );

            console.log(
                "   Arguments:",
                JSON.stringify(
                    argumentsObject
                )
            );


            // ---------------------------------------------
            // EXECUTE TOOL
            // ---------------------------------------------

            try {
                const result =
                    await executeTool(
                        toolName,
                        argumentsObject
                    );


                executedTools.push({
                    name:
                        toolName,

                    arguments:
                        argumentsObject,

                    success:
                        true
                });


                console.log(
                    `✅ Tool completed: ${toolName}`
                );


                functionResults.push({
                    type:
                        "function_result",

                    name:
                        toolName,

                    call_id:
                        call.id,

                    result: [
                        {
                            type:
                                "text",

                            text:
                                JSON.stringify(
                                    result
                                )
                        }
                    ]
                });

            } catch (error) {

                console.error(
                    `❌ Tool ${toolName} failed:`,
                    error.message
                );


                executedTools.push({
                    name:
                        toolName,

                    arguments:
                        argumentsObject,

                    success:
                        false,

                    error:
                        error.message
                });


                // -----------------------------------------
                // SEND ERROR BACK TO GEMINI
                // -----------------------------------------

                functionResults.push({
                    type:
                        "function_result",

                    name:
                        toolName,

                    call_id:
                        call.id,

                    result: [
                        {
                            type:
                                "text",

                            text:
                                JSON.stringify({
                                    error:
                                        error.message
                                })
                        }
                    ]
                });
            }
        }


        // =================================================
        // SEND TOOL RESULTS BACK TO GEMINI
        // =================================================

        interaction =
            await ai.interactions.create({
                model:
                    options.model ||
                    GEMINI_MODEL,

                previous_interaction_id:
                    interaction.id,

                tools,

                input:
                    functionResults
            });
    }


    // =================================================
    // TOOL ROUND LIMIT WARNING
    // =================================================

    if (
        round >= maxToolRounds
    ) {
        console.warn(
            `⚠️ Gemini reached maximum tool rounds (${maxToolRounds}).`
        );
    }


    // =================================================
    // FINAL RESPONSE
    // =================================================

    return {
        text:
            interaction.output_text ||
            "",

        interactionId:
            interaction.id ||
            null,

        executedTools,

        toolRounds:
            round,

        steps:
            interaction.steps ||
            [],

        raw:
            interaction
    };
}


// =====================================================
// MODEL NAME
// =====================================================

function getModelName() {
    return GEMINI_MODEL;
}


// =====================================================
// EXPORTS
// =====================================================

module.exports = {
    generateText,
    continueConversation,
    runWithTools,
    getModelName
};