import express from "express";
import path from "path";
import dotenv from "dotenv";
import nodemailer from "nodemailer";
import pdfParse from "pdf-parse";
import mammoth from "mammoth";
import { GoogleGenAI } from "@google/genai";
import { createServer as createViteServer } from "vite";

// Load environment variables from the project root. dotenv only reads `.env`
// by default, while the README also mentions `.env.local`.
dotenv.config({ path: path.resolve(process.cwd(), ".env") });
dotenv.config({ path: path.resolve(process.cwd(), ".env.local"), override: true });

const PORT = 3000;

function getGeminiApiKey(): string | undefined {
  const key = process.env.GEMINI_API_KEY?.trim();
  return key || undefined;
}

function getSmtpConfig() {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const from = process.env.SMTP_FROM?.trim() || user;
  const secure = process.env.SMTP_SECURE === "true" || port === 465;

  console.log("DEBUG SMTP Config:", { host: !!host, port, user: !!user, pass: !!pass, from: !!from });

  if (!host || !user || !pass || !from) return null;

  return { host, port, secure, user, pass, from };
}

function extractSubjectAndBody(emailText: string, fallbackSubject: string) {
  const subjectMatch = emailText.match(/^Subject:\s*(.+)$/im);
  const subject = subjectMatch?.[1]?.trim() || fallbackSubject;
  const body = emailText.replace(/^Subject:\s*.+\r?\n?/im, "").trim();

  return { subject, body };
}

// Lazy initialization of GoogleGenAI
let aiInstance: GoogleGenAI | null = null;
function getGemini(): GoogleGenAI {
  if (!aiInstance) {
    const key = getGeminiApiKey();
    if (!key) {
      console.warn("Warning: GEMINI_API_KEY environment variable is missing.");
    }
    // Instantiate with standard named parameters and telemetry user-agent
    aiInstance = new GoogleGenAI({
      apiKey: key || "PLACEHOLDER_KEY",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiInstance;
}

// Return ordered list of preferred Gemini models. Can be overridden via env GEMINI_MODELS
function getPreferredModels(): string[] {
  const env = process.env.GEMINI_MODELS?.trim();
  if (env) return env.split(",").map((s) => s.trim()).filter(Boolean);
  // sensible defaults from newer->older
  return [
    "gemini-3.5-flash",
    "gemini-2.5-flash",
    "gemini-2.5-pro",
    "gemini-2-flash",
    "gemini-2-flash-lite",
  ];
}

function isRetryableGenaiError(err: any) {
  if (!err) return false;
  const msg = (err.message || String(err)).toLowerCase();
  // common transient / quota / rate limit indicators
  return msg.includes("rate") || msg.includes("quota") || msg.includes("limit") || msg.includes("429") || msg.includes("tokens") || msg.includes("exhaust") || msg.includes("throttl");
}

async function generateWithModelFallback(ai: GoogleGenAI, callOpts: { contents: any; config?: any; }): Promise<any> {
  const models = getPreferredModels();
  let lastErr: any = null;

  for (const model of models) {
    try {
      const opts: any = { ...callOpts, model };
      // For compatibility: pass model at top level if library expects
      if (!opts.config) opts.config = undefined;
      const result = await ai.models.generateContent(opts as any);
      return result;
    } catch (err: any) {
      lastErr = err;
      console.warn(`Model ${model} failed:`, err?.message || err);
      if (!isRetryableGenaiError(err)) {
        // Not retryable — rethrow immediately
        throw err;
      }
      // else try next model
    }
  }

  // all models failed — throw last
  throw lastErr || new Error("All models failed");
}

async function extractCvText(base64Data: string, contentType: string): Promise<string> {
  if (!base64Data) {
    return "";
  }

  const buffer = Buffer.from(base64Data, "base64");
  try {
    if (contentType === "application/pdf" || contentType === "application/x-pdf" || contentType === "application/octet-stream") {
      const data = await pdfParse(buffer as any);
      return data.text || "";
    }

    if (contentType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" || contentType === "application/msword") {
      const result = await mammoth.extractRawText({ buffer });
      return result.value || "";
    }
  } catch (err) {
    console.warn("CV text extraction failed for contentType:", contentType, err);
  }

  return buffer.toString("utf-8");
}

function normalizeText(text: string) {
  return text.replace(/\r\n/g, "\n").replace(/\s+/g, " ").trim();
}

function computeLocalAtsScore(cvText: string, jdText: string, fileName: string, profile: any) {
  const normalizedCv = normalizeText(cvText.toLowerCase());
  const normalizedJd = normalizeText(jdText || "").toLowerCase();

  const headings = ["summary", "skills", "experience", "education", "projects"];
  const structureScore = headings.reduce((acc, heading) => (normalizedCv.includes(heading) ? acc + 5 : acc), 0);

  const contactScore = Number(/\S+@\S+\.\S+/.test(normalizedCv)) * 4 + Number(/[\+\d][\d\s\-]{7,}/.test(normalizedCv)) * 4 + Number(/linkedin\.com|github\.com/.test(normalizedCv)) * 4;
  const nameScore = /[A-Za-z]+\s+[A-Za-z]+/.test(profile?.name || "") ? 3 : 0;
  const totalContact = Math.min(15, contactScore + nameScore);

  const jdKeywords = Array.from(new Set((normalizedJd.match(/\b[a-z]{4,}\b/g) || []).filter((word) => word.length > 3)));
  const matchedKeywords = jdKeywords.filter((keyword) => normalizedCv.includes(keyword));
  const matchRatio = jdKeywords.length ? (matchedKeywords.length / jdKeywords.length) * 100 : 0;
  let keywordScore = 0;
  if (matchRatio >= 80) keywordScore = 20;
  else if (matchRatio >= 60) keywordScore = 14;
  else if (matchRatio >= 40) keywordScore = 8;

  const actionVerbMatches = (normalizedCv.match(/\b(developed|built|led|managed|designed|implemented|created|optimized|launched|improved)\b/g) || []).length;
  const qualityScore = Number(actionVerbMatches > 0) * 5 + Number(/\d+/.test(normalizedCv)) * 5 + (normalizedCv.match(/responsible for|worked on|helped with/) ? 0 : 5) + (normalizedCv.includes("summary") ? 5 : 0);
  const qualityScoreClamped = Math.min(20, qualityScore);

  const skillsSection = normalizedCv.split(/skills[:\n]/)[1] || "";
  const skillTokens = Array.from(new Set((skillsSection.match(/\b[a-zA-Z\-\+\.]{2,}\b/g) || []).filter((t) => t.length > 1)));
  const skillsScore = Math.min(5, skillTokens.length >= 6 ? 5 : 0) + (jdKeywords.length && skillTokens.length ? (skillTokens.filter((term) => normalizedJd.includes(term)).length / Math.max(1, skillTokens.length) >= 0.5 ? 5 : 0) : 0);

  const formattingScore = !/\|/.test(cvText) ? 2 : 0;
  const noImagesScore = 2;
  const singleColumnScore = !/\t/.test(cvText) ? 2 : 0;
  const contactPlacementScore = 2;
  const formattingTotal = formattingScore + noImagesScore + singleColumnScore + contactPlacementScore;

  let bonus = 0;
  if (/linkedin\.com|github\.com/.test(normalizedCv)) bonus += 3;
  if (/final|v2|copy/i.test(fileName)) bonus -= 3;
  const wordCount = normalizedCv.split(/\s+/).length;
  if (wordCount < 300) bonus -= 5;
  if (wordCount > 1000 && /junior|entry level|intern/i.test(normalizedJd + normalizedCv)) bonus -= 3;
  if (/(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/.test(cvText) && /(\w+\s+\d{1,2},\s*\d{4})/.test(cvText)) bonus -= 2;

  const total = Math.max(0, Math.min(100, structureScore + totalContact + keywordScore + qualityScoreClamped + skillsScore + formattingTotal + bonus));
  const band = total >= 85 ? "Excellent" : total >= 70 ? "Good" : total >= 50 ? "Average" : "Poor";

  const missing = [];
  if (!normalizedCv.includes("summary")) missing.push("Add a Summary section.");
  if (!normalizedCv.includes("skills")) missing.push("Add a Skills section.");
  if (!normalizedCv.includes("experience")) missing.push("Add an Experience section.");
  if (!normalizedCv.includes("education")) missing.push("Add an Education section.");
  if (!normalizedCv.includes("projects")) missing.push("Add a Projects section.");
  if (!/\S+@\S+\.\S+/.test(normalizedCv)) missing.push("Add email address to contact info.");
  if (!/[\+\d][\d\s\-]{7,}/.test(normalizedCv)) missing.push("Add a phone number.");
  if (!/linkedin\.com|github\.com/.test(normalizedCv)) missing.push("Add a LinkedIn or GitHub URL.");
  if (jdKeywords.length && matchRatio < 80) missing.push("Improve keyword match against the job description.");
  if (!actionVerbMatches) missing.push("Use stronger action verbs like Developed, Built, Led, Managed.");
  if (!/\d+/.test(normalizedCv)) missing.push("Add at least one quantified achievement.");
  if (/responsible for|worked on|helped with/.test(normalizedCv)) missing.push("Avoid weak phrases like 'Responsible for', 'Worked on', or 'Helped with'.");

  return {
    totalScore: total,
    scoreDetails: {
      structure: structureScore,
      contact: totalContact,
      keywordMatch: keywordScore,
      quality: qualityScoreClamped,
      skills: skillsScore,
      formatting: formattingTotal,
      bonus,
    },
    band,
    missing,
    recommendations: missing.slice(0, 5),
    wordCount,
  };
}

async function evaluateAtsScore(cvText: string, jdText: string, fileName: string, profile: any) {
  const key = getGeminiApiKey();
  if (!key) {
    return computeLocalAtsScore(cvText, jdText, fileName, profile);
  }

  const prompt = `You are an ATS evaluation assistant. Score the resume content below against the ATS scoring rules. Return valid JSON only.

CV text:
${cvText.slice(0, 4000)}

Job Description:
${jdText.slice(0, 2000)}

Rules:
1) Structure & Sections — 25 points
  - Check for headings: Summary, Skills, Experience, Education, Projects (5 points each)
2) Contact Info — 15 points
  - Name detected = 3
  - Email present = 4
  - Phone present = 4
  - LinkedIn or GitHub URL = 4
3) Keyword Match — 20 points
  - ≥80% = 20
  - 60–79% = 14
  - 40–59% = 8
  - <40% = 0
4) Content Quality — 20 points
  - Action verbs present = 5
  - Quantified achievements = 5
  - No weak phrases = 5
  - Summary length 2–4 lines = 5
5) Tech Skills Auto-Detection — 10 points
  - 6+ technologies/tools in Skills section = 5
  - Skills match ≥50% of JD tech terms = 5
6) Formatting Safety — 10 points
  - No tables = 2
  - No images / icons = 2
  - Single-column layout = 2
  - Contact not in header/footer = 2
  - PDF or clean DOCX format = 2

Bonus/Penalties:
  - GitHub or Portfolio links present = +3
  - Bad filename (final, v2, copy) = -3
  - CV too short (< 300 words) = -5
  - CV too long for junior (> 1000 words) = -3
  - Mixed date formats = -2

Output:
{
  "totalScore": number,
  "band": "Excellent" | "Good" | "Average" | "Poor",
  "scoreDetails": { "structure": number, "contact": number, "keywordMatch": number, "quality": number, "skills": number, "formatting": number, "bonus": number },
  "missing": string[],
  "recommendations": string[]
}
`;

  const ai = getGemini();
  const response = await generateWithModelFallback(ai, { contents: prompt, config: { responseMimeType: "application/json" } });

  const text = response.text?.trim() || "";
  try {
    return JSON.parse(text);
  } catch (err) {
    console.warn("ATS AI response parse failed, falling back to local score", err, text);
    return computeLocalAtsScore(cvText, jdText, fileName, profile);
  }
}

function transformEmailLocally(emailText: string, mode: "shorten" | "polite" | "more") {
  const preserveSubject = emailText.split(/\r?\n/).filter((line) => line.toLowerCase().startsWith("subject:") || line.trim() === "" || !line.startsWith("Subject:") );
  const body = emailText.replace(/^Subject:.*\r?\n/i, "").trim();
  const sentences = body.split(/(?<=[.!?])\s+/).filter(Boolean);
  let transformed = body;

  if (mode === "shorten") {
    const firstLines = body.split(/\r?\n/).filter((line) => line.trim());
    transformed = firstLines.slice(0, 4).join(" ");
    if (!/[.!?]$/.test(transformed)) {
      transformed = transformed.replace(/\s+$/, "") + ".";
    }
  } else if (mode === "polite") {
    transformed = body
      .replace(/I am writing to express my enthusiastic interest in/i, "I am writing to express my sincere interest in")
      .replace(/I would love to bring/i, "I would be delighted to bring")
      .replace(/I am excited about/i, "I am genuinely excited about")
      .replace(/I have attached my CV for your review\./i, "Please find my CV attached for your review.")
      .replace(/I look forward to the possibility of discussing how my experience aligns with your goals\./i, "I welcome the opportunity to discuss how my experience aligns with your goals.");
  } else if (mode === "more") {
    const extraSentence = "I also enjoy working closely with teams to refine product direction and deliver results that support strong business outcomes.";
    if (sentences.length > 0) {
      transformed = body.trim();
      if (!transformed.endsWith(".")) transformed += ".";
      transformed += ` ${extraSentence}`;
    } else {
      transformed = `${body} ${extraSentence}`;
    }
  }

  return emailText.replace(body, transformed);
}

async function transformEmailDraft(emailText: string, mode: "shorten" | "polite" | "more") {
  const key = getGeminiApiKey();
  if (!key) {
    return { emailText: transformEmailLocally(emailText, mode), message: "Draft updated locally without Gemini." };
  }

  const modePrompt =
    mode === "shorten"
      ? "Shorten the following cover email to 3-4 concise lines while preserving the subject line, greeting, and professional signature."
      : mode === "polite"
      ? "Reword the following cover email to sound more polite and courteous while preserving the subject line, greeting, and professional signature."
      : "Expand the following cover email by adding one or two additional professional sentences, while preserving the subject line, greeting, and signature.";

  const prompt = `${modePrompt}\n\nEmail draft:\n${emailText}`;
  const ai = getGemini();
  const response = await generateWithModelFallback(ai, { contents: prompt });
  return { emailText: response.text || emailText, message: "Draft updated successfully." };
}

async function startServer() {
  const app = express();

  // Middleware to handle large bodies (since screenshots are base64-encoded)
  app.use(express.json({ limit: "15mb" }));
  app.use(express.urlencoded({ limit: "15mb", extended: true }));

  // API: Health probe
  app.get("/api/health", (req, res) => {
    res.json({ status: "healthy", timestamp: new Date().toISOString() });
  });

  // API: Extract role, company, and email from text JD
  app.post("/api/extract-text", async (req, res) => {
    try {
      const { jdText } = req.body;
      if (!jdText || typeof jdText !== "string" || !jdText.trim()) {
        res.status(400).json({ error: "Missing or empty field: jdText" });
        return;
      }

      const key = getGeminiApiKey();
      if (!key) {
        // Mock fallback if API key is not configured
        console.log("No GEMINI_API_KEY found, returning premium mock response");
        res.json({
          company: "InnovateTech AI",
          role: "Senior Product Designer",
          hrEmail: "hiring@innovatetech.ai",
          isMock: true,
        });
        return;
      }

      const ai = getGemini();
      const prompt = `
        Analyze the following text job posting / job description.
        Extract the following information:
        1. Company Name (strictly the name of the company posting the job)
        2. Role/Position Name (the exact title of the job)
        3. HR/Recruiting Email (the contact email for applications, if none mentioned leave blank)

        Return your response in strict JSON format matching this schema:
        { "company": "string", "role": "string", "hrEmail": "string" }

        Job Description:
        ${jdText}
      `;

      const response = await generateWithModelFallback(ai, { contents: prompt, config: { responseMimeType: "application/json" } });

      const text = response.text?.trim() || "{}";
      const parsed = JSON.parse(text);
      res.json(parsed);
    } catch (error: any) {
      console.error("Error in text extraction:", error);
      res.status(500).json({ error: error.message || "Failed to extract info from text" });
    }
  });

  // API: Extract role, company, and email from image JD (Base64)
  app.post("/api/extract-image", async (req, res) => {
    try {
      const { base64Data, mimeType } = req.body;
      if (!base64Data || typeof base64Data !== "string") {
        res.status(400).json({ error: "Missing base64Data string" });
        return;
      }

      const key = getGeminiApiKey();
      if (!key) {
        console.log("No GEMINI_API_KEY found, returning premium mock image response");
        res.json({
          company: "Vercel",
          role: "Frontend Engineer",
          hrEmail: "jobs@vercel.com",
          isMock: true,
        });
        return;
      }

      const ai = getGemini();
      const imagePart = {
        inlineData: {
          mimeType: mimeType || "image/png",
          data: base64Data,
        },
      };

      const promptPart = {
        text: `Analyze this image containing a job application or job description posting.
        Extract the following details:
        1. Company Name
        2. Job Role / Title
        3. HR Email or contact email for hiring (if present)

        Reply in strict JSON format:
        { "company": "string", "role": "string", "hrEmail": "string" }`,
      };

      const response = await generateWithModelFallback(ai, { contents: { parts: [imagePart, promptPart] }, config: { responseMimeType: "application/json" } });
      // NOTE: we call through the fallback wrapper instead of direct generateContent
      // but the wrapper expects the same return shape; ensure we use it below.
      const text = response.text?.trim() || "{}";
      const parsed = JSON.parse(text);
      res.json(parsed);
    } catch (error: any) {
      console.error("Error in image extraction:", error);
      res.status(500).json({ error: error.message || "Failed to extract info from image" });
    }
  });

  // API: ATS resume score
  app.post("/api/ats-score", async (req, res) => {
    try {
      const { profile, jobDescription } = req.body;
      if (!profile || !profile.cvData || !profile.cvName || !profile.cvType) {
        res.status(400).json({ error: "Please upload a CV before checking ATS compatibility." });
        return;
      }

      const cvText = await extractCvText(profile.cvData, profile.cvType);
      if (!cvText.trim()) {
        res.status(400).json({ error: "Unable to extract text from the uploaded CV." });
        return;
      }

      const evaluation = await evaluateAtsScore(cvText, String(jobDescription || ""), profile.cvName, profile);
      res.json(evaluation);
    } catch (error: any) {
      console.error("Error evaluating ATS score:", error);
      res.status(500).json({ error: error.message || "Failed to evaluate ATS score." });
    }
  });

  // API: Generate cover email
  app.post("/api/generate-email", async (req, res) => {
    try {
      const { role, company, profile } = req.body;
      if (!role || !company) {
        res.status(400).json({ error: "Missing role or company parameters" });
        return;
      }

      const candidateName = profile?.name || "[Your Name]";
      const candidatePhone = profile?.phone || "[Your Phone Number]";
      const candidateEmail = profile?.email || "[Your Email Address]";
      const candidateLinkedin = profile?.linkedin?.trim() || "";
      const candidatePortfolio = profile?.portfolio?.trim() || "";
      const experience = profile?.experience || "1 year";
      const skills = profile?.skills || "modern web development, responsive application interfaces, and clean code principles.";

      // Build contact links section
      let contactLinks = `Phone: ${candidatePhone}\nEmail: ${candidateEmail}`;
      if (candidateLinkedin) contactLinks += `\nLinkedIn: ${candidateLinkedin}`;
      if (candidatePortfolio) contactLinks += `\nPortfolio: ${candidatePortfolio}`;

      const prompt = `
Write a professional job application email.

Role: ${role}
Company: ${company}
Applicant Name: ${candidateName}
Experience: ${experience}
Skills: ${skills}

Rules:
- Maximum 120 words
- Use simple, natural English
- Avoid corporate buzzwords
- Avoid exaggerated claims
- Mention relevant experience briefly
- Keep the body to 2 short paragraphs
- End with a professional signature
- Include a clear subject line

Return only the email.
`;

      const key = getGeminiApiKey();
      if (!key) {
        console.log("No GEMINI_API_KEY found, returning mock generated letter");
        res.json({
          emailText: `Subject: Application for ${role} - ${candidateName}\n\nDear Hiring Team at ${company},\n\nI am writing to express my enthusiastic interest in the ${role} position. With over ${experience} of experience, focusing on ${skills}, I am excited about the opportunity to contribute high-performance solutions to your team.\n\nIn my previous work, I have specialized in building responsive interfaces and clean workflows that streamline complex systems. I admire ${company}'s standard of excellence and would love to bring my dedication to your engineering efforts.\n\nI have attached my resume for your review and look forward to discussing how my experience aligns with your goals.\n\nBest regards,\n\n${candidateName}\n${contactLinks}`,
          isMock: true,
        });
        return;
      }

      const ai = getGemini();
          const response = await generateWithModelFallback(ai, { contents: prompt });

      const emailText = response.text || "";
      res.json({ emailText });
    } catch (error: any) {
      console.error("Error in email generation:", error);
      res.status(500).json({ error: error.message || "Failed to generate professional email" });
    }
  });

  // API: Send application email through backend SMTP
  app.post("/api/send-email", async (req, res) => {
    try {
      const { company, role, hrEmail, emailText, profile } = req.body;
      if (!company || !role || !hrEmail || !emailText) {
        res.status(400).json({ error: "Missing company, role, hrEmail, or emailText." });
        return;
      }

      const smtpConfig = getSmtpConfig();
      if (!smtpConfig) {
        res.status(503).json({
          error: "SMTP is not configured. Add SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM to .env.",
        });
        return;
      }

      const { subject, body } = extractSubjectAndBody(
        String(emailText),
        `Application for ${role} at ${company}`,
      );

      const transporter = nodemailer.createTransport({
        host: smtpConfig.host,
        port: smtpConfig.port,
        secure: smtpConfig.secure,
        auth: {
          user: smtpConfig.user,
          pass: smtpConfig.pass,
        },
      });

      const attachments =
        profile?.cvData && profile?.cvName
          ? [
              {
                filename: profile.cvName,
                content: Buffer.from(profile.cvData, "base64"),
                contentType: profile.cvType || "application/octet-stream",
              },
            ]
          : [];

      await transporter.sendMail({
        from: smtpConfig.from,
        to: String(hrEmail).trim(),
        replyTo: profile?.email || smtpConfig.from,
        subject,
        text: body,
        attachments,
      });

      res.json({ ok: true });
    } catch (error: any) {
      console.error("Error sending email:", error);
      res.status(500).json({ error: error.message || "Failed to send email." });
    }
  });

  // API: Transform email draft for shorten / polite / more actions
  app.post("/api/transform-email", async (req, res) => {
    try {
      const { emailText, mode } = req.body;
      if (!emailText || typeof emailText !== "string" || !emailText.trim()) {
        res.status(400).json({ error: "Missing or empty emailText." });
        return;
      }
      if (!mode || !["shorten", "polite", "more"].includes(mode)) {
        res.status(400).json({ error: "Invalid transform mode. Use shorten, polite, or more." });
        return;
      }

      const result = await transformEmailDraft(String(emailText), mode as "shorten" | "polite" | "more");
      res.json(result);
    } catch (error: any) {
      console.error("Error transforming email draft:", error);
      res.status(500).json({ error: error.message || "Failed to transform email draft." });
    }
  });

  // Vite Integration
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`RasalApply server running on http://localhost:${PORT}`);
    console.log(`Gemini API key detected: ${getGeminiApiKey() ? "yes" : "no"}`);
    console.log(`SMTP email configured: ${getSmtpConfig() ? "yes" : "no"}`);
  });
}

startServer().catch((err) => {
  console.error("Fatal server startup error:", err);
});
