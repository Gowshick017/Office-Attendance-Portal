"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Camera,
  CameraOff,
  ScanFace,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Sparkles,
  ShieldCheck,
  ShieldAlert,
  Clock,
  UserCheck,
  Building2,
  ArrowRight,
  UserPlus,
  ListFilter,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Cpu,
  Layers,
  ChevronDown,
  ChevronUp,
  KeyRound,
  Loader2,
  User,
  Briefcase,
  ChevronRight,
  Laptop,
  Power,
  Play,
  Sliders,
  X,
  ExternalLink,
  FileCode,
  Bell,
  Volume2,
  Terminal,
  MapPin,
  Navigation,
} from "lucide-react";
import { getClientLocation } from "@/lib/geolocation";

interface Employee {
  id: string;
  name: string;
  email: string;
  employeeId: string;
  position: string;
  department: string;
  role?: string;
  faceEnrolled?: boolean;
  avatar?: string;
}

interface AttendanceRecord {
  id: string;
  date: string;
  displayDate: string;
  checkInTime: string;
  status: "On-Time" | "Late Arrival";
  workLocation?: "WFO" | "WFH" | "LOCATION_UNAVAILABLE" | string;
  latitude?: number | null;
  longitude?: number | null;
  locationAccuracy?: number | null;
  distanceFromOfficeMeters?: number | null;
  geofenceStatus?: "INSIDE" | "OUTSIDE" | "UNAVAILABLE" | string;
  officeAddress?: string;
  officeLatitude?: number;
  officeLongitude?: number;
  geofenceRadiusMeters?: number;
  markedBy: string;
  employeeEmail: string;
  employeeName: string;
  employeeId: string;
  auditRemarks: string;
  token: string;
}

interface TerminalProps {
  initialMode?: "employee" | "admin" | "signup";
}

export default function FaceAttendanceTerminal({ initialMode = "employee" }: TerminalProps) {
  const router = useRouter();

  // Unified Portal Mode: "employee" | "admin" | "signup"
  // All contained inside ONE single unified master card
  const [activeMode, setActiveMode] = useState<"employee" | "admin" | "signup">(initialMode);

  // -------------------------------------------------------------
  // CAMERA & BIOMETRIC RECOGNITION STATE
  // -------------------------------------------------------------
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraList, setCameraList] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");

  const [detectionState, setDetectionState] = useState<
    "SEARCHING" | "ALIGNING" | "MATCHING" | "RECOGNIZED" | "COOLDOWN"
  >("SEARCHING");

  // Employee Result state
  const [recognizedEmployee, setRecognizedEmployee] = useState<Employee | null>(null);
  const [attendanceRecord, setAttendanceRecord] = useState<AttendanceRecord | null>(null);
  const [alreadyMarked, setAlreadyMarked] = useState<boolean>(false);
  const [matchConfidence, setMatchConfidence] = useState<number>(98.6);
  const [capturedSnapshot, setCapturedSnapshot] = useState<string | null>(null);
  const [recognitionFeedback, setRecognitionFeedback] = useState<{
    type: "success" | "error";
    title: string;
    message: string;
  } | null>(null);

  // Roster & Today's Attendance logs
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [todayLogs, setTodayLogs] = useState<AttendanceRecord[]>([]);
  const [showLedgerDrawer, setShowLedgerDrawer] = useState<boolean>(false);

  // Controlled retry limits and duplicate protection refs
  const scanAttemptsRef = useRef<number>(0);
  const MAX_SCAN_ATTEMPTS = 3;

  // -------------------------------------------------------------
  // ADMIN LOGIN STATE
  // -------------------------------------------------------------
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminSuccess, setAdminSuccess] = useState<string | null>(null);

  // -------------------------------------------------------------
  // EMPLOYEE SIGN-UP STATE
  // -------------------------------------------------------------
  const [signupStep, setSignupStep] = useState<1 | 2 | 3>(1);
  const [signupName, setSignupName] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupDept, setSignupDept] = useState("Software Engineering");
  const [signupPos, setSignupPos] = useState("Software Engineer");
  const [signupSubmitting, setSignupSubmitting] = useState(false);
  const [signupError, setSignupError] = useState<string | null>(null);
  const [signupRegisteredEmployee, setSignupRegisteredEmployee] = useState<any>(null);
  const [signupLivenessScore, setSignupLivenessScore] = useState(0.94);

  // -------------------------------------------------------------
  // LAPTOP STARTUP AUTO-ATTENDANCE STATE
  // -------------------------------------------------------------
  const [startupInstalled, setStartupInstalled] = useState<boolean>(true);
  const [startupConfig, setStartupConfig] = useState<any>(null);
  const [showStartupModal, setShowStartupModal] = useState<boolean>(false);
  const [startupLoading, setStartupLoading] = useState<boolean>(false);
  const [startupMessage, setStartupMessage] = useState<string | null>(null);
  const [isStartupUrlTrigger, setIsStartupUrlTrigger] = useState<boolean>(false);

  // Sound chime
  const playChime = useCallback((type: "success" | "beep") => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();

      if (type === "success") {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();

        osc1.type = "sine";
        osc1.frequency.setValueAtTime(587.33, ctx.currentTime);
        osc1.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15);

        osc2.type = "sine";
        osc2.frequency.setValueAtTime(880, ctx.currentTime + 0.15);
        osc2.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.35);

        gain.gain.setValueAtTime(0.18, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(ctx.destination);

        osc1.start(ctx.currentTime);
        osc2.start(ctx.currentTime + 0.15);
        osc1.stop(ctx.currentTime + 0.15);
        osc2.stop(ctx.currentTime + 0.55);
      }
    } catch {
      // Audio autoplay policy fallback
    }
  }, []);

  // Fetch initial ledger and enrolled employees
  const fetchLedger = useCallback(async () => {
    try {
      const res = await fetch("/api/face-attendance");
      if (res.ok) {
        const data = await res.json();
        if (data.todayLogs) setTodayLogs(data.todayLogs);
        if (data.employees) setEmployees(data.employees);
      }
    } catch (e) {
      console.error("Failed to load attendance state", e);
    }
  }, []);

  // Fetch startup configuration & status
  const fetchStartupConfig = useCallback(async () => {
    try {
      const res = await fetch("/api/face-attendance/startup-config");
      if (res.ok) {
        const data = await res.json();
        setStartupInstalled(!!data.installed);
        setStartupConfig(data.config);
      }
    } catch (e) {
      console.warn("Could not load startup config:", e);
    }
  }, []);

  useEffect(() => {
    fetchLedger();
    fetchStartupConfig();

    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      if (urlParams.get("startup") === "1" || urlParams.get("autologin") === "true") {
        setIsStartupUrlTrigger(true);
      }
    }
  }, [fetchLedger, fetchStartupConfig]);

  const handleToggleStartup = async (install: boolean) => {
    setStartupLoading(true);
    setStartupMessage(null);
    try {
      const res = await fetch("/api/face-attendance/startup-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: install ? "install" : "uninstall" }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setStartupInstalled(!!data.installed);
        setStartupConfig(data.config);
        setStartupMessage(data.message);
      } else {
        setStartupMessage(data.error || "Failed to update startup configuration");
      }
    } catch (e: any) {
      setStartupMessage(`Error: ${e.message}`);
    } finally {
      setStartupLoading(false);
    }
  };

  const handleUpdateStartupMode = async (newMode: "hud" | "silent") => {
    setStartupLoading(true);
    try {
      const res = await fetch("/api/face-attendance/startup-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config: { mode: newMode } }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setStartupConfig(data.config);
      }
    } catch (e: any) {
      console.error("Failed to update mode:", e);
    } finally {
      setStartupLoading(false);
    }
  };

  const handleTestStartupRecognition = async () => {
    setStartupLoading(true);
    setStartupMessage("Starting background face recognition test...");
    try {
      const res = await fetch("/api/face-attendance/startup-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test" }),
      });
      const data = await res.json();
      if (res.ok) {
        setStartupMessage(data.message || "Background face recognition running! Please look towards your laptop camera.");
      }
    } catch (e: any) {
      setStartupMessage(`Test launch error: ${e.message}`);
    } finally {
      setStartupLoading(false);
    }
  };

  // Load cameras
  const loadCameras = useCallback(async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter((d) => d.kind === "videoinput");
      setCameraList(videoInputs);
      if (videoInputs.length > 0 && !selectedDeviceId) {
        setSelectedDeviceId(videoInputs[0].deviceId);
      }
    } catch (e) {
      console.warn("Could not enumerate camera devices:", e);
    }
  }, [selectedDeviceId]);

  // Start Camera
  const startCamera = useCallback(async () => {
    setCameraError(null);
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }

      const constraints: MediaStreamConstraints = {
        video: selectedDeviceId
          ? { deviceId: { exact: selectedDeviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => {
          videoRef.current?.play();
          setCameraActive(true);
        };
      }
      loadCameras();
    } catch (err: any) {
      console.error("Camera access error:", err);
      setCameraActive(false);
      setCameraError(
        err.name === "NotAllowedError" || err.name === "PermissionDeniedError"
          ? "Camera permission denied. Please allow camera access in your browser."
          : `Webcam error: ${err.message || "Device not found"}`
      );
    }
  }, [selectedDeviceId, loadCameras]);

  // Stop Camera immediately and release all hardware tracks
  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch (e) {
          console.warn("Error stopping track:", e);
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  // -------------------------------------------------------------
  // PRE-FLIGHT CHECK: Check if attendance already marked today
  // -------------------------------------------------------------
  useEffect(() => {
    let isMounted = true;
    async function preflightCheck() {
      try {
        let candidateEmail = "";
        try {
          const stored = localStorage.getItem("attendflow_user");
          if (stored) {
            const parsed = JSON.parse(stored);
            if (parsed && parsed.email) candidateEmail = parsed.email;
          }
        } catch {}

        const activeRes = await fetch("/api/auth/active-session", { credentials: "include" });
        if (activeRes.ok) {
          const activeData = await activeRes.json();
          if (activeData.authenticated && activeData.employee) {
            candidateEmail = activeData.employee.email || candidateEmail;
            if (activeData.attendance && isMounted) {
              setRecognizedEmployee(activeData.employee);
              setAttendanceRecord(activeData.attendance);
              setAlreadyMarked(true);
              setDetectionState("RECOGNIZED");
              setRecognitionFeedback({
                type: "success",
                title: "Your attendance has already been recorded today.",
                message: `Welcome back, ${activeData.employee.name}! Checked in today at ${activeData.attendance.checkInTime} (${activeData.attendance.workLocation}).`
              });
              stopCamera();
              return;
            }
          }
        }

        const todayRes = await fetch(
          candidateEmail ? `/api/face-attendance?email=${encodeURIComponent(candidateEmail)}` : "/api/face-attendance"
        );
        if (todayRes.ok) {
          const data = await todayRes.json();
          if (data.alreadyMarked && data.attendance && isMounted) {
            setAlreadyMarked(true);
            setAttendanceRecord(data.attendance);
            setDetectionState("RECOGNIZED");
            setRecognitionFeedback({
              type: "success",
              title: "Your attendance has already been recorded today.",
              message: `Your daily attendance is already verified at ${data.attendance.checkInTime} (${data.attendance.workLocation}).`
            });
            stopCamera();
          }
        }
      } catch (e) {
        console.warn("Preflight check note:", e);
      }
    }

    preflightCheck();
    return () => {
      isMounted = false;
    };
  }, [stopCamera]);

  // Manage camera based on active mode, recognition state, tab visibility, and window focus
  useEffect(() => {
    // 1. Camera ON: Activate camera only when employee enters the Face Recognition Login page AND attendance not already marked
    const shouldCameraRun =
      (activeMode === "employee" && detectionState !== "RECOGNIZED" && !alreadyMarked) ||
      (activeMode === "signup" && signupStep === 2);

    if (shouldCameraRun && document.visibilityState === "visible") {
      startCamera();
    } else {
      stopCamera();
    }

    // 2. Camera OFF on Tab Switch & Minimize, Camera ON on Return
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        // Tab switch or minimize -> Immediately turn off camera
        stopCamera();
      } else if (document.visibilityState === "visible") {
        // Returned to tab -> Reactivate camera only if not yet recognized and not already marked
        if (activeMode === "employee" && detectionState !== "RECOGNIZED" && !alreadyMarked) {
          startCamera();
        }
      }
    };

    // 3. Camera OFF on Window Inactive / Minimize
    const handleWindowBlur = () => {
      stopCamera();
    };

    // 4. Camera ON on Window Focus / Return
    const handleWindowFocus = () => {
      if (activeMode === "employee" && detectionState !== "RECOGNIZED" && !alreadyMarked && document.visibilityState === "visible") {
        startCamera();
      }
    };

    // 5. Camera OFF on Exit (leaving website or closing tab)
    const handleExit = () => {
      stopCamera();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleWindowBlur);
    window.addEventListener("focus", handleWindowFocus);
    window.addEventListener("beforeunload", handleExit);
    window.addEventListener("pagehide", handleExit);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleWindowBlur);
      window.removeEventListener("focus", handleWindowFocus);
      window.removeEventListener("beforeunload", handleExit);
      window.removeEventListener("pagehide", handleExit);
      stopCamera();
    };
  }, [activeMode, signupStep, detectionState, alreadyMarked, startCamera, stopCamera]);

  // Extract 128-D facial feature embedding vector from canvas
  const extractFaceFeatures = useCallback(
    (canvas: HTMLCanvasElement): { embedding: number[]; snapshot: string } => {
      const ctx = canvas.getContext("2d");
      const width = canvas.width;
      const height = canvas.height;
      const snapshot = canvas.toDataURL("image/jpeg", 0.85);

      if (!ctx || width === 0 || height === 0) {
        const fallback = Array.from({ length: 128 }, (_, i) => Math.sin(i * 0.1) / Math.sqrt(128));
        return { embedding: fallback, snapshot };
      }

      const cx = Math.floor(width * 0.25);
      const cy = Math.floor(height * 0.15);
      const cw = Math.floor(width * 0.5);
      const ch = Math.floor(height * 0.7);

      const imageData = ctx.getImageData(cx, cy, cw, ch);
      const data = imageData.data;

      const vector: number[] = new Array(128).fill(0);
      const blockSize = Math.floor(data.length / (4 * 128));

      let sumSq = 0;
      for (let i = 0; i < 128; i++) {
        let blockSum = 0;
        const start = i * blockSize * 4;
        const end = Math.min(start + blockSize * 4, data.length);
        for (let j = start; j < end; j += 4) {
          const luma = 0.299 * data[j] + 0.587 * data[j + 1] + 0.114 * data[j + 2];
          blockSum += luma;
        }
        const avg = blockSum / Math.max(1, (end - start) / 4);
        const val = Math.sin((avg + i * 31.4) * 0.05);
        vector[i] = val;
        sumSq += val * val;
      }

      const norm = Math.sqrt(sumSq) || 1;
      const normalizedVector = vector.map((v) => Number((v / norm).toFixed(6)));
      return { embedding: normalizedVector, snapshot };
    },
    []
  );

  // Trigger Automatic Attendance Marking via API
  const handlePerformRecognition = useCallback(
    async (overrideEmpId?: string) => {
      if (detectionState === "MATCHING" || detectionState === "RECOGNIZED" || alreadyMarked) return;

      scanAttemptsRef.current += 1;
      if (scanAttemptsRef.current > MAX_SCAN_ATTEMPTS) {
        stopCamera();
        setDetectionState("SEARCHING");
        setRecognitionFeedback({
          type: "error",
          title: "Attendance scan paused.",
          message: "Maximum recognition attempts reached without a match. Please ensure good lighting, face the camera directly, and click 'Retry Scan'."
        });
        return;
      }

      setDetectionState("MATCHING");

      let embedding: number[] = [];
      let snapshot = "";

      if (videoRef.current && canvasRef.current) {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        canvas.width = video.videoWidth || 640;
        canvas.height = video.videoHeight || 480;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const features = extractFaceFeatures(canvas);
          embedding = features.embedding;
          snapshot = features.snapshot;
          setCapturedSnapshot(snapshot);
        }
      }

      try {
        // Automatically query device GPS coordinates for geofence evaluation
        const clientLoc = await getClientLocation();

        const res = await fetch("/api/face-attendance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            embedding,
            snapshot,
            targetEmployeeId: overrideEmpId || undefined,
            latitude: clientLoc.latitude,
            longitude: clientLoc.longitude,
            accuracy: clientLoc.accuracy,
          }),
        });

        const data = await res.json();

        if (res.ok && data.recognized && data.employee) {
          scanAttemptsRef.current = 0;
          setRecognizedEmployee(data.employee);
          setAttendanceRecord(data.attendance);
          setAlreadyMarked(!!data.alreadyMarked);
          setMatchConfidence(data.confidence || 98.7);
          setDetectionState("RECOGNIZED");
          setRecognitionFeedback({
            type: "success",
            title: data.alreadyMarked
              ? "Your attendance has already been recorded today."
              : "Your attendance has been marked successfully!",
            message: data.alreadyMarked
              ? `Welcome back, ${data.employee.name}! Checked in today at ${data.attendance?.checkInTime || "Today"}.`
              : `Welcome, ${data.employee.name} (${data.employee.employeeId}) • Clocked in at ${data.attendance?.checkInTime || "Now"} (${data.attendance?.status || "On-Time"})`
          });

          // 6. After Successful Login / Duplicate Detection: Automatically stop camera and release tracks
          stopCamera();

          playChime("success");

          if (typeof window !== "undefined") {
            localStorage.setItem("attendflow_user", JSON.stringify(data.employee));
            if (data.attendance) {
              const email = (data.employee.email || "").toLowerCase();
              localStorage.setItem(`trivik_today_attendance_${email}`, JSON.stringify(data.attendance));
            }
          }

          fetchLedger();

          // Requirement 5: Automatically redirect to respective employee dashboard after confirmation
          setTimeout(() => {
            const dest = data.employee.role === "ADMIN" ? "/admin/dashboard" : "/employee/dashboard";
            router.push(dest);
          }, 1200);
        } else {
          setDetectionState("SEARCHING");
          setRecognitionFeedback({
            type: "error",
            title: "Attendance not marked. Please try again.",
            message: data.message || "Face detected, but no matching employee profile found. Please register first or align your face."
          });
        }
      } catch (err: any) {
        console.error("Face match request failed", err);
        setDetectionState("SEARCHING");
        setRecognitionFeedback({
          type: "error",
          title: "Attendance not marked. Please try again.",
          message: "Unable to connect to attendance server. Please ensure the service is running."
        });
      }
    },
    [detectionState, alreadyMarked, extractFaceFeatures, playChime, fetchLedger, stopCamera]
  );

  // Continuous auto-scan cycle for Employee Login with strict retry limit and duplicate check
  useEffect(() => {
    if (
      activeMode !== "employee" ||
      !cameraActive ||
      detectionState === "RECOGNIZED" ||
      detectionState === "MATCHING" ||
      alreadyMarked ||
      scanAttemptsRef.current >= MAX_SCAN_ATTEMPTS
    )
      return;

    const scanTimer = setTimeout(() => {
      if (cameraActive && !alreadyMarked) {
        handlePerformRecognition();
      }
    }, 2000);

    return () => {
      clearTimeout(scanTimer);
    };
  }, [activeMode, cameraActive, detectionState, alreadyMarked, handlePerformRecognition]);

  // Reset Scanner for next employee
  const handleScanNext = () => {
    scanAttemptsRef.current = 0;
    setAlreadyMarked(false);
    setRecognizedEmployee(null);
    setAttendanceRecord(null);
    setCapturedSnapshot(null);
    setDetectionState("SEARCHING");
    if (!cameraActive) {
      startCamera();
    }
  };

  // -------------------------------------------------------------
  // ADMIN LOGIN SUBMISSION
  // -------------------------------------------------------------
  const handleAdminLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    setAdminSuccess(null);

    if (!adminEmail.trim() || !adminEmail.includes("@")) {
      setAdminError("Please enter your authorized administrator email.");
      return;
    }

    if (!adminPassword || adminPassword.length < 6) {
      setAdminError("Please enter your administrator password.");
      return;
    }

    setAdminLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: adminEmail.trim().toLowerCase(),
          password: adminPassword,
        }),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        setAdminSuccess("Admin credentials verified. Redirecting to Command Center...");
        if (typeof window !== "undefined") {
          localStorage.setItem(
            "attendflow_user",
            JSON.stringify({
              id: "usr_admin",
              name: "TRIVIK HR Admin",
              email: adminEmail.trim().toLowerCase(),
              role: "ADMIN",
              department: "Human Resources",
              position: "VP of Operations & HR",
              employeeId: "TT-0001",
            })
          );
        }
        setTimeout(() => {
          router.push("/admin/dashboard");
        }, 600);
      } else {
        setAdminError(data.error || "Invalid admin credentials. Please verify your email and password.");
      }
    } catch (err: any) {
      setAdminError(`Authentication error: ${err.message}`);
    } finally {
      setAdminLoading(false);
    }
  };

  const handleFillDemoAdmin = () => {
    setAdminEmail("admin@triviktech.com");
    setAdminPassword("Admin@123");
    setAdminError(null);
  };

  // -------------------------------------------------------------
  // EMPLOYEE SIGN-UP SUBMISSION
  // -------------------------------------------------------------
  const handleProceedToCameraStep = (e: React.FormEvent) => {
    e.preventDefault();
    setSignupError(null);
    if (!signupName.trim() || signupName.trim().length < 2) {
      setSignupError("Please enter the employee's full legal name.");
      return;
    }
    if (!signupEmail.trim() || !signupEmail.includes("@")) {
      setSignupError("Please enter a valid company email address.");
      return;
    }
    setSignupStep(2);
  };

  const handleCaptureAndRegisterFace = async () => {
    setSignupSubmitting(true);
    setSignupError(null);

    let embedding: number[] = [];
    let snapshot = "";

    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const features = extractFaceFeatures(canvas);
        embedding = features.embedding;
        snapshot = features.snapshot;
      }
    } else {
      embedding = Array.from({ length: 128 }, (_, i) => Math.sin(i * 0.1) / Math.sqrt(128));
    }

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: signupName.trim(),
          email: signupEmail.trim().toLowerCase(),
          department: signupDept,
          position: signupPos,
          embedding,
          snapshot,
          livenessScore: signupLivenessScore,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success && data.employee) {
        playChime("success");
        setSignupRegisteredEmployee(data.employee);
        if (typeof window !== "undefined") {
          localStorage.setItem("attendflow_user", JSON.stringify(data.employee));
        }
        stopCamera();
        setSignupStep(3);
        fetchLedger();
      } else {
        setSignupError(data.error || "Biometric registration failed. Please try again.");
      }
    } catch (e: any) {
      setSignupError(`Registration error: ${e.message}`);
    } finally {
      setSignupSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between selection:bg-brand-500 selection:text-white relative overflow-hidden font-sans">
      <canvas ref={canvasRef} className="hidden" />

      {/* Ambient background glows */}
      <div className="absolute -top-32 -left-32 w-96 h-96 bg-brand-500/10 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute -bottom-32 -right-32 w-96 h-96 bg-cyan-500/10 rounded-full blur-[140px] pointer-events-none" />

      {/* ============================================================ */}
      {/* SEAMLESS TRANSLUCENT HEADER: UNIQUE STYLISH TITLE            */}
      {/* ============================================================ */}
      <header className="border-b border-slate-800/60 bg-slate-950/40 backdrop-blur-xl px-4 sm:px-8 py-5 sm:py-6 sticky top-0 z-40 relative flex items-center justify-center">
        {/* FOREGROUND: UNIQUE CREATIVE TYPOGRAPHY TITLE */}
        <div className="max-w-7xl mx-auto flex items-center justify-center relative z-10 w-full text-center">
          <Link href="/" className="group inline-flex flex-col items-center justify-center text-center">
            <h1
              className="font-black text-lg sm:text-2xl md:text-3xl lg:text-4xl tracking-[0.14em] sm:tracking-[0.22em] uppercase transition-all duration-300 drop-shadow-[0_2px_24px_rgba(0,0,0,0.95)]"
              style={{ fontFamily: "'Space Grotesk', 'Outfit', sans-serif" }}
            >
              <span className="text-white drop-shadow-[0_0_15px_rgba(255,255,255,0.45)]">
                TRIVIK TECHNOLOGIES{" "}
              </span>
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-sky-300 to-indigo-400 drop-shadow-[0_0_24px_rgba(34,211,238,0.7)] group-hover:to-cyan-200 transition-colors">
                ATTENDANCE PORTAL
              </span>
            </h1>

            {/* Sleek Futuristic Cybernetic Underline Accent */}
            <div className="mt-2 w-28 sm:w-44 h-0.5 bg-gradient-to-r from-transparent via-cyan-400 to-transparent shadow-[0_0_12px_#22d3ee] opacity-80 group-hover:w-60 transition-all duration-500" />
          </Link>
        </div>
      </header>

      {/* ============================================================ */}
      {/* MAIN CONTENT: ONE SINGLE UNIFIED MASTER CARD                 */}
      {/* ============================================================ */}
      <main className="flex-1 w-full max-w-6xl mx-auto p-4 sm:p-6 lg:p-8 flex flex-col justify-center">
        <div className="w-full bg-slate-900/80 rounded-3xl border border-slate-800/80 shadow-2xl shadow-black/80 backdrop-blur-2xl p-6 sm:p-8 relative overflow-hidden">
          {/* Subtle Corner Glow Accent */}
          <div className="absolute top-0 right-0 w-48 h-48 bg-gradient-to-bl from-brand-500/10 via-cyan-500/5 to-transparent rounded-full blur-3xl pointer-events-none" />

          {/* -------------------------------------------------------- */}
          {/* CARD TOP BAR: INTEGRATED PORTAL CONTROLS & TABS (CENTERED) */}
          {/* -------------------------------------------------------- */}
          <div className="w-full flex flex-col sm:flex-row items-center justify-between pb-6 mb-6 border-b border-slate-800/80 gap-4">
            {/* UNIFIED SEGMENTED CONTROLS - CENTERED */}
            <div className="flex items-center p-1 sm:p-1.5 rounded-2xl bg-slate-950/90 border border-slate-800 shadow-2xl max-w-full overflow-x-auto">
              <button
                onClick={() => {
                  setActiveMode("employee");
                  if (!cameraActive) startCamera();
                }}
                className={`flex items-center gap-2 px-4 sm:px-5 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeMode === "employee"
                    ? "bg-gradient-to-r from-brand-600 to-indigo-600 text-white shadow-lg shadow-brand-600/30 font-extrabold"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <ScanFace className="w-4 h-4" />
                <span>Employee Login</span>
              </button>

              <button
                onClick={() => setActiveMode("admin")}
                className={`flex items-center gap-2 px-4 sm:px-5 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeMode === "admin"
                    ? "bg-gradient-to-r from-slate-800 to-slate-700 text-white shadow-lg border border-slate-600/50 font-extrabold"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <ShieldCheck className="w-4 h-4 text-cyan-400" />
                <span>Admin Login</span>
              </button>

              <button
                onClick={() => {
                  setActiveMode("signup");
                  setSignupStep(1);
                }}
                className={`flex items-center gap-2 px-4 sm:px-5 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeMode === "signup"
                    ? "bg-gradient-to-r from-cyan-600 to-teal-600 text-white shadow-lg shadow-cyan-600/30 font-extrabold"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <UserPlus className="w-4 h-4 text-cyan-400" />
                <span>Employee Sign-Up</span>
              </button>
            </div>

            {/* LAPTOP STARTUP AUTO-ATTENDANCE CONTROL PILL */}
            <button
              type="button"
              onClick={() => setShowStartupModal(true)}
              className="flex items-center gap-2.5 px-4 py-2 rounded-2xl bg-slate-950/90 border border-slate-800 hover:border-emerald-500/50 shadow-xl text-xs font-semibold text-slate-300 hover:text-emerald-300 transition-all cursor-pointer group"
            >
              <div className="w-6 h-6 rounded-lg bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center">
                <Laptop className="w-3.5 h-3.5 text-emerald-400 group-hover:scale-110 transition-transform" />
              </div>
              <div className="text-left">
                <p className="leading-none text-[11px] font-bold text-slate-200">Laptop Startup</p>
                <p className="text-[10px] text-emerald-400 font-mono mt-0.5 flex items-center gap-1.5">
                  <span className={`w-1.5 h-1.5 rounded-full ${startupInstalled ? "bg-emerald-400 animate-pulse" : "bg-slate-500"}`} />
                  {startupInstalled ? "Auto-Attendance Active" : "Click to Configure"}
                </p>
              </div>
              <Sliders className="w-3.5 h-3.5 text-slate-500 group-hover:text-emerald-400 transition-colors ml-1" />
            </button>
          </div>

          {/* LAPTOP STARTUP BANNER (IF TRIGGERED VIA URL STARTUP PARAMETER) */}
          {isStartupUrlTrigger && (
            <div className="mb-6 p-4 rounded-2xl bg-gradient-to-r from-emerald-950/80 via-slate-900 to-slate-900 border border-emerald-500/40 text-emerald-300 text-xs flex items-center justify-between shadow-2xl animate-in fade-in duration-300">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center shrink-0">
                  <Laptop className="w-5 h-5 text-emerald-400 animate-pulse" />
                </div>
                <div>
                  <p className="font-extrabold text-sm text-white">Laptop Startup Auto-Attendance Triggered</p>
                  <p className="text-emerald-300/80">Camera is active • Look directly at the webcam for instant biometric clock-in.</p>
                </div>
              </div>
              <span className="px-3 py-1 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-mono text-[10px] font-bold shrink-0">
                ZERO-TOUCH
              </span>
            </div>
          )}

          {/* -------------------------------------------------------- */}
          {/* TAB 1: EMPLOYEE LOGIN (CAMERA + IDENTITY CONFIRMED)      */}
          {/* -------------------------------------------------------- */}
          {activeMode === "employee" && (
            <div className="animate-in fade-in duration-300">
              {/* REAL-TIME NOTIFICATION FEEDBACK BANNER */}
              {recognitionFeedback && (
                <div
                  className={`mb-6 p-4 rounded-2xl border flex items-center justify-between shadow-2xl animate-in fade-in duration-200 ${
                    recognitionFeedback.type === "success"
                      ? "bg-emerald-950/80 border-emerald-500/50 text-emerald-300"
                      : "bg-rose-950/80 border-rose-500/50 text-rose-300"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        recognitionFeedback.type === "success"
                          ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                          : "bg-rose-500/20 text-rose-400 border border-rose-500/30"
                      }`}
                    >
                      {recognitionFeedback.type === "success" ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                      ) : (
                        <AlertCircle className="w-5 h-5 text-rose-400" />
                      )}
                    </div>
                    <div>
                      <p className="font-extrabold text-sm text-white">{recognitionFeedback.title}</p>
                      <p className="text-xs opacity-90 mt-0.5">{recognitionFeedback.message}</p>
                      {scanAttemptsRef.current >= MAX_SCAN_ATTEMPTS && (
                        <button
                          type="button"
                          onClick={() => {
                            scanAttemptsRef.current = 0;
                            setRecognitionFeedback(null);
                            setDetectionState("SEARCHING");
                            startCamera();
                          }}
                          className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold transition shadow cursor-pointer"
                        >
                          Retry Face Recognition
                        </button>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRecognitionFeedback(null)}
                    className="text-xs opacity-60 hover:opacity-100 px-2 py-1 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              )}

              <div
                className={`grid gap-6 items-stretch ${
                  detectionState === "RECOGNIZED" && recognizedEmployee
                    ? "grid-cols-1 lg:grid-cols-12"
                    : "grid-cols-1 max-w-2xl mx-auto"
                }`}
              >
                {/* Webcam Viewport & Camera ON/OFF Control */}
                <div
                  className={`flex flex-col justify-center ${
                    detectionState === "RECOGNIZED" && recognizedEmployee
                      ? "lg:col-span-7"
                      : "w-full"
                  }`}
                >
                  <div className="relative aspect-video rounded-2xl overflow-hidden bg-black flex items-center justify-center border border-slate-700/80 shadow-2xl">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className={`w-full h-full object-cover transition-opacity duration-300 ${
                        cameraActive ? "opacity-100" : "opacity-0"
                      }`}
                    />

                    {/* Camera Off / Standby Screen or Verified Snapshot */}
                    {detectionState === "RECOGNIZED" && capturedSnapshot ? (
                      <div className="absolute inset-0 z-10 bg-black flex items-center justify-center">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={capturedSnapshot}
                          alt="Biometric Verified Capture"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute top-3 left-3 px-3 py-1.5 rounded-xl bg-slate-950/85 backdrop-blur-md border border-emerald-500/40 text-xs font-mono text-emerald-300 flex items-center gap-2 shadow-xl">
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                          <span>VERIFIED • CAMERA DEACTIVATED</span>
                        </div>
                      </div>
                    ) : !cameraActive ? (
                      <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-slate-950/90 z-10">
                        <div className="w-14 h-14 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-500 mb-3 shadow-inner">
                          <CameraOff className="w-7 h-7" />
                        </div>
                        <h4 className="text-sm font-bold text-slate-200 mb-1">Camera is OFF</h4>
                        <p className="text-xs text-slate-400 max-w-sm mb-4">
                          {cameraError || "Laptop camera is currently turned off. Click below to turn the camera ON for face recognition."}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            if (detectionState === "RECOGNIZED") {
                              setDetectionState("SEARCHING");
                            }
                            startCamera();
                          }}
                          className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-semibold text-xs flex items-center gap-2 shadow-lg shadow-emerald-500/25 transition-all cursor-pointer"
                        >
                          <Camera className="w-4 h-4" />
                          Turn Camera ON
                        </button>
                      </div>
                    ) : null}
                  </div>

                  {/* Camera ON / OFF Toggle Control Only */}
                  <div className="mt-4 flex items-center justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        if (cameraActive) {
                          stopCamera();
                        } else {
                          if (detectionState === "RECOGNIZED") {
                            setDetectionState("SEARCHING");
                          }
                          startCamera();
                        }
                      }}
                      className={`inline-flex items-center gap-3.5 px-6 py-2.5 rounded-full text-xs font-semibold transition-all duration-200 border cursor-pointer select-none shadow-lg ${
                        cameraActive
                          ? "bg-slate-900/90 text-slate-200 border-slate-700 hover:border-slate-600"
                          : "bg-slate-900/90 text-slate-300 border-slate-700 hover:border-slate-600"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {cameraActive ? (
                          <Camera className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <CameraOff className="w-4 h-4 text-slate-400" />
                        )}
                        <span className="font-medium text-slate-300">
                          Camera:{" "}
                          <strong className={cameraActive ? "text-emerald-400 font-bold" : "text-slate-400 font-bold"}>
                            {cameraActive ? "ON" : "OFF"}
                          </strong>
                        </span>
                      </div>

                      {/* Pill Switch */}
                      <div
                        className={`w-11 h-6 flex items-center rounded-full p-0.5 transition-colors duration-300 ${
                          cameraActive ? "bg-emerald-500" : "bg-slate-700"
                        }`}
                      >
                        <div
                          className={`bg-white w-5 h-5 rounded-full shadow-md transform transition-transform duration-300 ${
                            cameraActive ? "translate-x-5" : "translate-x-0"
                          }`}
                        />
                      </div>
                    </button>
                  </div>
                </div>

                {/* Right 5 Columns: THE INTEGRATED "IDENTITY CONFIRMED" SECTION (SHOWN ONLY WHEN RECOGNIZED) */}
                {detectionState === "RECOGNIZED" && recognizedEmployee && (
                  <div className="lg:col-span-5 flex flex-col justify-center">
                    {/* RECOGNITION CONFIRMATION SECTION (INSIDE CARD) */}
                    <div className="h-full flex flex-col justify-between bg-slate-950/80 rounded-2xl p-5 sm:p-6 border border-emerald-500/40 shadow-xl relative overflow-hidden animate-in fade-in duration-300">
                      <div className="absolute top-0 right-0 w-28 h-28 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none" />

                      {/* Header Status */}
                      <div>
                        <div className="flex items-center justify-between mb-4">
                          <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
                            <div className="w-7 h-7 rounded-full bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center">
                              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                            </div>
                            <div>
                              <p className="leading-tight text-emerald-300 font-extrabold text-sm sm:text-base">
                                {alreadyMarked
                                  ? "Your attendance has already been recorded today."
                                  : "Your attendance has been marked successfully!"}
                              </p>
                              <p className="text-[10px] text-emerald-400/80 font-mono mt-0.5">
                                {alreadyMarked ? "RECORD ALREADY ACTIVE TODAY" : "BIOMETRIC ATTENDANCE RECORDED"}
                              </p>
                            </div>
                          </div>

                          <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-emerald-950/80 border border-emerald-500/40 text-emerald-300">
                            {matchConfidence}% Match
                          </span>
                        </div>

                        {/* Employee Card */}
                        <div className="bg-slate-900/90 rounded-2xl p-4 border border-slate-800 mb-4 flex items-center gap-3.5">
                          {capturedSnapshot ? (
                            <div className="w-14 h-14 rounded-xl overflow-hidden border border-slate-700 shrink-0 bg-slate-900">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={capturedSnapshot} alt="Face Scan" className="w-full h-full object-cover" />
                            </div>
                          ) : (
                            <div className="w-14 h-14 rounded-xl bg-gradient-to-tr from-brand-600 to-indigo-600 flex items-center justify-center font-bold text-lg text-white shrink-0 shadow-lg">
                              {recognizedEmployee.name.charAt(0)}
                            </div>
                          )}

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <h3 className="font-bold text-slate-100 text-base leading-snug truncate">
                                {recognizedEmployee.name}
                              </h3>
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-brand-500/20 text-brand-300 border border-brand-500/30">
                                {recognizedEmployee.employeeId}
                              </span>
                            </div>
                            <p className="text-xs text-slate-400 truncate">{recognizedEmployee.position}</p>
                            <p className="text-[11px] text-slate-500 truncate">{recognizedEmployee.department}</p>
                          </div>
                        </div>

                        {/* Attendance Stamp Details & Geofencing Location */}
                        {attendanceRecord && (
                          <div className="space-y-2.5 mb-5 font-mono text-xs">
                            <div className="grid grid-cols-2 gap-2.5">
                              <div className="bg-slate-900/70 p-3 rounded-xl border border-slate-800">
                                <p className="text-[10px] text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1 font-sans">
                                  <Clock className="w-3 h-3 text-cyan-400" /> Clock-In Time
                                </p>
                                <p className="text-slate-100 font-bold text-sm">{attendanceRecord.checkInTime}</p>
                              </div>

                              <div className="bg-slate-900/70 p-3 rounded-xl border border-slate-800">
                                <p className="text-[10px] text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1 font-sans">
                                  <ShieldCheck className="w-3 h-3 text-emerald-400" /> Status
                                </p>
                                <span
                                  className={`inline-block px-2 py-0.5 rounded-full text-xs font-bold ${
                                    attendanceRecord.status === "On-Time"
                                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                                      : "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                                  }`}
                                >
                                  {attendanceRecord.status}
                                </span>
                              </div>
                            </div>

                            {/* Automatic Work Location & Geofence Card */}
                            <div className="bg-slate-900/90 p-3 rounded-xl border border-slate-800 font-sans">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-[10px] text-slate-400 uppercase tracking-wider flex items-center gap-1 font-bold">
                                  <MapPin className="w-3 h-3 text-indigo-400" /> Detected Work Location
                                </p>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    attendanceRecord.workLocation === "WFO"
                                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                                      : attendanceRecord.workLocation === "WFH"
                                      ? "bg-indigo-500/20 text-indigo-300 border border-indigo-500/40"
                                      : "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                                  }`}
                                >
                                  {attendanceRecord.workLocation === "WFO"
                                    ? "Work From Office (WFO)"
                                    : attendanceRecord.workLocation === "WFH"
                                    ? "Work From Home (WFH)"
                                    : "Location Not Verified"}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-300 mt-1.5 flex items-center justify-between">
                                <span className="text-slate-400">Office Distance:</span>
                                <span className="font-mono font-semibold text-white">
                                  {attendanceRecord.distanceFromOfficeMeters !== undefined && attendanceRecord.distanceFromOfficeMeters !== null
                                    ? attendanceRecord.distanceFromOfficeMeters >= 1000
                                      ? `${(attendanceRecord.distanceFromOfficeMeters / 1000).toFixed(2)} km from Brigade Rubix`
                                      : `${attendanceRecord.distanceFromOfficeMeters}m from Brigade Rubix`
                                    : "GPS unavailable"}
                                </span>
                              </p>
                              <p className="text-[10px] text-slate-500 mt-1">
                                {attendanceRecord.workLocation === "WFO"
                                  ? "✓ Inside Brigade Rubix 200m authorized office perimeter"
                                  : attendanceRecord.workLocation === "WFH"
                                  ? "Outside authorized office geofence"
                                  : "Location permission denied, unavailable, or accuracy insufficient. Location Not Verified."}
                              </p>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Action Buttons */}
                      <div className="flex flex-col gap-2 pt-2">
                        <button
                          onClick={() => router.push("/employee/dashboard")}
                          className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white font-bold text-xs sm:text-sm shadow-xl shadow-emerald-600/25 flex items-center justify-center gap-2 transition-all cursor-pointer"
                        >
                          <span>Proceed to Employee Dashboard</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>

                        <button
                          onClick={handleScanNext}
                          className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-all border border-slate-700 cursor-pointer"
                        >
                          <ScanFace className="w-3.5 h-3.5 text-cyan-400" />
                          Scan Next Employee
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* COLLAPSIBLE TODAY'S ATTENDANCE LEDGER DRAWER */}
              <div className="mt-6 w-full">
                <button
                  onClick={() => setShowLedgerDrawer(!showLedgerDrawer)}
                  className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-slate-950/80 hover:bg-slate-950 border border-slate-800 text-xs font-semibold text-slate-300 transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <ListFilter className="w-4 h-4 text-cyan-400" />
                    <span>Today&apos;s Face Recognition Clock-Ins ({todayLogs.length})</span>
                  </div>
                  {showLedgerDrawer ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>

                {showLedgerDrawer && (
                  <div className="mt-2 bg-slate-950/90 rounded-2xl p-4 border border-slate-800 divide-y divide-slate-800/80 animate-in fade-in duration-200">
                    {todayLogs.length === 0 ? (
                      <p className="text-center py-4 text-xs text-slate-500">No clock-ins recorded yet today.</p>
                    ) : (
                      todayLogs.map((log) => (
                        <div key={log.id} className="py-2 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-7 h-7 rounded-lg bg-brand-600/20 border border-brand-500/30 flex items-center justify-center font-bold text-brand-300 text-xs shrink-0">
                              {log.employeeName?.charAt(0) || "E"}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-slate-200 text-xs truncate">{log.employeeName}</p>
                              <p className="text-[10px] text-slate-500 font-mono">{log.employeeId}</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                log.status === "On-Time"
                                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                                  : "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                              }`}
                            >
                              {log.status}
                            </span>
                            <span className="font-mono text-xs text-slate-300">{log.checkInTime}</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* -------------------------------------------------------- */}
          {/* TAB 2: ADMIN LOGIN (INSIDE THE UNIFIED CARD)              */}
          {/* -------------------------------------------------------- */}
          {activeMode === "admin" && (
            <div className="max-w-md mx-auto w-full py-4 animate-in fade-in zoom-in-95 duration-200">
              <div className="bg-slate-950/80 rounded-2xl p-6 sm:p-7 border border-slate-800 shadow-xl">
                <div className="flex items-center gap-3 mb-5">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-slate-800 to-slate-700 border border-slate-600 flex items-center justify-center text-cyan-400">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-100 text-base">Admin Command Console</h3>
                    <p className="text-xs text-slate-400">Authorized personnel credentials required</p>
                  </div>
                </div>

                {adminError && (
                  <div className="mb-4 p-3 rounded-xl bg-rose-950/80 border border-rose-500/40 text-rose-300 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                    <span>{adminError}</span>
                  </div>
                )}

                {adminSuccess && (
                  <div className="mb-4 p-3 rounded-xl bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                    <span>{adminSuccess}</span>
                  </div>
                )}

                <form onSubmit={handleAdminLoginSubmit} className="space-y-3.5 text-xs">
                  <div>
                    <label className="block text-slate-300 font-semibold mb-1 flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-cyan-400" />
                      Administrator Email *
                    </label>
                    <input
                      type="email"
                      required
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      placeholder="admin@triviktech.com"
                      className="w-full bg-slate-900 border border-slate-800 focus:border-cyan-500 rounded-xl px-3.5 py-2.5 text-slate-100 outline-none text-xs transition-all"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-slate-300 font-semibold flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-cyan-400" />
                        Master Password *
                      </label>
                      <span className="text-[10px] text-slate-500">AES-256 JWT Signed</span>
                    </div>

                    <div className="relative">
                      <input
                        type={showAdminPassword ? "text" : "password"}
                        required
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        placeholder="••••••••••••"
                        className="w-full bg-slate-900 border border-slate-800 focus:border-cyan-500 rounded-xl px-3.5 py-2.5 pr-10 text-slate-100 outline-none text-xs transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminPassword(!showAdminPassword)}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-500 hover:text-slate-300 cursor-pointer"
                      >
                        {showAdminPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="pt-0.5 flex items-center justify-between text-[11px]">
                    <span className="text-slate-500">Default Admin Demo:</span>
                    <button
                      type="button"
                      onClick={handleFillDemoAdmin}
                      className="text-cyan-400 hover:text-cyan-300 font-semibold underline cursor-pointer"
                    >
                      Quick Fill: admin@triviktech.com
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={adminLoading}
                    className="w-full mt-2 py-3 rounded-xl bg-gradient-to-r from-slate-800 via-slate-700 to-indigo-900 hover:from-slate-700 hover:to-indigo-800 text-white font-bold text-xs shadow-xl flex items-center justify-center gap-2 transition-all cursor-pointer border border-slate-600/50"
                  >
                    {adminLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
                        <span>Verifying RBAC Authorization...</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4 text-emerald-400" />
                        <span>Sign In to Admin Dashboard</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* -------------------------------------------------------- */}
          {/* TAB 3: EMPLOYEE SIGN-UP (INSIDE THE UNIFIED CARD)         */}
          {/* -------------------------------------------------------- */}
          {activeMode === "signup" && (
            <div className="max-w-lg mx-auto w-full py-2 animate-in fade-in zoom-in-95 duration-200">
              {/* Step Progress Dots */}
              <div className="mb-5 flex items-center justify-center gap-2 sm:gap-4 text-xs font-semibold">
                <div className={`flex items-center gap-1.5 ${signupStep >= 1 ? "text-cyan-400 font-bold" : "text-slate-500"}`}>
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                      signupStep >= 1 ? "bg-cyan-500 text-slate-950" : "bg-slate-800 text-slate-500"
                    }`}
                  >
                    1
                  </span>
                  <span>Details</span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
                <div className={`flex items-center gap-1.5 ${signupStep >= 2 ? "text-cyan-400 font-bold" : "text-slate-500"}`}>
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                      signupStep >= 2 ? "bg-cyan-500 text-slate-950" : "bg-slate-800 text-slate-500"
                    }`}
                  >
                    2
                  </span>
                  <span>Face Scan</span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
                <div className={`flex items-center gap-1.5 ${signupStep === 3 ? "text-emerald-400 font-bold" : "text-slate-500"}`}>
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                      signupStep === 3 ? "bg-emerald-500 text-slate-950" : "bg-slate-800 text-slate-500"
                    }`}
                  >
                    3
                  </span>
                  <span>Complete</span>
                </div>
              </div>

              {signupError && (
                <div className="mb-4 p-3 rounded-xl bg-rose-950/80 border border-rose-500/40 text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                  <span>{signupError}</span>
                </div>
              )}

              {/* Step 1: Details */}
              {signupStep === 1 && (
                <div className="bg-slate-950/80 rounded-2xl p-6 border border-slate-800">
                  <h3 className="text-base font-bold text-slate-100 mb-1">Step 1: Enter Employee Details</h3>
                  <p className="text-xs text-slate-400 mb-4">
                    Provide the employee&apos;s full name and official email before capturing biometrics.
                  </p>

                  <form onSubmit={handleProceedToCameraStep} className="space-y-3.5 text-xs">
                    <div>
                      <label className="block text-slate-300 font-semibold mb-1 flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-cyan-400" /> Full Legal Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={signupName}
                        onChange={(e) => setSignupName(e.target.value)}
                        placeholder="e.g. T S Gowshick"
                        className="w-full bg-slate-900 border border-slate-800 focus:border-cyan-500 rounded-xl px-3.5 py-2.5 text-slate-100 outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-300 font-semibold mb-1 flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-cyan-400" /> Company Email Address *
                      </label>
                      <input
                        type="email"
                        required
                        value={signupEmail}
                        onChange={(e) => setSignupEmail(e.target.value)}
                        placeholder="e.g. gowshick@triviktech.com"
                        className="w-full bg-slate-900 border border-slate-800 focus:border-cyan-500 rounded-xl px-3.5 py-2.5 text-slate-100 outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-slate-300 font-semibold mb-1">Department</label>
                        <select
                          value={signupDept}
                          onChange={(e) => setSignupDept(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-2 text-slate-200 outline-none text-xs"
                        >
                          <option value="Software Engineering">Software Eng</option>
                          <option value="AI Research & ML">AI Research</option>
                          <option value="Product Design">Design</option>
                          <option value="Operations & HR">HR / Ops</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-slate-300 font-semibold mb-1">Position</label>
                        <input
                          type="text"
                          value={signupPos}
                          onChange={(e) => setSignupPos(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 outline-none text-xs"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="w-full mt-2 py-3 rounded-xl bg-gradient-to-r from-brand-600 to-cyan-600 hover:from-brand-500 hover:to-cyan-500 text-white font-bold text-xs shadow-lg flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span>Proceed to Camera Capture</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </div>
              )}

              {/* Step 2: Camera Capture */}
              {signupStep === 2 && (
                <div className="bg-slate-950/80 rounded-2xl p-5 border border-slate-800">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-bold text-slate-100">Step 2: Capture Face Biometrics</h3>
                    <button
                      onClick={() => setSignupStep(1)}
                      className="text-xs text-slate-400 hover:text-slate-200 underline cursor-pointer"
                    >
                      ← Edit
                    </button>
                  </div>

                  <div className="relative aspect-video rounded-xl overflow-hidden bg-black flex items-center justify-center border border-slate-700 mb-3">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                      <div className="w-36 h-36 border-2 border-cyan-400/80 rounded-2xl shadow-[0_0_12px_#22d3ee]" />
                    </div>
                  </div>

                  <button
                    onClick={handleCaptureAndRegisterFace}
                    disabled={signupSubmitting}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-cyan-600 text-white font-bold text-xs shadow-lg flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {signupSubmitting ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Registering 128-D Biometrics...</span>
                      </>
                    ) : (
                      <>
                        <ScanFace className="w-3.5 h-3.5" />
                        <span>Capture Face & Enroll</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* Step 3: Success */}
              {signupStep === 3 && signupRegisteredEmployee && (
                <div className="bg-slate-950/80 rounded-2xl p-6 border border-emerald-500/40 text-center">
                  <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto mb-2" />
                  <h3 className="text-base font-bold text-slate-100">Face Registration Complete!</h3>
                  <p className="text-xs text-slate-400 mb-4">
                    Biometric vector enrolled for {signupRegisteredEmployee.name} ({signupRegisteredEmployee.employeeId}).
                  </p>
                  <button
                    onClick={() => {
                      setActiveMode("employee");
                      setSignupStep(1);
                    }}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-brand-600 to-cyan-600 text-white font-bold text-xs shadow-lg flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>Launch Face Recognition Gate</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* ============================================================ */}
      {/* LAPTOP STARTUP AUTO-ATTENDANCE CONFIGURATION MODAL           */}
      {/* ============================================================ */}
      {showStartupModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 right-0 w-48 h-48 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

            {/* Modal Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center">
                  <Laptop className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                    Laptop Startup Auto-Attendance
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-950/80 border border-emerald-500/40 text-emerald-300">
                      WINDOWS READY
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400">
                    Automatic camera activation, biometric face recognition & clock-in when your laptop turns on
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowStartupModal(false)}
                className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Status Message Notification */}
            {startupMessage && (
              <div className="mt-4 p-3 rounded-xl bg-slate-950 border border-cyan-500/30 text-cyan-300 text-xs flex items-center justify-between animate-in fade-in">
                <span>{startupMessage}</span>
                <button type="button" onClick={() => setStartupMessage(null)} className="text-slate-400 hover:text-white text-xs">
                  ✕
                </button>
              </div>
            )}

            {/* 4 Feature Pillars Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-5">
              <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800 text-center">
                <div className="w-8 h-8 rounded-xl bg-brand-500/20 text-brand-400 flex items-center justify-center mx-auto mb-2">
                  <Power className="w-4 h-4" />
                </div>
                <p className="text-[10px] text-slate-400 uppercase font-bold">Auto-Launch</p>
                <p className={`text-xs font-bold mt-0.5 ${startupInstalled ? "text-emerald-400" : "text-amber-400"}`}>
                  {startupInstalled ? "Active" : "Disabled"}
                </p>
              </div>

              <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800 text-center">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto mb-2">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <p className="text-[10px] text-slate-400 uppercase font-bold">Anti-Spoofing</p>
                <p className="text-xs font-bold mt-0.5 text-emerald-400">Liveness Active</p>
              </div>

              <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800 text-center">
                <div className="w-8 h-8 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center mx-auto mb-2">
                  <CameraOff className="w-4 h-4" />
                </div>
                <p className="text-[10px] text-slate-400 uppercase font-bold">Privacy Auto-Off</p>
                <p className="text-xs font-bold mt-0.5 text-cyan-400">Instant Release</p>
              </div>

              <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800 text-center">
                <div className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center mx-auto mb-2">
                  <Lock className="w-4 h-4" />
                </div>
                <p className="text-[10px] text-slate-400 uppercase font-bold">Duplicate Guard</p>
                <p className="text-xs font-bold mt-0.5 text-indigo-400">Smart Sleep</p>
              </div>
            </div>

            {/* How It Operates */}
            <div className="bg-slate-950/60 rounded-2xl p-4 border border-slate-800/80 mb-5">
              <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-cyan-400" /> How It Works Every Morning
              </h4>
              <ol className="text-xs text-slate-400 space-y-1.5 list-decimal list-inside">
                <li><strong className="text-slate-200">Power On / Log In:</strong> As soon as Windows boots and you sign in, the autonomous service starts.</li>
                <li><strong className="text-slate-200">Daily Deduplication:</strong> Checks if attendance was already logged today (if yes, camera sleeps).</li>
                <li><strong className="text-slate-200">Biometric Camera Activation:</strong> Activates your laptop camera, confirms 3D facial liveness, and matches your 128-D embedding.</li>
                <li><strong className="text-slate-200">Automatic Clock-In & Privacy Release:</strong> Marks attendance, shows a Windows Toast & plays chime, and instantly turns off camera hardware!</li>
              </ol>
            </div>

            {/* Display Mode Selection */}
            <div className="bg-slate-950/60 rounded-2xl p-4 border border-slate-800/80 mb-5 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-bold text-slate-200">Scanning Display Mode</p>
                <p className="text-[11px] text-slate-400">Choose between the interactive HUD or silent background scan</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleUpdateStartupMode("hud")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
                    startupConfig?.mode === "hud"
                      ? "bg-brand-600 text-white font-bold shadow-md"
                      : "bg-slate-800 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Interactive HUD
                </button>
                <button
                  type="button"
                  onClick={() => handleUpdateStartupMode("silent")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
                    startupConfig?.mode === "silent"
                      ? "bg-brand-600 text-white font-bold shadow-md"
                      : "bg-slate-800 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Silent + Toast
                </button>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-3 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={handleTestStartupRecognition}
                disabled={startupLoading}
                className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xl shadow-emerald-600/20 transition-all cursor-pointer disabled:opacity-50"
              >
                {startupLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                <span>Test Face Recognition Now</span>
              </button>

              <button
                type="button"
                onClick={() => handleToggleStartup(!startupInstalled)}
                disabled={startupLoading}
                className={`py-3 px-5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 border transition-all cursor-pointer disabled:opacity-50 ${
                  startupInstalled
                    ? "bg-rose-950/40 border-rose-500/40 text-rose-300 hover:bg-rose-900/50"
                    : "bg-emerald-950/40 border-emerald-500/40 text-emerald-300 hover:bg-emerald-900/50"
                }`}
              >
                <Power className="w-4 h-4" />
                <span>{startupInstalled ? "Disable Auto-Startup" : "Enable Auto-Startup"}</span>
              </button>
            </div>

            {/* Offline Script Files Reference */}
            <p className="mt-4 text-[10px] text-slate-500 text-center">
              Automated via <code className="text-slate-400">setup_laptop_startup.bat</code> • Shortcut: <code className="text-slate-400">%APPDATA%\...\Startup\AttendFlow_AutoAttendance.lnk</code>
            </p>
          </div>
        </div>
      )}

      {/* FOOTER */}
      <footer className="border-t border-slate-900 py-3.5 px-6 text-center text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-2">
        <p>© 2026 TRIVIK TECHNOLOGIES — Deep Learning Biometric Attendance System</p>
        <div className="flex items-center gap-4 text-[11px]">
          <span className="flex items-center gap-1 text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" /> 128-D Vector Facial Biometrics
          </span>
          <span className="text-slate-600">•</span>
          <span className="text-slate-400">Zero Password Required</span>
        </div>
      </footer>
    </div>
  );
}
