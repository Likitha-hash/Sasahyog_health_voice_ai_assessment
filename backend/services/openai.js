import Groq from "groq-sdk";
import fs from "fs";

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY,
});

/*
|--------------------------------------------------------------------------
| SPEECH TO TEXT
|--------------------------------------------------------------------------
*/

export async function transcribeAudio(filePath) {
  try {
    console.log("Transcribing audio...");

    const transcription =
      await groq.audio.transcriptions.create({
        file: fs.createReadStream(filePath),
        model: "whisper-large-v3-turbo",
        response_format: "json",
      });

    const text = transcription.text || "";

    console.log("Transcription:", text);

    return text;
  } catch (error) {
    console.error(
      "STT Error:",
      error
    );

    throw new Error(
      "Failed to transcribe audio"
    );
  }
}

/*
|--------------------------------------------------------------------------
| AI CONVERSATION
|--------------------------------------------------------------------------
*/

export async function generateAIResponse(
  conversation,
  userText
) {
  try {
    console.log("Generating AI response...");

    conversation.messages.push({
      role: "user",
      content: userText,
    });

    const response =
      await groq.chat.completions.create({
        model: "openai/gpt-oss-20b",

        messages: conversation.messages,

        temperature: 0.5,

        max_completion_tokens: 250,
      });

    const aiResponse =
      response.choices?.[0]?.message?.content;

    if (!aiResponse) {
      throw new Error(
        "Groq returned an empty response"
      );
    }

    conversation.messages.push({
      role: "assistant",
      content: aiResponse,
    });

    console.log(
      "AI Response:",
      aiResponse
    );

    return aiResponse;
  } catch (error) {
    console.error(
      "LLM Error:",
      error
    );

    throw new Error(
      "Failed to generate AI response"
    );
  }
}
/*
|--------------------------------------------------------------------------
| HEALTH REPORT
|--------------------------------------------------------------------------
*/

export async function generateReport(
  conversation
) {
  try {
    console.log(
      "Generating health report..."
    );

    const transcript =
      conversation.messages
        .filter(
          (message) =>
            message.role === "user" ||
            message.role === "assistant"
        )
        .map(
          (message) =>
            `${message.role.toUpperCase()}: ${message.content}`
        )
        .join("\n");

    const prompt = `
You are a health screening report assistant.

Create a structured summary from the following conversation.

CONVERSATION:

${transcript}

Return the report with these sections:

1. Summary
2. Main Health Concern
3. Symptoms Mentioned
4. Duration
5. Severity
6. Other Relevant Information
7. Recommended Next Steps
8. Disclaimer

Important:
- Do not diagnose the user.
- Do not claim that the user has a disease.
- If information was not provided, write "Not provided".
- Keep the report clear and concise.
- This is only a basic screening summary, not medical advice.
`;

    const response =
  await groq.chat.completions.create({
    model: "openai/gpt-oss-20b",

    messages: [
      {
        role: "system",
        content:
          "You create clear, safe health screening summaries.",
      },
      {
        role: "user",
        content: prompt,
      },
    ],

    temperature: 0.3,

    max_completion_tokens: 700,
  });
  
    const report =
      response.choices?.[0]?.message?.content;

    if (!report) {
      throw new Error(
        "Groq returned an empty report"
      );
    }

    return report;
  } catch (error) {
    console.error(
      "Report Error:",
      error
    );

    throw new Error(
      "Failed to generate health report"
    );
  }
}