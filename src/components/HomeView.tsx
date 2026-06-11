import React, { useState, useRef } from "react";
import { Upload, FileText, Bolt, Image as ImageIcon, Trash2, CheckCircle2 } from "lucide-react";
import { Profile } from "../utils/db";

interface HomeViewProps {
  profile: Profile;
  onGenerateSuccess: (extraction: {
    company: string;
    role: string;
    hrEmail: string;
    generatedEmail: string;
  }) => void;
  onNavigateToSettings: () => void;
}

export default function HomeView({ profile, onGenerateSuccess, onNavigateToSettings }: HomeViewProps) {
  const [jdText, setJdText] = useState("");
  const [screenshotBase64, setScreenshotBase64] = useState<string | null>(null);
  const [screenshotName, setScreenshotName] = useState<string>("");
  const [screenshotSize, setScreenshotSize] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const steps = [
    "Initializing automation engine...",
    "Reading job details via Gemini...",
    "Extrapolating company goals & guidelines...",
    "Personalizing credentials & portfolio links...",
    "Drafting elegant cover application letter...",
  ];

  // Convert File to Base64
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith("image/")) {
        setErrorMessage("Please select an image file (PNG, JPEG, WEBP)");
        return;
      }
      setErrorMessage(null);
      const reader = new FileReader();
      reader.onload = () => {
        const resultString = reader.result as string;
        // Strip out the data:image/...;base64, header to match our backend expectations
        const base64Content = resultString.split(",")[1];
        setScreenshotBase64(base64Content);
        setScreenshotName(file.name);
        setScreenshotSize((file.size / 1024).toFixed(1) + " KB");
      };
      reader.onerror = () => {
        setErrorMessage("Failed to read image file");
      };
      reader.readAsDataURL(file);
    }
  };

  const removeScreenshot = (e: React.MouseEvent) => {
    e.stopPropagation();
    setScreenshotBase64(null);
    setScreenshotName("");
    setScreenshotSize("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // Drag and Drop support
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      if (!file.type.startsWith("image/")) {
        setErrorMessage("Please drop an image file");
        return;
      }
      setErrorMessage(null);
      const reader = new FileReader();
      reader.onload = () => {
        const resultString = reader.result as string;
        const base64Content = resultString.split(",")[1];
        setScreenshotBase64(base64Content);
        setScreenshotName(file.name);
        setScreenshotSize((file.size / 1024).toFixed(1) + " KB");
      };
      reader.readAsDataURL(file);
    }
  };

  // Generate Email pipeline
  const handleGenerate = async () => {
    if (!screenshotBase64 && !jdText.trim()) {
      setErrorMessage("Please paste a description OR upload a screenshot first.");
      return;
    }

    setErrorMessage(null);
    setIsLoading(true);
    setLoadingStep(0);

    // Dynamic loading screen step simulator to create professional anticipation
    const interval = setInterval(() => {
      setLoadingStep((prev) => {
        if (prev < steps.length - 1) return prev + 1;
        return prev;
      });
    }, 1200);

    try {
      let extCompany = "InnovateTech AI";
      let extRole = "Senior Product Designer";
      let extEmail = "hiring@innovatetech.ai";

      // STEP 1: Extract credentials
      if (screenshotBase64) {
        // Option A: Screen Extract
        const res = await fetch("/api/extract-image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ base64Data: screenshotBase64 }),
        });
        if (!res.ok) throw new Error("Failed to read details from the screenshot via Gemini.");
        const data = await res.json();
        extCompany = data.company || "InnovateTech AI";
        extRole = data.role || "Senior Product Designer";
        extEmail = data.hrEmail || "hiring@innovatetech.ai";
      } else {
        // Option B: Text Extract
        const res = await fetch("/api/extract-text", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jdText }),
        });
        if (!res.ok) throw new Error("Failed to read text details from Gemini.");
        const data = await res.json();
        extCompany = data.company || "InnovateTech AI";
        extRole = data.role || "Senior Product Designer";
        extEmail = data.hrEmail || "hiring@innovatetech.ai";
      }

      // STEP 2: Generate Cover Email via Gemini
      const genRes = await fetch("/api/generate-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: extRole,
          company: extCompany,
          profile: profile,
        }),
      });
      if (!genRes.ok) throw new Error("Failed to write proposal email.");
      const genData = await genRes.json();

      clearInterval(interval);
      setIsLoading(false);

      // Trigger navigation and transfer state
      onGenerateSuccess({
        company: extCompany,
        role: extRole,
        hrEmail: extEmail,
        generatedEmail: genData.emailText,
      });
    } catch (err: any) {
      clearInterval(interval);
      setIsLoading(false);
      setErrorMessage(err.message || "An unexpected automation error occurred.");
    }
  };

  return (
    <div className="flex flex-col gap-10">
      {/* Loading Overlay */}
      {isLoading && (
        <div className="fixed inset-0 bg-[#0d0d0dT] bg-opacity-95 z-[999] flex flex-col justify-center items-center p-6 backdrop-blur-md">
          <div className="relative w-28 h-28 flex items-center justify-center mb-8">
            {/* Pulsing ring */}
            <div className="absolute inset-0 border-4 border-primary-container/20 rounded-full"></div>
            <div className="absolute inset-0 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
            <Bolt className="w-10 h-10 text-primary animate-pulse" />
          </div>

          <div className="text-center max-w-md w-full">
            <h3 className="text-headline-md text-on-surface font-semibold tracking-tight mb-2">
              Auto-Generating Cover Email
            </h3>
            <p className="text-body-md text-primary animate-pulse font-mono tracking-wide h-6">
              {steps[loadingStep]}
            </p>

            <div className="mt-8 bg-surface-container-low h-1.5 w-full rounded-full overflow-hidden">
              <div
                className="h-full progress-gradient rounded-full transition-all duration-1000 ease-out"
                style={{ width: `${((loadingStep + 1) / steps.length) * 100}%` }}
              ></div>
            </div>

            <div className="mt-12 space-y-2 max-w-sm mx-auto text-left opacity-30 text-xs font-mono">
              <div className="flex justify-between">
                <span>MODEL INFERENCE</span>
                <span>gemini-3.5-flash</span>
              </div>
              <div className="flex justify-between">
                <span>MODALITY</span>
                <span>{screenshotBase64 ? "MULTIMODAL" : "TEXT_INPUT"}</span>
              </div>
              <div className="flex justify-between font-bold text-primary">
                <span>LATENCY</span>
                <span>OPTIMIZED FOR SPEED</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Hero Section */}
      <section className="flex flex-col items-center text-center mt-6 space-y-4">
        <div className="relative inline-block">
          <h1 className="text-display-lg text-on-surface font-bold tracking-tight">
            Automating Your <span className="text-primary">Applications</span>
          </h1>
          <div className="mt-2 w-full h-1 progress-gradient rounded-full"></div>
        </div>
        <p className="text-body-lg text-on-surface-variant max-w-2xl mx-auto leading-relaxed">
          Stop wasting hours drafting job emails. Upload a screenshot or paste a job description, and let our AI engine
          craft high-performance applications in seconds.
        </p>
      </section>

      {/* Backend email helper */}
      <div className="p-4 bg-primary/10 border border-primary/20 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4 max-w-4xl mx-auto w-full transition-all">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-primary/20 rounded-full flex items-center justify-center text-primary shrink-0">
            <Bolt className="w-5 h-5 text-primary" />
          </div>
          <div className="text-center sm:text-left">
            <p className="text-body-md font-semibold text-on-surface">Backend email sending</p>
            <p className="text-label-sm text-on-surface-variant">
              Real emails are sent by the server using SMTP credentials from your .env file, keeping mail secrets out of the browser.
            </p>
          </div>
        </div>
        <button
          onClick={onNavigateToSettings}
          className="text-label-md bg-primary-container text-on-primary-container px-4 py-2 rounded-xl font-medium tracking-wide hover:bg-[#c0003f] transition-all shrink-0 active:scale-95 cursor-pointer"
        >
          Add CV
        </button>
      </div>
      {/* Alert banner */}
      {errorMessage && (
        <div className="p-4 bg-red-900/40 border border-red-500/30 rounded-2xl text-red-100 max-w-4xl mx-auto w-full text-center text-body-md">
          {errorMessage}
        </div>
      )}

      {/* Grid container */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter max-w-6xl mx-auto w-full">
        {/* Upload card */}
        <div
          onClick={() => fileInputRef.current?.click()}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          className="card-border rounded-2xl p-stack-lg flex flex-col items-center justify-between text-center min-h-[420px] transition-all cursor-pointer group"
        >
          <div className="flex flex-col items-center">
            <div className="w-14 h-14 rounded-2xl bg-surface-container flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-300">
              <Upload className="w-7 h-7 text-primary" />
            </div>
            <h3 className="text-headline-md text-on-surface font-semibold mb-2">Upload Screenshot</h3>
            <p className="text-body-md text-on-surface-variant max-w-sm">
              Simply drop an image file or take a screenshot of any job post on LinkedIn, Indeed, or any board.
            </p>
          </div>

          <div className="mt-6 w-full border-2 border-dashed border-outline-variant hover:border-primary rounded-xl py-12 flex flex-col items-center justify-center transition-colors">
            {screenshotBase64 ? (
              <div className="flex flex-col items-center gap-3 px-4">
                <div className="relative w-16 h-16 rounded-xl bg-primary/10 flex items-center justify-center border border-primary/20">
                  <ImageIcon className="w-8 h-8 text-primary" />
                  <span className="absolute -top-1.5 -right-1.5 bg-green-600 text-white rounded-full p-0.5">
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                </div>
                <div className="max-w-xs text-center">
                  <p className="text-body-md font-semibold text-on-surface truncate">{screenshotName}</p>
                  <p className="text-label-sm text-on-surface-variant">{screenshotSize}</p>
                </div>
                <button
                  onClick={removeScreenshot}
                  className="mt-2 text-label-sm text-red-400 hover:text-red-300 font-medium flex items-center gap-1.5 px-3 py-1 bg-red-900/20 border border-red-500/10 rounded-full hover:bg-red-900/40"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remove file
                </button>
              </div>
            ) : (
              <>
                <Upload className="w-8 h-8 text-on-surface-variant mb-2 group-hover:text-primary transition-colors" />
                <span className="text-label-md text-on-surface-variant font-mono uppercase tracking-wider">
                  Drag & Drop or Click to Pick
                </span>
                <span className="text-xs text-on-surface-variant/50 mt-1">Accepts PNG, JPEG, WEBP files</span>
              </>
            )}
          </div>

          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept="image/*"
            className="hidden"
          />
        </div>

        {/* Paste card */}
        <div className="card-border rounded-2xl p-stack-lg flex flex-col justify-between min-h-[420px] transition-all group">
          <div className="flex flex-col items-center text-center">
            <div className="w-14 h-14 rounded-2xl bg-surface-container flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-300">
              <FileText className="w-7 h-7 text-primary" />
            </div>
            <h3 className="text-headline-md text-on-surface font-semibold mb-2">Paste Job Description</h3>
            <p className="text-body-md text-on-surface-variant max-w-sm">
              Prefer text parsing? Directly copy and paste requirements, titles, or entire newsletters into the field below.
            </p>
          </div>

          <div className="mt-6 w-full flex flex-col space-y-2">
            <textarea
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              disabled={!!screenshotBase64}
              className="bg-surface-container-lowest border border-outline-variant rounded-xl p-4 text-body-md text-on-surface hover:border-primary/50 focus:border-primary focus:ring-1 focus:ring-primary h-36 outline-none resize-none duration-200 placeholder:text-neutral-600 disabled:opacity-40 disabled:hover:border-outline-variant disabled:cursor-not-allowed"
              placeholder={
                screenshotBase64
                  ? "Disabled while Screenshot image is uploaded."
                  : "Paste requirements details, company values, role titles, and qualification summaries here..."
              }
            ></textarea>
          </div>
        </div>
      </div>

      {/* Action Button */}
      <section className="flex flex-col items-center space-y-3 mb-12">
        <button
          onClick={handleGenerate}
          className="bg-primary-container text-on-primary-container px-14 py-4 rounded-full text-headline-md font-semibold crimson-glow hover:bg-[#c0003f] transition-all active:scale-95 duration-200 flex items-center gap-2 cursor-pointer"
        >
          <Bolt className="w-5 h-5 fill-current" />
          Generate Email
        </button>
        <p className="text-label-sm text-on-surface-variant italic">Powered by high-performance automation engine</p>
      </section>
    </div>
  );
}
