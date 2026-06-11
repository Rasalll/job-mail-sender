import React, { useState, useEffect } from "react";
import { Search, Calendar, Eye, Trash2, RefreshCw } from "lucide-react";
import { AppliedJob, getAllJobs, deleteJob } from "../utils/db";

export default function AppliedJobsView() {
  const [jobs, setJobs] = useState<AppliedJob[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [visibleCount, setVisibleCount] = useState(6);
  const [selectedJob, setSelectedJob] = useState<AppliedJob | null>(null);

  // Load all jobs from database
  const loadJobs = async () => {
    try {
      const allJobs = await getAllJobs();
      // Sort so newest are displayed first
      const sorted = [...allJobs].reverse();
      setJobs(sorted);
    } catch (err) {
      console.error("Error loading jobs from IndexedDB:", err);
    }
  };

  useEffect(() => {
    loadJobs();
  }, []);

  // Update change status mapping
  const handleDeleteJob = async (id: number | undefined, e: React.MouseEvent) => {
    e.stopPropagation();
    if (id === undefined) return;
    if (window.confirm("Are you sure you want to delete this job application entry?")) {
      try {
        await deleteJob(id);
        await loadJobs();
      } catch (err) {
        console.error("Failed to delete entry:", err);
      }
    }
  };

  // Filter computation
  const filteredJobs = jobs.filter((job) => {
    const text = `${job.company} ${job.role}`.toLowerCase();
    return text.includes(searchTerm.toLowerCase());
  });

  // Calculate dynamic stats
  const totalApplied = jobs.length;

  return (
    <div className="flex flex-col gap-8">
      {/* Detail Modal Overlay */}
      {selectedJob && (
        <div className="fixed inset-0 bg-black/85 z-[9999] flex items-center justify-center p-4 backdrop-blur-md">
          <div className="bg-[#1a0a0f] border border-[#3d0020] rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl relative">
            <div className="px-6 py-4 border-b border-outline-variant/30 flex justify-between items-center bg-surface-container-high shrink-0 rounded-t-2xl">
              <div className="flex flex-col">
                <span className="text-label-sm uppercase tracking-wide text-primary font-bold">sent application metadata</span>
                <span className="text-body-lg font-semibold text-on-surface">{selectedJob.role} &mdash; {selectedJob.company}</span>
              </div>
              <button
                onClick={() => setSelectedJob(null)}
                className="text-label-md font-bold px-3 py-1 bg-[#3d0020] rounded-lg hover:bg-[#e0115f] transition-all cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="p-6 overflow-y-auto font-mono text-body-md text-on-surface leading-relaxed custom-scrollbar whitespace-pre-wrap select-text">
              {selectedJob.emailBody}
            </div>

            <div className="px-6 py-4 border-t border-outline-variant/30 bg-surface-container-low flex justify-between items-center text-label-sm text-on-surface-variant/70 shrink-0 rounded-b-2xl">
              <span>Date Applied: {selectedJob.dateApplied}</span>
              <span>HR Destination: {selectedJob.hrEmail}</span>
            </div>
          </div>
        </div>
      )}

      {/* Title & Search bar */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div>
          <h1 className="text-display-lg text-on-surface font-bold tracking-tight">Application Tracking</h1>
          <p className="text-body-lg text-on-surface-variant leading-relaxed">
            Manage and monitor your automated job search pipeline.
          </p>
        </div>

        <div className="relative w-full lg:w-96 shrink-0">
          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-on-surface-variant flex items-center">
            <Search className="w-5 h-5 text-on-surface-variant" />
          </span>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-surface-container-lowest border border-outline-variant rounded-xl pl-12 pr-4 py-3 text-body-md text-on-surface placeholder:text-neutral-600 focus:outline-none focus:border-primary-container focus:ring-1 focus:ring-primary-container transition-all"
            placeholder="Filter by company or role..."
          />
        </div>
      </section>

      {/* Stats Overview Bento Panel */}
      <section className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        {/* Total Applied */}
        <div className="glass-card gradient-border p-5 rounded-2xl flex flex-col justify-between min-h-[110px] transition-all lg:col-span-4">
          <span className="text-label-sm text-on-surface-variant uppercase tracking-wider font-semibold font-mono">Total Applications Sent</span>
          <span className="text-display-lg text-primary font-bold">{totalApplied}</span>
        </div>
      </section>

      {/* Card list register */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-gutter">
        {filteredJobs.slice(0, visibleCount).map((job) => {
          // Elegant initials computed fallback
          const companyInitials = job.company ? job.company.substring(0, 2).toUpperCase() : "A";

          return (
            <div key={job.id} className="glass-card gradient-border p-6 rounded-2xl flex gap-4 transition-all">
              {/* Logo graphics */}
              <div className="w-14 h-14 rounded-xl bg-surface-container-highest flex items-center justify-center shrink-0 border border-outline-variant/30 text-headline-md font-bold text-primary font-mono select-none">
                {companyInitials}
              </div>

              {/* Info block */}
              <div className="flex-grow flex flex-col justify-between">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <h3 className="text-headline-md text-on-surface font-semibold leading-snug">{job.role}</h3>
                    <p className="text-body-md text-on-surface-variant font-medium mt-0.5">
                      {job.company} &bull; {job.hrEmail}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between mt-6 pt-4 border-t border-outline-variant/20">
                  <span className="text-label-sm text-outline flex items-center gap-1.5 font-mono">
                    <Calendar className="w-4 h-4 text-primary" />
                    Applied {job.dateApplied}
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setSelectedJob(job)}
                      className="text-primary hover:text-white p-2 rounded-lg bg-primary/10 border border-primary/20 hover:bg-primary-container hover:border-primary-container transition-all flex items-center gap-1.5 text-label-sm font-semibold cursor-pointer active:scale-95"
                    >
                      <Eye className="w-3.5 h-3.5" /> Details
                    </button>

                    <button
                      onClick={(e) => handleDeleteJob(job.id, e)}
                      className="text-on-surface-variant hover:text-red-400 p-2 rounded-lg bg-[#2c1218]/30 border border-red-950/20 hover:bg-red-900/10 hover:border-red-500/20 transition-all cursor-pointer"
                      title="Delete Entry"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </section>

      {/* Load More pagination button */}
      {filteredJobs.length > visibleCount && (
        <div className="mt-4 flex justify-center">
          <button
            onClick={() => setVisibleCount((prev) => prev + 6)}
            className="bg-primary-container text-on-primary-container font-semibold px-8 py-3 rounded-xl hover:bg-[#c0003f] transition-all duration-200 active:scale-95 shadow-[0_4px_15px_rgba(224,17,95,0.25)] select-none text-label-md tracking-wide cursor-pointer flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" /> Load More Applications
          </button>
        </div>
      )}
    </div>
  );
}
