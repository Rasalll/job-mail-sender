import React, { useState, useEffect } from "react";
import { Briefcase, Building, Mail, CheckCircle2, ChevronRight, Edit2, Send, RotateCcw, AlertTriangle } from "lucide-react";
import { Profile, AppliedJob, addJob } from "../utils/db";

interface PreviewViewProps {
  profile: Profile;
  initialExtract: {
    company: string;
    role: string;
    hrEmail: string;
    generatedEmail: string;
  } | null;
  onSendSuccess: () => void;
  onNavigateToSettings: () => void;
}

export default function PreviewView({ profile, initialExtract, onSendSuccess, onNavigateToSettings }: PreviewViewProps) {
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const [hrEmail, setHrEmail] = useState("");
  const [emailText, setEmailText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isTransforming, setIsTransforming] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Synchronize state with incoming initialExtract details when generated or loaded
  useEffect(() => {
    if (initialExtract) {
      setCompany(initialExtract.company || "");
      setRole(initialExtract.role || "");
      setHrEmail(initialExtract.hrEmail || "");
      setEmailText(initialExtract.generatedEmail || "");
    } else {
      // Set nice defaults if they just clicked Preview without generating anything first
      setCompany("InnovateTech AI");
      setRole("Senior Product Designer");
      setHrEmail("hiring@innovatetech.ai");
      
      // Build contact links section
      let contactLinks = `Phone: ${profile.phone || "+1 (555) 000-0000"}\nEmail: ${profile.email || "alex@rasalapply.com"}`;
      if (profile.linkedin?.trim()) contactLinks += `\nLinkedIn: ${profile.linkedin}`;
      if (profile.portfolio?.trim()) contactLinks += `\nPortfolio: ${profile.portfolio}`;
      
      setEmailText(
        `Subject: Application for Senior Product Designer - ${profile.name || "Alex Sterling"}\n\nDear Hiring Team at InnovateTech AI,\n\nI am writing to express my enthusiastic interest in the Senior Product Designer position as advertised. With over 1 year of experience in creating high-performance digital interfaces and a deep focus on user-centric automation tools, I believe I am a perfect match for your current design challenges.\n\nIn my previous roles, I have specialized in bridging the gap between complex backend systems and intuitive user experiences—a philosophy that aligns perfectly with InnovateTech AI's mission. I is particularly impressed by your recent work in generative design patterns and would love to bring my expertise in glassmorphism and data visualization to your team.\n\nI have attached my CV for your review. I look forward to the possibility of discussing how my skills can contribute to the continued innovation at InnovateTech AI.\n\nBest regards,\n\n${profile.name || "Alex Sterling"}\n${contactLinks}`
      );
    }
  }, [initialExtract, profile]);

  const hasCV = !!profile.cvName && (!!profile.cvData || profile.cvName.includes(".pdf"));

  // Re-Generate cover email
  const handleReGenerate = async () => {
    if (!company.trim() || !role.trim()) {
      setFeedback({ type: "error", text: "Please enter both Company and Role names to generate template." });
      return;
    }
    setFeedback(null);
    setIsSending(true);

    try {
      const res = await fetch("/api/generate-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role, company, profile }),
      });
      if (!res.ok) throw new Error("Failed to re-generate cover email draft.");
      const data = await res.json();
      setEmailText(data.emailText);
      setFeedback({ type: "success", text: "New draft generated successfully by Gemini!" });
    } catch (err: any) {
      setFeedback({ type: "error", text: err.message || "Could not re-generate email." });
    } finally {
      setIsSending(false);
    }
  };

  const handleTransform = async (mode: "shorten" | "polite" | "more") => {
    if (!emailText.trim()) {
      setFeedback({ type: "error", text: "Please generate or paste an email draft first." });
      return;
    }
    setFeedback(null);
    setIsTransforming(true);

    try {
      const res = await fetch("/api/transform-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, emailText }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to transform email draft.");
      }
      const data = await res.json();
      setEmailText(data.emailText);
      setFeedback({ type: "success", text: data.message || "Email draft updated successfully." });
    } catch (err: any) {
      setFeedback({ type: "error", text: err.message || "Could not transform email." });
    } finally {
      setIsTransforming(false);
    }
  };

  // Deliver application through the backend SMTP endpoint.
  const handleSendEmail = async () => {
    if (!company.trim() || !role.trim()) {
      setFeedback({ type: "error", text: "Company name and job role must be filled." });
      return;
    }
    if (!hrEmail.trim()) {
      setFeedback({ type: "error", text: "Please enter the HR email before sending." });
      return;
    }
    setFeedback(null);
    setIsSending(true);

    try {
      const response = await fetch("/api/send-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ company, role, hrEmail, emailText, profile }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Backend email sending failed.");
      }

      const newJob: AppliedJob = {
        company,
        role,
        hrEmail,
        emailBody: emailText,
        dateApplied: new Date().toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        }),
        status: "Applied",
      };

      await addJob(newJob);

      setFeedback({
        type: "success",
        text: hasCV
          ? "Application sent successfully from the backend with your CV attached. Job added to history tracker."
          : "Application sent successfully from the backend. Job added to history tracker.",
      });

      setTimeout(() => {
        onSendSuccess();
      }, 2500);
    } catch (err: any) {
      console.error(err);
      setFeedback({ type: "error", text: err.message || "Could not send email from the backend." });
    } finally {
      setIsSending(false);
    }
  };
  return (
    <div className="flex flex-col gap-8">
      {/* Header section with CV attached badge */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-display-lg text-on-background font-bold tracking-tight">Application Preview</h1>
          <p className="text-body-lg text-on-surface-variant max-w-2xl leading-relaxed">
            Review the information our AI extracted from the listing, then send it securely from the backend.
          </p>
        </div>

        <div className="shrink-0 flex items-center">
          {hasCV ? (
            <div className="flex items-center bg-primary/10 text-primary px-5 py-2.5 rounded-full border border-primary/20 backdrop-blur-sm crimson-glow">
              <CheckCircle2 className="w-5 h-5 mr-2 text-primary" />
              <span className="text-label-md uppercase tracking-wider font-semibold">CV Attached ({profile.cvName})</span>
            </div>
          ) : (
            <div
              onClick={onNavigateToSettings}
              className="flex items-center bg-yellow-500/10 text-yellow-400 px-5 py-2.5 rounded-full border border-yellow-500/20 backdrop-blur-sm cursor-pointer hover:bg-yellow-500/20 transition-all"
            >
              <AlertTriangle className="w-5 h-5 mr-2" />
              <span className="text-label-md uppercase tracking-wider font-semibold">No CV Uploaded (Click to Setup)</span>
            </div>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`p-4 border rounded-2xl text-center text-body-md max-w-6xl mx-auto w-full font-medium ${
            feedback.type === "success"
              ? "bg-green-950/40 border-green-500/30 text-green-100"
              : "bg-red-950/40 border-red-500/30 text-red-100"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Bento Layout Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter max-w-6xl mx-auto w-full">
        {/* Left column options */}
        <div className="lg:col-span-4 space-y-4">
          {/* Company Name */}
          <div className="glass-card gradient-border p-5 rounded-2xl flex flex-col gap-2">
            <span className="text-label-sm text-primary uppercase tracking-widest font-mono font-semibold">Company Name</span>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-surface-container-highest flex items-center justify-center shrink-0">
                <Building className="w-5 h-5 text-on-surface-variant" />
              </div>
              <input
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                className="w-full bg-transparent border-b border-transparent focus:border-primary text-headline-md font-semibold text-on-surface focus:outline-none"
              />
            </div>
          </div>

          {/* Job Role */}
          <div className="glass-card gradient-border p-5 rounded-2xl flex flex-col gap-2">
            <span className="text-label-sm text-primary uppercase tracking-widest font-mono font-semibold">Job Role</span>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-surface-container-highest flex items-center justify-center shrink-0">
                <Briefcase className="w-5 h-5 text-on-surface-variant" />
              </div>
              <input
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full bg-transparent border-b border-transparent focus:border-primary text-headline-md font-semibold text-on-surface focus:outline-none"
              />
            </div>
          </div>

          {/* HR Contact info */}
          <div className="glass-card gradient-border p-5 rounded-2xl flex flex-col gap-2">
            <span className="text-label-sm text-primary uppercase tracking-widest font-mono font-semibold">HR Contact</span>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-surface-container-highest flex items-center justify-center shrink-0">
                <Mail className="w-5 h-5 text-on-surface-variant" />
              </div>
              <input
                type="email"
                value={hrEmail}
                onChange={(e) => setHrEmail(e.target.value)}
                placeholder="No email extracted"
                className="w-full bg-transparent border-b border-outline-variant/30 focus:border-primary text-body-lg text-on-surface focus:outline-none"
              />
            </div>
          </div>

         
        </div>

        {/* Right column editor */}
        <div className="lg:col-span-8 flex flex-col">
          <div className="glass-card gradient-border rounded-2xl h-full flex flex-col overflow-hidden">
            {/* Header toolbar */}
            <div className="px-5 py-3 border-b border-outline-variant bg-surface-container-high flex justify-between items-center shrink-0">
              <div className="flex items-center gap-2 text-label-md font-mono text-on-surface font-semibold">
                <Edit2 className="w-4 h-4 text-primary" />
                <span>EMAIL_BODY_DRAFT.txt</span>
              </div>
              <div className="flex gap-1.5">
                <div className="w-3 h-3 rounded-full bg-outline-variant"></div>
                <div className="w-3 h-3 rounded-full bg-[#3d0020]"></div>
                <div className="w-3 h-3 rounded-full bg-primary-container"></div>
              </div>
            </div>

            {/* Email draft body textarea */}
            <div className="p-5 flex-grow">
              <textarea
                value={emailText}
                onChange={(e) => setEmailText(e.target.value)}
                disabled={isSending}
                spellCheck="false"
                className="w-full h-[380px] md:h-[420px] bg-transparent border-none text-on-surface font-sans text-body-md leading-relaxed focus:outline-none focus:ring-0 resize-none font-medium custom-scrollbar"
              ></textarea>
            </div>

            {/* Action footer */}
            <div className="p-5 border-t border-outline-variant bg-surface-container-low flex flex-col gap-4 shrink-0">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  onClick={() => handleTransform("shorten")}
                  disabled={isSending || isTransforming}
                  className="w-full px-4 py-3 border border-outline hover:border-primary hover:text-primary text-on-surface transition-all rounded-xl text-label-md font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
                >
                  Shorten to 3-4 lines
                </button>
                <button
                  onClick={() => handleTransform("polite")}
                  disabled={isSending || isTransforming}
                  className="w-full px-4 py-3 border border-outline hover:border-primary hover:text-primary text-on-surface transition-all rounded-xl text-label-md font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
                >
                  More Polite
                </button>
                <button
                  onClick={() => handleTransform("more")}
                  disabled={isSending || isTransforming}
                  className="w-full px-4 py-3 border border-outline hover:border-primary hover:text-primary text-on-surface transition-all rounded-xl text-label-md font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
                >
                  Add 1-2 sentences
                </button>
              </div>

              <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
                <button
                  onClick={handleReGenerate}
                  disabled={isSending || isTransforming}
                  className="w-full sm:w-auto px-5 py-3 border border-outline hover:border-primary hover:text-primary text-on-surface transition-all rounded-xl text-label-md font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
                >
                  <RotateCcw className="w-4 h-4" />
                  Re-Generate
                </button>

                <button
                  onClick={handleSendEmail}
                  disabled={isSending || isTransforming}
                  className="w-full sm:w-auto bg-primary-container text-on-primary-container font-semibold px-8 py-3 rounded-xl hover:bg-[#c0003f] transition-all duration-200 active:scale-95 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 select-none shadow-[0px_4px_20px_rgba(224,17,95,0.25)]"
                >
                  {isSending ? (
                    <>
                      <RotateCcw className="w-4 h-4 animate-spin" />
                      <span>Sending from Backend...</span>
                    </>
                  ) : isTransforming ? (
                    <>
                      <RotateCcw className="w-4 h-4 animate-spin" />
                      <span>Updating draft...</span>
                    </>
                  ) : (
                    <>
                      <span>Send Email</span>
                      <Send className="w-4 h-4 text-on-primary-container-variant fill-current" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
