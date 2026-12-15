const PROVIDERS = {
  GROQ: "groq",
  OPENAI: "openai",
  OLLAMA: "ollama",
};

/* =========================================================
   PROVIDER VALIDATION
========================================================= */

function isSupportedProvider(provider) {
  return Object.values(PROVIDERS).includes(
    String(provider || "").toLowerCase()
  );
}

/* =========================================================
   PROVIDER CONFIG
========================================================= */

function getProviderConfig(provider = process.env.AI_PROVIDER) {
  const selectedProvider = String(
    provider || PROVIDERS.GROQ
  ).toLowerCase();

  if (!isSupportedProvider(selectedProvider)) {
    throw new Error(
      `Unsupported AI provider: ${selectedProvider}`
    );
  }

  return {
    provider: selectedProvider,
    model: getDefaultModel(selectedProvider),
  };
}

/* =========================================================
   DEFAULT MODELS
========================================================= */

function getDefaultModel(provider) {
  switch (provider) {
    case PROVIDERS.GROQ:
      return (
        process.env.GROQ_MODEL ||
        "openai/gpt-oss-20b"
      );

    case PROVIDERS.OPENAI:
      return (
        process.env.OPENAI_MODEL ||
        "gpt-5.6"
      );

    case PROVIDERS.OLLAMA:
      return (
        process.env.OLLAMA_MODEL ||
        "llama3.2"
      );

    default:
      throw new Error(
        `Cannot determine model for provider: ${provider}`
      );
  }
}

/* =========================================================
   PROVIDER INTERFACE
========================================================= */

/*
 * Common provider interface:
 *
 * generate()
 * generateStructured()
 * embed()
 *
 * Provider implementations:
 *
 * providers/groqProvider.js
 * providers/openaiProvider.js
 * providers/ollamaProvider.js
 *
 * Embedding configuration is managed separately.
 */

function createProviderInterface(provider) {
  const selectedProvider = String(
    provider || ""
  ).toLowerCase();

  if (!isSupportedProvider(selectedProvider)) {
    throw new Error(
      `Unsupported AI provider: ${selectedProvider}`
    );
  }

  return {
    name: selectedProvider,

    async generate() {
      throw new Error(
        `${selectedProvider} provider does not implement generate() yet.`
      );
    },

    async generateStructured() {
      throw new Error(
        `${selectedProvider} provider does not implement generateStructured() yet.`
      );
    },

    async embed() {
      throw new Error(
        `${selectedProvider} provider does not implement embed() yet.`
      );
    },
  };
}

/* =========================================================
   PROVIDER ENVIRONMENT
========================================================= */

function getProviderEnvironment(provider) {
  const config = getProviderConfig(provider);

  switch (config.provider) {
    case PROVIDERS.GROQ:
      return {
        provider: config.provider,
        model: config.model,
        configured: Boolean(
          process.env.GROQ_API_KEY
        ),
      };

    case PROVIDERS.OPENAI:
      return {
        provider: config.provider,
        model: config.model,
        configured: Boolean(
          process.env.OPENAI_API_KEY
        ),
      };

    case PROVIDERS.OLLAMA:
      return {
        provider: config.provider,
        model: config.model,
        configured: Boolean(
          process.env.OLLAMA_BASE_URL
        ),
      };

    default:
      return {
        provider: config.provider,
        model: config.model,
        configured: false,
      };
  }
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  PROVIDERS,

  isSupportedProvider,
  getProviderConfig,
  getDefaultModel,

  createProviderInterface,
  getProviderEnvironment,
};