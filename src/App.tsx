import React, { useState, useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bolt, Eye, Briefcase, Settings as SettingsIcon, ShieldCheck } from "lucide-react";
import { Profile, getProfile } from "./utils/db";

// Screen views
import HomeView from "./components/HomeView";
import PreviewView from "./components/PreviewView";
import AppliedJobsView from "./components/AppliedJobsView";
import SettingsView from "./components/SettingsView";

type ActiveTab = "home" | "preview" | "applied" | "settings";

interface ExtractionPayload {
  company: string;
  role: string;
  hrEmail: string;
  generatedEmail: string;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("home");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [extraction, setExtraction] = useState<ExtractionPayload | null>(null);

  // Sync profile details on mount or update
  const syncProfile = async () => {
    try {
      const data = await getProfile();
      setProfile(data);
    } catch (err) {
      console.error("Failed to sync profile:", err);
    }
  };

  useEffect(() => {
    syncProfile();
  }, []);

  // Recalls profile from cache on settings updates
  const handleProfileSaved = () => {
    syncProfile();
  };

  // Pipeline helper triggers when Home tab completes extraction
  const handleHomeExtractionSuccess = (extractedPayload: ExtractionPayload) => {
    setExtraction(extractedPayload);
    setActiveTab("preview"); // Switch to Review tab immediately
  };

  // Switch back to search tracking when application delivers
  const handleSendSuccess = () => {
    setActiveTab("applied");
  };

  if (!profile) {
    return (
      <div className="fixed inset-0 bg-[#0d0d0d] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
          <p className="text-body-md font-mono text-outline uppercase tracking-wider animate-pulse">Initializing RasalApply Database...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-mesh bg-cover bg-no-repeat pb-28 md:pb-8 flex flex-col justify-between">
      {/* Top Brand Nav header for desktop viewports */}
      <header className="sticky top-0 z-50 glass-panel border-b border-[#3d0020] px-6 py-4 flex items-center justify-between">
        <div className="max-w-6xl mx-auto w-full flex items-center justify-between">
          <div className="flex items-center gap-2 cursor-pointer select-none" onClick={() => setActiveTab("home")}>
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-primary-container to-[#ff2d6b] flex items-center justify-center shadow-lg crimson-glow">
              <Bolt className="w-5 h-5 text-white fill-current" />
            </div>
            <span className="text-display-md font-extrabold tracking-tight text-white">
              Rasal<span className="text-primary-container">Apply</span>
            </span>
          </div>

          {/* Desktop Links list */}
          <nav className="hidden md:flex items-center gap-2">
            {[
              { id: "home", label: "Home", icon: Bolt },
              { id: "preview", label: "Preview Draft", icon: Eye },
              { id: "applied", label: "Applied Tracker", icon: Briefcase },
              { id: "settings", label: "Settings", icon: SettingsIcon },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as ActiveTab)}
                  className={`flex items-center gap-2 px-5 py-2.5 rounded-full text-label-md font-semibold transition-all cursor-pointer ${
                    isActive
                      ? "bg-primary-container text-on-primary-container shadow-md"
                      : "text-on-surface-variant hover:text-white hover:bg-white/5"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </nav>

         
        </div>
      </header>

      {/* Main interactive window viewport */}
      <main className="max-w-6xl mx-auto w-full px-4 md:px-6 pt-8 flex-grow">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
          >
            {activeTab === "home" && (
              <HomeView
                profile={profile}
                onGenerateSuccess={handleHomeExtractionSuccess}
                onNavigateToSettings={() => setActiveTab("settings")}
              />
            )}
            {activeTab === "preview" && (
              <PreviewView
                profile={profile}
                initialExtract={extraction}
                onSendSuccess={handleSendSuccess}
                onNavigateToSettings={() => setActiveTab("settings")}
              />
            )}
            {activeTab === "applied" && <AppliedJobsView />}
            {activeTab === "settings" && <SettingsView onProfileSave={handleProfileSaved} />}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Responsive bottom navbar dock for smaller screens (Mobile-First PWA rule) */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-[#131313]/90 backdrop-blur-lg border-t border-[#3d0020] p-3 flex justify-around items-center">
        {[
          { id: "home", label: "Home", icon: Bolt },
          { id: "preview", label: "Preview", icon: Eye },
          { id: "applied", label: "Tracking", icon: Briefcase },
          { id: "settings", label: "Settings", icon: SettingsIcon },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as ActiveTab)}
              className={`flex flex-col items-center gap-1 py-1.5 px-4 rounded-xl cursor-pointer select-none focus:outline-none ${
                isActive ? "text-primary scale-105" : "text-on-surface-variant hover:text-white"
              }`}
            >
              <Icon className={`w-5.5 h-5.5 ${isActive ? "text-primary animate-pulse" : "text-neutral-500"}`} />
              <span className="text-[10px] font-semibold tracking-wider font-mono uppercase">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
