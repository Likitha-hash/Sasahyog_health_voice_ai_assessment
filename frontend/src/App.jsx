import { useEffect, useRef, useState } from "react";
import "./styles.css";

const WS_URL = "ws://localhost:5000/ws";

function App() {
  const [connected, setConnected] = useState(false);
  const [callActive, setCallActive] = useState(false);
  const [recording, setRecording] = useState(false);
  const [status, setStatus] = useState(
    "Ready to start"
  );

  const [messages, setMessages] = useState([]);
  const [report, setReport] = useState("");

  const wsRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);

  /*
  |--------------------------------------------------------------------------
  | CONNECT WEBSOCKET
  |--------------------------------------------------------------------------
  */

  useEffect(() => {
    const ws = new WebSocket(WS_URL);

    wsRef.current = ws;

    ws.onopen = () => {
      console.log(
        "WebSocket connected"
      );

      setConnected(true);
      setStatus("Connected");
    };

    ws.onmessage = (event) => {
      const data = JSON.parse(
        event.data
      );

      console.log(
        "Backend:",
        data
      );

      /*
      | Assistant
      */

      if (
        data.type === "assistant"
      ) {
        setMessages((previous) => [
          ...previous,
          {
            role: "assistant",
            text: data.text,
          },
        ]);

        setStatus(
          "AI is speaking..."
        );

        speak(data.text);
      }

      /*
      | User
      */

      if (data.type === "user") {
        setMessages((previous) => [
          ...previous,
          {
            role: "user",
            text: data.text,
          },
        ]);
      }

      /*
      | Status
      */

      if (data.type === "status") {
        setStatus(data.message);
      }

      /*
      | Report
      */

      if (data.type === "report") {
        setReport(data.report);
        setStatus(
          "Screening completed"
        );
      }

      /*
      | Error
      */

      if (data.type === "error") {
        setStatus(
          `Error: ${data.message}`
        );
      }
    };

    ws.onerror = (error) => {
      console.error(
        "WebSocket error:",
        error
      );

      setStatus(
        "Unable to connect to backend"
      );
    };

    ws.onclose = () => {
      setConnected(false);
      setStatus(
        "Backend connection closed"
      );
    };

    return () => {
      ws.close();
    };
  }, []);

  /*
  |--------------------------------------------------------------------------
  | BROWSER TEXT TO SPEECH
  |--------------------------------------------------------------------------
  */

  function speak(text) {
    if (!("speechSynthesis" in window)) {
      console.warn(
        "Speech synthesis is not supported."
      );

      setStatus(
        "AI response received. Browser voice is unavailable."
      );

      return;
    }

    window.speechSynthesis.cancel();

    const utterance =
      new SpeechSynthesisUtterance(text);

    utterance.lang = "en-IN";
    utterance.rate = 0.95;
    utterance.pitch = 1;

    utterance.onend = () => {
      setStatus(
        "Your turn — press Record and speak"
      );
    };

    utterance.onerror = () => {
      setStatus(
        "AI response received"
      );
    };

    window.speechSynthesis.speak(
      utterance
    );
  }

  /*
  |--------------------------------------------------------------------------
  | START CALL
  |--------------------------------------------------------------------------
  */

  function startCall() {
    if (
      !wsRef.current ||
      wsRef.current.readyState !==
        WebSocket.OPEN
    ) {
      setStatus(
        "Backend is not connected"
      );

      return;
    }

    setMessages([]);
    setReport("");
    setCallActive(true);

    wsRef.current.send(
      JSON.stringify({
        type: "start",
      })
    );
  }

  /*
  |--------------------------------------------------------------------------
  | START RECORDING
  |--------------------------------------------------------------------------
  */

  async function startRecording() {
    try {
      if (!callActive) {
        setStatus(
          "Start the call first"
        );

        return;
      }

      const stream =
        await navigator.mediaDevices.getUserMedia(
          {
            audio: true,
          }
        );

      const recorder =
        new MediaRecorder(stream, {
          mimeType:
            "audio/webm",
        });

      chunksRef.current = [];

      recorder.ondataavailable =
        (event) => {
          if (
            event.data.size > 0
          ) {
            chunksRef.current.push(
              event.data
            );
          }
        };

      recorder.onstop =
        async () => {
          stream
            .getTracks()
            .forEach((track) =>
              track.stop()
            );

          const blob =
            new Blob(
              chunksRef.current,
              {
                type: "audio/webm",
              }
            );

          const buffer =
            await blob.arrayBuffer();

          const bytes =
            new Uint8Array(buffer);

          let binary = "";

          for (
            let i = 0;
            i < bytes.length;
            i++
          ) {
            binary += String.fromCharCode(
              bytes[i]
            );
          }

          const base64 =
            btoa(binary);

          if (
            wsRef.current &&
            wsRef.current.readyState ===
              WebSocket.OPEN
          ) {
            wsRef.current.send(
              JSON.stringify({
                type: "audio",
                audio: base64,
              })
            );

            setStatus(
              "Processing your response..."
            );
          }
        };

      mediaRecorderRef.current =
        recorder;

      recorder.start();

      setRecording(true);

      setStatus(
        "Listening... Press Stop Recording when finished."
      );
    } catch (error) {
      console.error(
        "Microphone error:",
        error
      );

      setStatus(
        "Microphone permission is required."
      );
    }
  }

  /*
  |--------------------------------------------------------------------------
  | STOP RECORDING
  |--------------------------------------------------------------------------
  */

  function stopRecording() {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !==
        "inactive"
    ) {
      mediaRecorderRef.current.stop();
      setRecording(false);
    }
  }

  /*
  |--------------------------------------------------------------------------
  | END CALL
  |--------------------------------------------------------------------------
  */

  function endCall() {
    if (
      wsRef.current &&
      wsRef.current.readyState ===
        WebSocket.OPEN
    ) {
      wsRef.current.send(
        JSON.stringify({
          type: "end",
        })
      );
    }

    setCallActive(false);
    setRecording(false);

    window.speechSynthesis?.cancel();

    setStatus(
      "Generating health report..."
    );
  }

  return (
    <div className="app">
      <div className="card">
        <div className="header">
          <div>
            <h1>
              Sasahyog Health Voice AI
            </h1>

            <p>
              AI-powered basic health
              screening assistant
            </p>
          </div>

          <div
            className={
              connected
                ? "connection online"
                : "connection"
            }
          >
            {connected
              ? "● Connected"
              : "● Offline"}
          </div>
        </div>

        <div className="status">
          <strong>Status:</strong>{" "}
          {status}
        </div>

        <div className="controls">
          {!callActive ? (
            <button
              className="start"
              onClick={startCall}
              disabled={!connected}
            >
              🎙️ Start Call
            </button>
          ) : (
            <>
              {!recording ? (
                <button
                  className="record"
                  onClick={
                    startRecording
                  }
                >
                  🎤 Record Response
                </button>
              ) : (
                <button
                  className="stop"
                  onClick={
                    stopRecording
                  }
                >
                  ⏹ Stop Recording
                </button>
              )}

              <button
                className="end"
                onClick={endCall}
              >
                End Call
              </button>
            </>
          )}
        </div>

        <div className="conversation">
          <h2>
            Conversation
          </h2>

          {messages.length ===
          0 ? (
            <p className="empty">
              Start the call to begin
              your health screening.
            </p>
          ) : (
            messages.map(
              (message, index) => (
                <div
                  key={index}
                  className={`message ${message.role}`}
                >
                  <strong>
                    {message.role ===
                    "assistant"
                      ? "AI"
                      : "You"}
                  </strong>

                  <p>
                    {message.text}
                  </p>
                </div>
              )
            )
          )}
        </div>

        {report && (
          <div className="report">
            <h2>
              📋 Health Screening
              Report
            </h2>

            <pre>
              {report}
            </pre>

            <p className="disclaimer">
              This report is a basic
              screening summary and
              is not a medical
              diagnosis. Please
              consult a qualified
              healthcare professional
              for medical advice.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;