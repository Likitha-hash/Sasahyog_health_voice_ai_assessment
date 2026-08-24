import "dotenv/config";

import express from "express";
import cors from "cors";
import multer from "multer";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocketServer } from "ws";

import {
  generateAIResponse,
  transcribeAudio,
  generateReport,
} from "./services/openai.js";

import {
  createConversation,
} from "./services/conversation.js";

/*
|--------------------------------------------------------------------------
| BASIC CONFIGURATION
|--------------------------------------------------------------------------
*/

const app = express();

const PORT = process.env.PORT || 5000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/*
|--------------------------------------------------------------------------
| CHECK GROQ API KEY
|--------------------------------------------------------------------------
*/

if (!process.env.GROQ_API_KEY) {
  console.error(
    "ERROR: GROQ_API_KEY is missing."
  );

  console.error(
    "Create backend/.env and add:"
  );

  console.error(
    "GROQ_API_KEY=your_groq_key_here"
  );

  process.exit(1);
}

console.log("Groq API key loaded successfully.");

/*
|--------------------------------------------------------------------------
| MIDDLEWARE
|--------------------------------------------------------------------------
*/

app.use(cors());

app.use(express.json());

/*
|--------------------------------------------------------------------------
| UPLOAD DIRECTORY
|--------------------------------------------------------------------------
*/

const uploadDirectory = path.join(
  __dirname,
  "uploads"
);

if (!fs.existsSync(uploadDirectory)) {
  fs.mkdirSync(uploadDirectory, {
    recursive: true,
  });
}

/*
|--------------------------------------------------------------------------
| MULTER
|--------------------------------------------------------------------------
*/

const upload = multer({
  dest: uploadDirectory,
});

/*
|--------------------------------------------------------------------------
| HEALTH CHECK
|--------------------------------------------------------------------------
*/

app.get("/", (req, res) => {
  res.json({
    success: true,
    message:
      "Sasahyog Health Voice AI backend is running.",
  });
});

/*
|--------------------------------------------------------------------------
| API HEALTH CHECK
|--------------------------------------------------------------------------
*/

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    status: "healthy",
    service: "Sasahyog Health Voice AI",
    aiProvider: "Groq",
  });
});

/*
|--------------------------------------------------------------------------
| HEALTH REPORT API
|--------------------------------------------------------------------------
*/

app.post("/api/report", async (req, res) => {
  try {
    const conversation =
      req.body.conversation;

    if (!conversation) {
      return res.status(400).json({
        success: false,
        message:
          "Conversation is required.",
      });
    }

    const report =
      await generateReport(
        conversation
      );

    return res.json({
      success: true,
      report,
    });
  } catch (error) {
    console.error(
      "Report API Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Unable to generate health report.",
    });
  }
});

/*
|--------------------------------------------------------------------------
| HTTP SERVER
|--------------------------------------------------------------------------
*/

const server = app.listen(
  PORT,
  () => {
    console.log(
      `Backend running at http://localhost:${PORT}`
    );
  }
);

/*
|--------------------------------------------------------------------------
| WEBSOCKET SERVER
|--------------------------------------------------------------------------
*/

const wss = new WebSocketServer({
  server,
  path: "/ws",
});

/*
|--------------------------------------------------------------------------
| WEBSOCKET CONNECTION
|--------------------------------------------------------------------------
*/

wss.on("connection", (ws) => {
  console.log(
    "WebSocket client connected."
  );

  /*
  |--------------------------------------------------------------------------
  | CREATE CONVERSATION
  |--------------------------------------------------------------------------
  */

  const conversation =
    createConversation();

  /*
  |--------------------------------------------------------------------------
  | CONNECTION MESSAGE
  |--------------------------------------------------------------------------
  */

  ws.send(
    JSON.stringify({
      type: "connected",
      message:
        "Connected successfully.",
    })
  );

  /*
  |--------------------------------------------------------------------------
  | MESSAGE HANDLER
  |--------------------------------------------------------------------------
  */

  ws.on("message", async (rawMessage) => {
    try {
      const message = JSON.parse(
        rawMessage.toString()
      );

      /*
      |--------------------------------------------------------------------------
      | START CALL
      |--------------------------------------------------------------------------
      */

      if (message.type === "start") {
        console.log(
          "Health screening call started."
        );

        const greeting =
          "Hello! I'm your health screening assistant. I'll ask you a few basic questions. May I know your name?";

        /*
        | Store AI greeting
        */

        conversation.messages.push({
          role: "assistant",
          content: greeting,
        });

        /*
        | Send greeting to frontend
        |
        | TTS is handled by browser
        */

        ws.send(
          JSON.stringify({
            type: "assistant",
            text: greeting,
          })
        );

        return;
      }

      /*
      |--------------------------------------------------------------------------
      | AUDIO MESSAGE
      |--------------------------------------------------------------------------
      */

      if (message.type === "audio") {
        console.log(
          "Audio received from frontend."
        );

        /*
        |--------------------------------------------------------------------------
        | CHECK AUDIO
        |--------------------------------------------------------------------------
        */

        if (!message.audio) {
          ws.send(
            JSON.stringify({
              type: "error",
              message:
                "No audio received. Please try again.",
            })
          );

          return;
        }

        /*
        |--------------------------------------------------------------------------
        | CONVERT BASE64 TO BUFFER
        |--------------------------------------------------------------------------
        */

        let audioBuffer;

        try {
          audioBuffer = Buffer.from(
            message.audio,
            "base64"
          );
        } catch (error) {
          console.error(
            "Audio conversion error:",
            error
          );

          ws.send(
            JSON.stringify({
              type: "error",
              message:
                "Invalid audio data.",
            })
          );

          return;
        }

        /*
        |--------------------------------------------------------------------------
        | SAVE TEMP AUDIO FILE
        |--------------------------------------------------------------------------
        */

        const fileName =
          `audio-${Date.now()}.webm`;

        const filePath =
          path.join(
            uploadDirectory,
            fileName
          );

        fs.writeFileSync(
          filePath,
          audioBuffer
        );

        console.log(
          `Audio saved: ${fileName}`
        );

        /*
        |--------------------------------------------------------------------------
        | STATUS
        |--------------------------------------------------------------------------
        */

        ws.send(
          JSON.stringify({
            type: "status",
            message:
              "Understanding your response...",
          })
        );

        /*
        |--------------------------------------------------------------------------
        | SPEECH TO TEXT
        |--------------------------------------------------------------------------
        */

        let userText;

        try {
          userText =
            await transcribeAudio(
              filePath
            );
        } catch (error) {
          console.error(
            "Transcription failed:",
            error
          );

          ws.send(
            JSON.stringify({
              type: "error",
              message:
                "I couldn't understand your voice. Please try speaking again.",
            })
          );

          removeFile(filePath);

          return;
        }

        /*
        |--------------------------------------------------------------------------
        | CHECK EMPTY TRANSCRIPTION
        |--------------------------------------------------------------------------
        */

        if (
          !userText ||
          userText.trim() === ""
        ) {
          ws.send(
            JSON.stringify({
              type: "error",
              message:
                "I couldn't hear that clearly. Please try again.",
            })
          );

          removeFile(filePath);

          return;
        }

        userText =
          userText.trim();

        console.log(
          "User said:",
          userText
        );

        /*
        |--------------------------------------------------------------------------
        | SEND USER TEXT TO FRONTEND
        |--------------------------------------------------------------------------
        */

        ws.send(
          JSON.stringify({
            type: "user",
            text: userText,
          })
        );

        /*
        |--------------------------------------------------------------------------
        | AI PROCESSING STATUS
        |--------------------------------------------------------------------------
        */

        ws.send(
          JSON.stringify({
            type: "status",
            message:
              "AI is preparing a response...",
          })
        );

        /*
        |--------------------------------------------------------------------------
        | GENERATE AI RESPONSE
        |--------------------------------------------------------------------------
        */

        let aiResponse;

        try {
          aiResponse =
            await generateAIResponse(
              conversation,
              userText
            );
        } catch (error) {
          console.error(
            "AI response failed:",
            error
          );

          ws.send(
            JSON.stringify({
              type: "error",
              message:
                "The AI could not generate a response. Please try again.",
            })
          );

          removeFile(filePath);

          return;
        }

        /*
        |--------------------------------------------------------------------------
        | SEND AI RESPONSE
        |--------------------------------------------------------------------------
        |
        | Browser will use SpeechSynthesis
        | to speak this text.
        */

        ws.send(
          JSON.stringify({
            type: "assistant",
            text: aiResponse,
          })
        );

        /*
        |--------------------------------------------------------------------------
        | DELETE TEMP AUDIO
        |--------------------------------------------------------------------------
        */

        removeFile(filePath);

        return;
      }

      /*
      |--------------------------------------------------------------------------
      | END CALL
      |--------------------------------------------------------------------------
      */

      if (message.type === "end") {
        console.log(
          "Health screening call ended."
        );

        /*
        |--------------------------------------------------------------------------
        | STATUS
        |--------------------------------------------------------------------------
        */

        ws.send(
          JSON.stringify({
            type: "status",
            message:
              "Generating your health screening report...",
          })
        );

        /*
        |--------------------------------------------------------------------------
        | GENERATE REPORT
        |--------------------------------------------------------------------------
        */

        let report;

        try {
          report =
            await generateReport(
              conversation
            );
        } catch (error) {
          console.error(
            "Report generation failed:",
            error
          );

          /*
          | Graceful fallback
          */

          report = `
Health Screening Report

Summary:
The screening call ended before enough information could be collected.

Main Concern:
Not provided.

Symptoms:
Not provided.

Duration:
Not provided.

Severity:
Not provided.

Other Information:
Not provided.

Recommended Next Steps:
Please consult a qualified healthcare professional for further evaluation.

Disclaimer:
This report is for basic health screening purposes only and is not a medical diagnosis.
`;
        }

        /*
        |--------------------------------------------------------------------------
        | SEND REPORT
        |--------------------------------------------------------------------------
        */

        ws.send(
          JSON.stringify({
            type: "report",
            report,
          })
        );

        return;
      }

      /*
      |--------------------------------------------------------------------------
      | UNKNOWN MESSAGE
      |--------------------------------------------------------------------------
      */

      ws.send(
        JSON.stringify({
          type: "error",
          message:
            "Unknown message type.",
        })
      );
    } catch (error) {
      /*
      |--------------------------------------------------------------------------
      | GLOBAL WEBSOCKET ERROR
      |--------------------------------------------------------------------------
      */

      console.error(
        "WebSocket processing error:",
        error
      );

      ws.send(
        JSON.stringify({
          type: "error",
          message:
            "Something went wrong. Please try again.",
        })
      );
    }
  });

  /*
  |--------------------------------------------------------------------------
  | WEBSOCKET CLOSE
  |--------------------------------------------------------------------------
  */

  ws.on("close", () => {
    console.log(
      "WebSocket client disconnected."
    );
  });

  /*
  |--------------------------------------------------------------------------
  | WEBSOCKET ERROR
  |--------------------------------------------------------------------------
  */

  ws.on("error", (error) => {
    console.error(
      "WebSocket error:",
      error
    );
  });
});

/*
|--------------------------------------------------------------------------
| DELETE TEMPORARY FILE
|--------------------------------------------------------------------------
*/

function removeFile(filePath) {
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);

      console.log(
        `Temporary audio deleted: ${filePath}`
      );
    }
  } catch (error) {
    console.error(
      "Could not delete temporary file:",
      error
    );
  }
}

/*
|--------------------------------------------------------------------------
| SERVER ERROR HANDLING
|--------------------------------------------------------------------------
*/

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(
      `Port ${PORT} is already in use.`
    );

    console.error(
      "Stop the other Node.js process or use another PORT."
    );
  } else {
    console.error(
      "Server error:",
      error
    );
  }
});