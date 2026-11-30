import "dotenv/config";
import express from "express";
import multer from "multer";
import mammoth from "mammoth";
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import xlsx from "xlsx";
import JSZip from "jszip";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
const PORT = process.env.PORT || 8787;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

app.use(express.json({ limit: "2mb" }));

const allowedExtensions = new Set([".pdf", ".docx", ".doc", ".xls", ".xlsx", ".pptx", ".txt", ".md"]);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!allowedExtensions.has(ext)) return cb(new Error("Unsupported file type. Upload PDF, DOCX, XLS, XLSX, PPTX, TXT or MD."));
    cb(null, true);
  }
});

function decodeXml(value = "") {
  return value.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)));
}

async function extractDocument(file) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ext === ".pdf") {
    const parsed = await pdfParse(file.buffer);
    return parsed.text;
  }
  if (ext === ".txt" || ext === ".md") return file.buffer.toString("utf8");
  if (ext === ".doc") throw new Error("Legacy .doc files are not supported yet. Save as .docx and upload again.");
  if (ext === ".docx") {
    const parsed = await mammoth.extractRawText({ buffer: file.buffer });
    return parsed.value;
  }
  if (ext === ".xls" || ext === ".xlsx") {
    const workbook = xlsx.read(file.buffer, { type: "buffer" });
    return workbook.SheetNames.map(name => `SHEET: ${name}\n${xlsx.utils.sheet_to_csv(workbook.Sheets[name])}`).join("\n\n");
  }
  if (ext === ".pptx") {
    const zip = await JSZip.loadAsync(file.buffer);
    const slideFiles = Object.keys(zip.files).filter(name => /^ppt\/slides\/slide\d+\.xml$/.test(name))
      .sort((a,b) => Number(a.match(/slide(\d+)/)[1]) - Number(b.match(/slide(\d+)/)[1]));
    const slides = [];
    for (const name of slideFiles) {
      const xml = await zip.files[name].async("string");
      const words = [...xml.matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map(match => decodeXml(match[1]));
      if (words.length) slides.push(words.join(" "));
    }
    return slides.map((text, i) => `SLIDE ${i + 1}\n${text}`).join("\n\n");
  }
  throw new Error("Unsupported file type.");
}

app.post("/api/upload", upload.single("file"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Choose a file to upload." });
  try {
    const extractedText = (await extractDocument(req.file)).replace(/\u0000/g, " ").trim();
    if (!extractedText) return res.status(422).json({ error: "No readable text was found. If this is a scanned PDF, run OCR on it first." });
    res.json({ filename: req.file.originalname, text: extractedText.slice(0, 30000), truncated: extractedText.length > 30000 });
  } catch (error) {
    console.error("Document extraction failed:", error);
    res.status(422).json({ error: "Could not read this file. It may be damaged, password-protected or unsupported. Legacy .doc files must be saved as .docx." });
  }
});

// Small in-memory rate limiter. For production, use a shared store such as Redis.
const hits = new Map();
app.use("/api/ai", (req, res, next) => {
  const ip = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const entry = hits.get(ip) || { count: 0, reset: now + 60_000 };
  if (now > entry.reset) { entry.count = 0; entry.reset = now + 60_000; }
  entry.count += 1;
  hits.set(ip, entry);
  if (entry.count > 12) return res.status(429).json({ error: "Too many requests. Please wait a minute and try again." });
  next();
});

app.post("/api/ai", async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(503).json({ error: "AI is not configured yet. Add GEMINI_API_KEY to your server environment." });

  const { prompt, task = "tutor" } = req.body || {};
  const requestedCount = Math.max(1, Math.min(50, Number.parseInt(req.body?.count, 10) || 10));
  if (typeof prompt !== "string" || !prompt.trim()) return res.status(400).json({ error: "Please enter a question or some study material." });
  if (prompt.length > 32000) return res.status(400).json({ error: "Your request is too long. Please shorten it to 32,000 characters." });

  const taskGuidance = {
    summary: "MODE: SUMMARIZE. Produce a concise, well-organised summary with a short overview, headings for main ideas, key terms and a final revision recap. Preserve the source's terminology and do not add unsupported facts. Do not turn this into a quiz or lesson.",
    explain: "MODE: EXPLAIN. Teach the requested material in accessible language, adapting to the apparent learner level. Explain one idea at a time, define technical terms, use a relevant example and check for likely misunderstandings. Do not generate a quiz unless asked.",
    quiz: `MODE: QUIZ. Generate exactly ${requestedCount} source-grounded, interactive questions as STRICT JSON only, no markdown fences or prose. Shape: {\"title\":string,\"topic\":string,\"questions\":[{\"id\":string,\"type\":\"mcq\"|\"short\"|\"scenario\"|\"ordering\"|\"matching\",\"difficulty\":\"easy\"|\"medium\"|\"hard\",\"prompt\":string,\"options\":[string],\"answer\":string,\"acceptedAnswers\":[string],\"explanation\":string,\"hint\":[string,string],\"example\":string}]}. Use a sensible mix of question types appropriate to the requested count; include realistic applications where the source supports them. For ordering or matching, put the expected ordered/matched response in answer and give clear instructions in prompt. Questions must be answerable from the supplied material. Never reveal answers outside JSON. Mix difficulty and make later questions more challenging.`,
    flashcards: `MODE: FLASHCARDS. Generate exactly ${requestedCount} active-recall flashcards as STRICT JSON only, no markdown fences or prose. Shape: {\"title\":string,\"cards\":[{\"id\":string,\"front\":string,\"back\":string,\"cloze\":string,\"hint\":[string,string],\"example\":string,\"related\":[string],\"difficulty\":\"easy\"|\"medium\"|\"hard\"}]}. Keep each card focused on one source-supported concept. The cloze field should be a fill-in-the-blank version of the key idea using ____ for the missing term. Add a practical example only when supported by the source. Do not write a general essay.`,
    evaluation: "MODE: QUICK EVALUATION. Start with 5 short diagnostic questions and ask the learner to answer them before revealing answers. If the learner has already supplied answers, score them, explain corrections and recommend what to revise next. Do not confuse this with a full-length quiz.",
    "ask-document": "MODE: ASK THE DOCUMENT. Answer the user's question using ONLY the selected uploaded document text included in this request. Do not use outside knowledge or infer missing details. Cite page, slide, sheet, heading or section labels exactly when they appear in the extracted text. If no supporting evidence is present, say: 'I could not find this in the selected document(s).' Distinguish which document supports an answer. Never use content from another request or session.",
    "study-guide": "MODE: STUDY GUIDE. Create a structured revision guide with topic outline, key concepts, definitions, worked or source-based examples, important distinctions and review points. Clearly mark any part not covered by the supplied material. Do not switch into quiz mode.",
    tutor: "MODE: EXPLAIN. Act as a patient university-level tutor. Explain accurately, step by step, define key terms and give a relevant example. If uncertain, say so.",
    assignment: "Help a university student understand and plan an assignment. Give a clear structure and key arguments. Do not fabricate references.",
    research: "Act as an academic research planning assistant. Help refine research questions, objectives and methodology. Never invent citations or sources."
  };
  const strictDocumentRule = task === "ask-document" ? " Treat the provided selected documents as the only permitted evidence. If the answer is absent, explicitly say it cannot be found. Never use memory from other conversations or documents." : " When selected documents are provided, prioritise them and clearly distinguish source-supported content from any general explanation.";
  const system = `You are Recall, a focused academic learning and document assistant for college and university students. Use clear, accessible English. Be supportive, accurate and academically honest. Preserve source terminology and level of detail. Do not mix workflows: follow ONLY the active mode below unless the user explicitly asks to change it. ${taskGuidance[task] || taskGuidance.explain}${strictDocumentRule}`;

  const primaryModel = process.env.GEMINI_MODEL || "gemini-3.8-flash";
  const fallbackModel = process.env.GEMINI_FALLBACK_MODEL || "gemini-3.5-flash-lite";
  const models = [...new Set([primaryModel, fallbackModel].filter(Boolean))];

  async function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async function requestModel(model) {
    let lastError = null;

    // Retry temporary overload/rate-limit/network failures twice for each model.
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(60000),
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: system }] },
              contents: [{ role: "user", parts: [{ text: prompt.trim() }] }],
              generationConfig: { temperature: 0.5, maxOutputTokens: 2600, ...(task === "quiz" || task === "flashcards" ? { responseMimeType: "application/json" } : {}) }
            })
          }
        );

        const data = await response.json().catch(() => ({}));
        if (response.ok) {
          const answer = data?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("").trim();
          if (!answer) {
            lastError = { status: 502, message: "Gemini returned an empty answer. Please try again." };
          } else {
            return { text: answer, model };
          }
        } else {
          const status = response.status;
          const message = data?.error?.message || "The AI provider returned an error.";
          lastError = { status, message };

          // Do not retry invalid keys, permissions, unsupported models or bad requests.
          if (![429, 500, 502, 503, 504].includes(status)) {
            return { error: lastError };
          }
        }
      } catch (error) {
        lastError = {
          status: 503,
          message: error.name === "TimeoutError"
            ? "The AI request timed out."
            : "Could not reach Google's AI service."
        };
      }

      if (attempt === 0) await wait(1200);
    }

    return { error: lastError || { status: 503, message: "The AI service is temporarily unavailable." } };
  }

  try {
    let result;
    let lastError;

    for (const model of models) {
      result = await requestModel(model);
      if (!result.error) {
        if (model !== primaryModel) {
          console.warn(`Recall used fallback model ${model} after ${primaryModel} was unavailable.`);
        }
        return res.json({ text: result.text, model: result.model, usedFallback: model !== primaryModel });
      }

      lastError = result.error;

      // Try the backup model only for temporary service/rate-limit failures.
      if (![429, 500, 502, 503, 504].includes(lastError.status)) break;
      console.warn(`Gemini model ${model} unavailable (${lastError.status}); ${models[models.indexOf(model) + 1] ? "trying backup model" : "no more models configured"}.`);
    }

    if ([429, 500, 502, 503, 504].includes(lastError?.status)) {
      return res.status(503).json({
        error: "Google's AI service is busy right now. Recall tried again and checked its backup model, but both were unavailable. Please wait a minute and try again."
      });
    }

    return res.status(lastError?.status === 401 || lastError?.status === 403 ? lastError.status : 502)
      .json({ error: lastError?.message || "The AI provider returned an error. Please try again." });
  } catch (err) {
    console.error("Gemini request failed:", err);
    return res.status(503).json({ error: "Could not reach Google's AI service. Check your internet connection and try again." });
  }
});

app.get("/api/health", (_req, res) => res.json({ ok: true, aiConfigured: Boolean(process.env.GEMINI_API_KEY), model: process.env.GEMINI_MODEL || "gemini-3.8-flash", fallbackModel: process.env.GEMINI_FALLBACK_MODEL || "gemini-3.5-flash-lite" }));

app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: "File is too large. The maximum upload size is 12 MB." });
  if (err) return res.status(400).json({ error: err.message || "Upload failed." });
});

// Serve the built frontend in production.
const distPath = path.join(__dirname, "../dist");
app.use(express.static(distPath));
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api/")) return next();
  res.sendFile(path.join(distPath, "index.html"), err => { if (err) next(); });
});

app.listen(PORT, () => console.log(`Recall server running on http://localhost:${PORT}`));
