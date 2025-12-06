import OpenAI from "openai";
import Anthropic from "@anthropic-ai/sdk";

export type AIProvider = "openai" | "anthropic";

export interface AIConfig {
  provider: AIProvider;
  apiKey: string;
  model?: string;
}

export class AIService {
  private openaiClient: OpenAI | null = null;
  private anthropicClient: Anthropic | null = null;
  private provider: AIProvider;
  private model: string;

  constructor(config: AIConfig) {
    this.provider = config.provider;
    this.model = config.model || this.getDefaultModel(config.provider);

    if (config.provider === "openai") {
      if (!config.apiKey) {
        throw new Error("OpenAI API key is required");
      }
      this.openaiClient = new OpenAI({
        apiKey: config.apiKey,
      });
    } else if (config.provider === "anthropic") {
      if (!config.apiKey) {
        throw new Error("Anthropic API key is required");
      }
      this.anthropicClient = new Anthropic({
        apiKey: config.apiKey,
      });
    } else {
      throw new Error(`Unsupported AI provider: ${config.provider}`);
    }
  }

  private getDefaultModel(provider: AIProvider): string {
    switch (provider) {
      case "openai":
        return "gpt-4-turbo-preview";
      case "anthropic":
        return "claude-3-5-sonnet-20241022";
      default:
        throw new Error(`Unsupported provider: ${provider}`);
    }
  }

  /**
   * Generate a completion using the configured AI provider
   */
  async generateCompletion(
    prompt: string,
    systemPrompt?: string
  ): Promise<string> {
    try {
      if (this.provider === "openai" && this.openaiClient) {
        const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] =
          [];

        if (systemPrompt) {
          messages.push({ role: "system", content: systemPrompt });
        }

        messages.push({ role: "user", content: prompt });

        const response = await this.openaiClient.chat.completions.create({
          model: this.model,
          messages,
          temperature: 0.3, // Lower temperature for more structured output
          response_format: { type: "json_object" }, // Force JSON response
        });

        console.log("OpenAI response:", response.choices[0]?.message);

        const content = response.choices[0]?.message?.content;
        if (!content) {
          throw new Error("No content received from OpenAI");
        }
        return content;
      } else if (this.provider === "anthropic" && this.anthropicClient) {
        // For Anthropic, we need to explicitly request JSON in the prompt
        const enhancedPrompt =
          prompt +
          "\n\nIMPORTANT: Respond with ONLY valid JSON. Do not include any markdown formatting, code blocks, or explanatory text. Return only the JSON object.";

        const messages: Anthropic.MessageParam[] = [
          {
            role: "user",
            content: enhancedPrompt,
          },
        ];

        const enhancedSystemPrompt = systemPrompt
          ? systemPrompt +
            "\n\nCRITICAL: You must respond with ONLY valid JSON. No markdown, no code blocks, no explanations. Just the raw JSON object."
          : "You must respond with ONLY valid JSON. No markdown, no code blocks, no explanations. Just the raw JSON object.";

        const response = await this.anthropicClient.messages.create({
          model: this.model,
          max_tokens: 4096,
          system: enhancedSystemPrompt,
          messages,
          temperature: 0.3,
        });

        const content = response.content[0];
        if (content.type !== "text") {
          throw new Error("Unexpected response type from Anthropic");
        }
        return content.text;
      } else {
        throw new Error("AI client not initialized");
      }
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`AI service error: ${error.message}`);
      }
      throw new Error("Unknown error in AI service");
    }
  }

  /**
   * Create a new AIService instance from environment variables
   */
  static fromEnvironment(): AIService {
    const provider = (
      process.env.AI_PROVIDER || "openai"
    ).toLowerCase() as AIProvider;

    if (provider !== "openai" && provider !== "anthropic") {
      throw new Error(
        `Invalid AI_PROVIDER: ${provider}. Must be 'openai' or 'anthropic'`
      );
    }

    const apiKey =
      provider === "openai"
        ? process.env.OPENAI_API_KEY
        : process.env.ANTHROPIC_API_KEY;

    if (!apiKey) {
      throw new Error(
        `API key not found. Please set ${
          provider === "openai" ? "OPENAI_API_KEY" : "ANTHROPIC_API_KEY"
        } in your environment variables`
      );
    }

    const model = process.env.AI_MODEL;

    return new AIService({
      provider,
      apiKey,
      model,
    });
  }
}
