import React, { useState, useEffect, useRef } from "react";
import { motion } from "motion/react";
import { User, FileText, Upload, Trash2, CheckCircle, Save } from "lucide-react";
import { Profile, saveProfile, getProfile } from "../utils/db";

interface SettingsViewProps {
  onProfileSave: () => void;
}

export default function SettingsView({ onProfileSave }: SettingsViewProps) {
  const [profile, setProfile] = useState<Profile>({
    name: "",
    phone: "",
    email: "",
    linkedin: "",
    portfolio: "",
    experience: "",
    skills: "",
    cvName: "",
    cvSize: "",
    cvType: "",
    cvData: "",
    atsScore: null,
    atsBand: null,
    atsMissing: [],
    atsRecommendations: [],
    atsCheckedAt: "",
  });

  const [savingState, setSavingState] = useState<"idle" | "saving" | "saved">("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [jobDescription, setJobDescription] = useState("");
  const [atsScore, setAtsScore] = useState<number | null>(null);
  const [atsBand, setAtsBand] = useState<string | null>(null);
  const [atsMissing, setAtsMissing] = useState<string[]>([]);
  const [atsRecommendations, setAtsRecommendations] = useState<string[]>([]);
  const [atsLoading, setAtsLoading] = useState(false);
  const [atsError, setAtsError] = useState<string | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isAtsResultOpen, setIsAtsResultOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const atsCircleRadius = 42;
  const atsCircleCircumference = 2 * Math.PI * atsCircleRadius;
  const atsStrokeOffset = atsScore !== null ? atsCircleCircumference - (Math.min(100, Math.max(0, atsScore)) / 100) * atsCircleCircumference : atsCircleCircumference;

  // Load profile on mount
  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const loaded = await getProfile();
        setProfile(loaded);
        setAtsScore(loaded.atsScore ?? null);
        setAtsBand(loaded.atsBand ?? null);
        setAtsMissing(loaded.atsMissing ?? []);
        setAtsRecommendations(loaded.atsRecommendations ?? []);
      } catch (err) {
        console.error("Failed to load profile:", err);
      }
    };
    fetchProfile();
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  // Form input mapping
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setProfile((prev) => ({ ...prev, [name]: value }));
  };

  // CV PDF upload
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        setErrorMessage("File exceeds 5MB size limit.");
        return;
      }
      setErrorMessage(null);

      const reader = new FileReader();
      reader.onload = () => {
        const resultString = reader.result as string;
        const base64Content = resultString.split(",")[1];

        setProfile((prev) => ({
          ...prev,
          cvName: file.name,
          cvType: file.type,
          cvSize: (file.size / (1024 * 1024)).toFixed(1) + " MB",
          cvData: base64Content,
          cvUploadedAt: `Uploaded on ${new Date().toLocaleDateString()}`,
        }));
      };
      reader.onerror = () => {
        setErrorMessage("Could not read the file.");
      };
      reader.readAsDataURL(file);
    }
  };

  const handleAtsCheck = async () => {
    if (!profile.cvData || !profile.cvName || !profile.cvType) {
      setAtsError("Upload a CV before checking ATS compatibility.");
      return;
    }
    setAtsError(null);
    setAtsLoading(true);
    setAtsScore(null);
    setAtsBand(null);
    setAtsMissing([]);
    setAtsRecommendations([]);

    try {
      const res = await fetch("/api/ats-score", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile, jobDescription }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || "Failed to evaluate ATS score.");
      }

      const data = await res.json();
      const score = data.totalScore ?? null;
      const band = data.band ?? null;
      const missing = data.missing || [];
      const recommendations = data.recommendations || [];
      setAtsScore(score);
      setAtsBand(band);
      setAtsMissing(missing);
      setAtsRecommendations(recommendations);
      const updatedProfile = {
        ...profile,
        atsScore: score,
        atsBand: band,
        atsMissing: missing,
        atsRecommendations: recommendations,
        atsCheckedAt: new Date().toISOString(),
      };
      setProfile(updatedProfile);
      await saveProfile(updatedProfile);
      setIsAtsResultOpen(true);
    } catch (err: any) {
      setAtsError(err.message || "Failed to evaluate ATS score.");
    } finally {
      setAtsLoading(false);
    }
  };

  const closeAtsResult = () => {
    setIsAtsResultOpen(false);
  };

  const openCvPreview = () => {
    if (!profile.cvData || !profile.cvType) return;

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }

    const byteCharacters = atob(profile.cvData);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i += 1) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    const blob = new Blob([byteArray], { type: profile.cvType });
    const url = URL.createObjectURL(blob);

    setPreviewUrl(url);
    setIsPreviewOpen(true);
  };

  const closeCvPreview = () => {
    setIsPreviewOpen(false);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
  };

  const removeCV = (e: React.MouseEvent) => {
    e.stopPropagation();
    closeCvPreview();
    setProfile((prev) => ({
      ...prev,
      cvName: "",
      cvType: "",
      cvSize: "",
      cvData: "",
      cvUploadedAt: "",
    }));
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // Save to IndexedDB
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSavingState("saving");

    try {
      const isSaved = await saveProfile(profile);
      if (isSaved) {
        setSavingState("saved");
        onProfileSave();
        setTimeout(() => {
          setSavingState("idle");
        }, 2200);
      } else {
        throw new Error("Failed to save profile.");
      }
    } catch (err: any) {
      setSavingState("idle");
      setErrorMessage(err.message || "Failed to save details.");
    }
  };

  return (
    <div className="flex flex-col gap-8 max-w-2xl mx-auto w-full">
      {/* Header */}
      <div className="flex flex-col gap-1">
        <h1 className="text-display-lg text-on-surface font-bold tracking-tight">Settings</h1>
        <p className="text-body-lg text-on-surface-variant leading-relaxed">
          Your profile details are used to personalize the emails AI generates for you.
        </p>
      </div>

      {errorMessage && (
        <div className="p-4 bg-red-950/40 border border-red-500/30 rounded-2xl text-red-100 text-body-md text-center">
          {errorMessage}
        </div>
      )}

      <form onSubmit={handleSave} className="flex flex-col gap-6">
        {/* Profile Info Card */}
        <section className="glass-card rounded-2xl p-6 flex flex-col gap-5">
          <div className="flex items-center gap-2 pb-3 border-b border-outline-variant/20">
            <User className="w-5 h-5 text-primary" />
            <h2 className="text-headline-md text-on-surface font-semibold">Profile Information</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="flex flex-col gap-2">
              <label className="text-label-md text-on-surface-variant px-1 font-semibold">Full Name</label>
              <input
                type="text"
                name="name"
                value={profile.name}
                onChange={handleInputChange}
                placeholder="e.g. Alex Sterling"
                className="bg-background border border-outline-variant hover:border-primary/50 text-on-surface rounded-xl px-4 py-3 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none transition-all outline-none duration-150"
              />
            </div>

            <div className="flex flex-col gap-2">
              <label className="text-label-md text-on-surface-variant px-1 font-semibold">Email Address</label>
              <input
                type="text"
                name="email"
                value={profile.email}
                onChange={handleInputChange}
                placeholder="e.g. alex@email.com"
                className="bg-background border border-outline-variant hover:border-primary/50 text-on-surface rounded-xl px-4 py-3 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none transition-all outline-none duration-150"
              />
            </div>

            <div className="flex flex-col gap-2 md:col-span-2">
              <label className="text-label-md text-on-surface-variant px-1 font-semibold">Phone Number</label>
              <input
                type="tel"
                name="phone"
                value={profile.phone}
                onChange={handleInputChange}
                placeholder="e.g. +1 (555) 000-0000"
                className="bg-background border border-outline-variant hover:border-primary/50 text-on-surface rounded-xl px-4 py-3 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none transition-all outline-none duration-150"
              />
            </div>

            <div className="flex flex-col gap-2 md:col-span-2">
              <label className="text-label-md text-on-surface-variant px-1 font-semibold">LinkedIn Profile</label>
              <input
                type="text"
                name="linkedin"
                value={profile.linkedin}
                onChange={handleInputChange}
                placeholder="e.g. linkedin.com/in/yourprofile"
                className="bg-background border border-outline-variant hover:border-primary/50 text-on-surface rounded-xl px-4 py-3 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none transition-all outline-none duration-150"
              />
            </div>

            <div className="flex flex-col gap-2 md:col-span-2">
              <label className="text-label-md text-on-surface-variant px-1 font-semibold">Portfolio Link</label>
              <input
                type="text"
                name="portfolio"
                value={profile.portfolio}
                onChange={handleInputChange}
                placeholder="e.g. yourportfolio.com or github.com/yourname"
                className="bg-background border border-outline-variant hover:border-primary/50 text-on-surface rounded-xl px-4 py-3 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none transition-all outline-none duration-150"
              />
            </div>
          </div>
        </section>

        {/* CV Upload Card */}
        <section className="glass-card rounded-2xl p-6 flex flex-col gap-5">
          <div className="flex items-center gap-2 pb-3 border-b border-outline-variant/20">
            <FileText className="w-5 h-5 text-primary" />
            <h2 className="text-headline-md text-on-surface font-semibold">CV / Resume</h2>
          </div>

          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-outline-variant hover:border-primary rounded-2xl p-6 flex flex-col items-center justify-center gap-3 transition-all cursor-pointer group"
          >
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Upload className="w-5 h-5 text-primary" />
            </div>
            <div className="text-center">
              <p className="text-body-md text-on-surface font-medium">Drop your CV here or click to browse</p>
              <p className="text-label-sm text-on-surface-variant/70 mt-0.5">PDF or DOCX, up to 5MB</p>
            </div>
            <button
              type="button"
              className="text-label-sm font-semibold bg-surface-container-high hover:bg-surface-bright border border-outline-variant px-4 py-2 rounded-xl transition-all cursor-pointer select-none"
            >
              Select File
            </button>

            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="hidden"
            />
          </div>

          {profile.cvName && (
            <div className="flex items-center justify-between p-4 bg-surface-container-low border border-outline-variant rounded-xl">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-primary/15 border border-primary/20 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5 text-primary" />
                </div>
                <div className="min-w-0 flex flex-col">
                  <span className="text-body-md font-semibold text-on-surface truncate pr-2">{profile.cvName}</span>
                  <span className="text-label-sm text-on-surface-variant">
                    {profile.cvSize} &bull; {profile.cvUploadedAt || "Uploaded recently"}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={openCvPreview}
                  className="text-sm font-semibold bg-surface-container-high hover:bg-surface-bright border border-outline-variant px-3 py-2 rounded-xl transition-all cursor-pointer select-none"
                >
                  Preview CV
                </button>
                <button
                  type="button"
                  onClick={removeCV}
                  className="text-on-surface-variant hover:text-red-400 p-2 rounded-lg hover:bg-red-950/20 transition-all cursor-pointer select-none"
                  title="Remove CV"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-3">
            <label className="text-label-md text-on-surface-variant px-1 font-semibold">Job description / keywords (optional)</label>
            <textarea
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste job requirements, role details, or target keywords for ATS scoring..."
              className="min-h-[110px] bg-background border border-outline-variant rounded-2xl p-4 text-body-md text-on-surface focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all duration-150 resize-none"
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <button
              type="button"
              onClick={handleAtsCheck}
              disabled={atsLoading || !profile.cvData}
              className="w-full sm:w-auto bg-primary-container text-on-primary-container font-semibold px-6 py-3 rounded-xl hover:bg-[#c0003f] transition-all duration-200 active:scale-95 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {atsLoading ? (
                <>
                  <motion.span
                    animate={{ rotate: 360 }}
                    transition={{ repeat: Infinity, duration: 1.1, ease: "linear" }}
                    className="inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full"
                  />
                  Checking ATS...
                </>
              ) : (
                "Check ATS Score"
              )}
            </button>
            {profile.atsCheckedAt && !atsLoading && (
              <div className="text-sm text-on-surface-variant mt-2 sm:mt-0 sm:ml-4">
                Last checked: {new Date(profile.atsCheckedAt).toLocaleString()}
              </div>
            )}
            {atsScore !== null && atsBand && (
              <motion.div
                initial={{ opacity: 0, y: 16, scale: 0.92 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.35, ease: "easeOut" }}
                className="rounded-2xl border border-outline-variant bg-surface-container-low p-4 min-w-[220px] text-center"
              >
                <div className="text-label-sm text-on-surface-variant uppercase tracking-wider font-semibold mb-3">ATS Score</div>
                <div className="relative mx-auto w-28 h-28">
                  <svg viewBox="0 0 100 100" className="w-full h-full">
                    <circle
                      cx="50"
                      cy="50"
                      r="42"
                      strokeWidth="10"
                      className="text-surface-container-highest"
                      stroke="currentColor"
                      fill="none"
                      opacity="0.18"
                    />
                    <motion.circle
                      cx="50"
                      cy="50"
                      r="42"
                      strokeWidth="10"
                      stroke="#ff2d6b"
                      fill="none"
                      strokeLinecap="round"
                      strokeDasharray={atsCircleCircumference}
                      strokeDashoffset={atsCircleCircumference}
                      animate={{ strokeDashoffset: atsStrokeOffset }}
                      transition={{ duration: 0.8, ease: "easeOut" }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-display-sm font-bold text-primary">{atsScore}</span>
                    <span className="text-label-sm text-on-surface-variant">{atsBand}</span>
                  </div>
                </div>
              </motion.div>
            )}
          </div>

          {atsError && (
            <div className="p-4 rounded-2xl bg-red-950/40 border border-red-500/30 text-red-100 text-body-md">
              {atsError}
            </div>
          )}

          {atsMissing.length > 0 && (
            <div className="p-4 rounded-2xl bg-yellow-950/30 border border-yellow-500/30 text-yellow-100 text-body-md">
              <div className="font-semibold mb-2">Missing / improve</div>
              <ul className="list-disc list-inside space-y-1">
                {atsMissing.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {atsRecommendations.length > 0 && (
            <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant text-on-surface text-body-md">
              <div className="font-semibold mb-2">Recommendations</div>
              <ul className="list-disc list-inside space-y-1">
                {atsRecommendations.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}
        </section>

      {isPreviewOpen && previewUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={closeCvPreview}
        >
          <div
            className="relative w-full max-w-4xl h-[calc(100vh-8rem)] bg-surface rounded-3xl overflow-hidden shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 p-4 border-b border-outline-variant">
              <div>
                <h3 className="text-headline-sm text-on-surface font-semibold">CV Preview</h3>
                <p className="text-label-sm text-on-surface-variant">{profile.cvName}</p>
              </div>
              <button
                type="button"
                onClick={closeCvPreview}
                className="text-label-sm font-semibold text-on-surface-variant hover:text-on-surface"
              >
                Close
              </button>
            </div>
            <div className="h-full bg-background">
              <iframe
                src={previewUrl}
                title="CV Preview"
                className="w-full h-full border-0"
              />
            </div>
          </div>
        </div>
      )}

      {/* ATS Loader Modal */}
      {atsLoading && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-surface rounded-3xl p-6 text-center shadow-2xl">
            <div className="flex flex-col items-center gap-4">
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ repeat: Infinity, duration: 1.1, ease: "linear" }}
                className="inline-block w-16 h-16 border-4 border-current border-t-transparent rounded-full"
              />
              <h3 className="text-headline-sm font-semibold text-on-surface">Analyzing your CV</h3>
              <p className="text-label-sm text-on-surface-variant">This may take a few seconds — extracting keywords and evaluating compatibility.</p>
            </div>
          </div>
        </div>
      )}

      {/* ATS Result Modal */}
      {isAtsResultOpen && atsScore !== null && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="relative w-full max-w-lg bg-surface rounded-3xl p-6 shadow-2xl">
            <div className="flex flex-col items-center gap-4">
              <div className="relative w-36 h-36">
                <svg viewBox="0 0 100 100" className="w-full h-full">
                  <circle cx="50" cy="50" r="42" strokeWidth="10" stroke="currentColor" fill="none" opacity="0.12" />
                  <motion.circle
                    cx="50"
                    cy="50"
                    r="42"
                    strokeWidth="10"
                    stroke="#ff2d6b"
                    fill="none"
                    strokeLinecap="round"
                    strokeDasharray={atsCircleCircumference}
                    animate={{ strokeDashoffset: atsCircleCircumference - (Math.min(100, Math.max(0, atsScore)) / 100) * atsCircleCircumference }}
                    transition={{ duration: 0.8, ease: "easeOut" }}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-display-sm font-bold text-primary">{atsScore}%</span>
                  <span className="text-label-sm text-on-surface-variant">{atsBand}</span>
                </div>
              </div>

              <div className="text-center">
                <h3 className="text-headline-sm font-semibold text-on-surface">ATS Analysis Complete</h3>
                <p className="text-label-sm text-on-surface-variant">Your resume is {atsScore >= 75 ? 'highly' : atsScore >= 50 ? 'moderately' : 'less'} compatible with the target job description.</p>
              </div>

              <div className="w-full p-4 rounded-2xl bg-surface-container-low border border-outline-variant text-on-surface text-body-md">
                <div className="font-semibold mb-2">Suggestions for improvement</div>
                <ul className="list-disc list-inside space-y-2 text-label-sm">
                  {atsMissing.slice(0,5).map((item, idx) => (
                    <li key={idx} className="text-on-surface-variant">{item}</li>
                  ))}
                  {atsRecommendations.slice(0,5).map((rec, idx) => (
                    <li key={`rec-${idx}`} className="text-on-surface-variant">{rec}</li>
                  ))}
                </ul>
              </div>

              <div className="w-full flex justify-center">
                <button
                  type="button"
                  onClick={closeAtsResult}
                  className="mt-3 w-full max-w-xs bg-primary px-4 py-3 text-on-primary font-semibold rounded-xl"
                >
                  Close Results
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

        {/* Save Button */}
        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={savingState === "saving"}
            className="bg-primary-container text-on-primary-container font-semibold px-8 py-3.5 rounded-xl transition-all duration-200 active:scale-95 flex items-center justify-center gap-2 cursor-pointer shadow-[0px_4px_25px_rgba(224,17,95,0.25)] select-none disabled:opacity-60"
          >
            {savingState === "saving" ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                <span>Saving...</span>
              </>
            ) : savingState === "saved" ? (
              <>
                <CheckCircle className="w-4 h-4" />
                <span>Saved!</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Save Settings</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
