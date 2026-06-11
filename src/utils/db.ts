export interface Profile {
  name: string;
  phone: string;
  email: string;
  linkedin: string;
  portfolio: string;
  experience: string;
  skills: string;
  cvName: string;
  cvSize: string;
  cvType: string;
  cvData: string; // base64 representation of PDF
  cvUploadedAt?: string;
  atsScore?: number | null;
  atsBand?: string | null;
  atsMissing?: string[];
  atsRecommendations?: string[];
  atsCheckedAt?: string | null;
}

export interface AppliedJob {
  id?: number;
  company: string;
  role: string;
  hrEmail: string;
  emailBody: string;
  dateApplied: string;
  status: "Applied" | "Interview" | "Rejected";
}

const DB_NAME = "rasalapply_idb";
const DB_VERSION = 1;

export function initDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event: any) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains("profile")) {
        db.createObjectStore("profile", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("jobs")) {
        db.createObjectStore("jobs", { keyPath: "id", autoIncrement: true });
      }
    };

    request.onsuccess = (event: any) => {
      resolve(event.target.result);
    };

    request.onerror = (event: any) => {
      reject(event.target.error || "Failed to open IndexedDB");
    };
  });
}

// Profile CRUD operations
export async function getProfile(): Promise<Profile> {
  const db = await initDB();
  return new Promise((resolve) => {
    const transaction = db.transaction("profile", "readonly");
    const store = transaction.objectStore("profile");
    const request = store.get(1);

    request.onsuccess = () => {
      const emptyProfile: Profile = {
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
      };
      resolve(request.result || emptyProfile);
    };

    request.onerror = () => {
      resolve({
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
    };
  });
}

export async function saveProfile(profile: Profile): Promise<boolean> {
  const db = await initDB();
  return new Promise((resolve) => {
    const transaction = db.transaction("profile", "readwrite");
    const store = transaction.objectStore("profile");
    const request = store.put({ ...profile, id: 1 });

    request.onsuccess = () => {
      resolve(true);
    };

    request.onerror = () => {
      resolve(false);
    };
  });
}

// Applied Jobs CRUD operations
export async function getAllJobs(): Promise<AppliedJob[]> {
  const db = await initDB();
  return new Promise((resolve) => {
    const transaction = db.transaction("jobs", "readonly");
    const store = transaction.objectStore("jobs");
    const request = store.getAll();

    request.onsuccess = () => {
      const results: AppliedJob[] = request.result || [];
      resolve(results);
    };

    request.onerror = () => {
      resolve([]);
    };
  });
}

export async function addJob(job: AppliedJob): Promise<number> {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("jobs", "readwrite");
    const store = transaction.objectStore("jobs");
    const request = store.add(job);

    request.onsuccess = (event: any) => {
      resolve(event.target.result);
    };

    request.onerror = (event: any) => {
      reject(event.target.error || "Failed to add job");
    };
  });
}

export async function updateJobStatus(id: number, status: "Applied" | "Interview" | "Rejected"): Promise<boolean> {
  const db = await initDB();
  return new Promise((resolve) => {
    const transaction = db.transaction("jobs", "readwrite");
    const store = transaction.objectStore("jobs");
    const getRequest = store.get(id);

    getRequest.onsuccess = () => {
      const data = getRequest.result;
      if (data) {
        data.status = status;
        const putRequest = store.put(data);
        putRequest.onsuccess = () => resolve(true);
        putRequest.onerror = () => resolve(false);
      } else {
        resolve(false);
      }
    };

    getRequest.onerror = () => {
      resolve(false);
    };
  });
}

export async function deleteJob(id: number): Promise<boolean> {
  const db = await initDB();
  return new Promise((resolve) => {
    const transaction = db.transaction("jobs", "readwrite");
    const store = transaction.objectStore("jobs");
    const request = store.delete(id);

    request.onsuccess = () => {
      resolve(true);
    };

    request.onerror = () => {
      resolve(false);
    };
  });
}
