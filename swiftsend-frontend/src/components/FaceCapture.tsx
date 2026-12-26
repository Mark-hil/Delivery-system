import React, { useEffect, useRef, useState } from "react";
import { uploadMediaToCloud } from "@/services/mockApi";
import { captureNativePhotoDataUrl, isNativeMobile } from "@/services/nativeBridge";

interface Props {
  value: string | null;
  onChange: (uri: string) => void;
}

type CameraState = "idle" | "starting" | "live" | "unavailable";

export const FaceCapture: React.FC<Props> = ({ value, onChange }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<CameraState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  useEffect(() => stopStream, []);

  const startCamera = async () => {
    setError(null);
    if (isNativeMobile()) {
      setState("starting");
      try {
        const dataUrl = await captureNativePhotoDataUrl("camera", "front");
        setState("idle");
        if (!dataUrl) return;
        setUploading(true);
        try {
          const cloudUrl = await uploadMediaToCloud(dataUrl, "face");
          onChange(cloudUrl);
        } catch {
          onChange(dataUrl);
        } finally {
          setUploading(false);
        }
        return;
      } catch {
        setError("Camera permission denied. You can upload a photo instead.");
        setState("unavailable");
        return;
      }
    }
    setState("starting");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Camera not supported in this browser.");
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 480 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setState("live");
    } catch {
      setError("Couldn't access the camera. You can upload a photo instead.");
      setState("unavailable");
    }
  };

  const capture = async () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement("canvas");
    const size = Math.min(video.videoWidth, video.videoHeight);
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const sx = (video.videoWidth - size) / 2;
    const sy = (video.videoHeight - size) / 2;
    ctx.translate(size, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sx, sy, size, size, 0, 0, size, size);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    stopStream();
    setState("idle");

    setUploading(true);
    try {
      const cloudUrl = await uploadMediaToCloud(dataUrl, "face");
      onChange(cloudUrl);
    } catch {
      onChange(dataUrl);
    } finally {
      setUploading(false);
    }
  };

  const retake = () => {
    onChange("");
    startCamera();
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const cloudUrl = await uploadMediaToCloud(file, "face");
      onChange(cloudUrl);
    } catch {
      onChange(URL.createObjectURL(file));
    } finally {
      setUploading(false);
    }
  };

  if (uploading) {
    return (
      <div style={{ textAlign: "center", margin: "20px 22px" }}>
        <div className="spinner" style={{ margin: "0 auto 10px" }} />
        <p style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink-soft)" }}>
          Uploading selfie to Cloudinary…
        </p>
      </div>
    );
  }

  if (value) {
    return (
      <div style={{ textAlign: "center", margin: "0 22px 14px" }}>
        <img
          src={value}
          alt="Captured selfie"
          style={{ width: 140, height: 140, borderRadius: "50%", objectFit: "cover", border: "3px solid var(--green)" }}
        />
        <div>
          <button type="button" className="link-text" style={{ background: "none", border: "none", fontSize: 12, marginTop: 10 }} onClick={retake}>
            Retake photo
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ margin: "0 22px 14px" }}>
      <div
        style={{
          width: 180,
          height: 180,
          borderRadius: "50%",
          overflow: "hidden",
          margin: "0 auto 12px",
          background: "var(--bg)",
          border: "2px dashed var(--line)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
        }}
      >
        {state === "live" ? (
          <video ref={videoRef} playsInline muted style={{ width: "100%", height: "100%", objectFit: "cover", transform: "scaleX(-1)" }} />
        ) : (
          <span style={{ fontSize: 40 }}>🤳</span>
        )}
      </div>

      {state === "live" ? (
        <button type="button" className="btn btn-primary" onClick={capture} style={{ maxWidth: 220, margin: "0 auto" }}>
          📸 Capture
        </button>
      ) : (
        <button type="button" className="btn btn-primary" onClick={startCamera} disabled={state === "starting"} style={{ maxWidth: 240, margin: "0 auto" }}>
          {state === "starting" ? "Starting camera…" : "Take a selfie"}
        </button>
      )}

      {error && (
        <div style={{ textAlign: "center", marginTop: 10 }}>
          <p style={{ fontSize: 11.5, color: "var(--danger)", marginBottom: 6 }}>{error}</p>
          <button type="button" className="link-text" style={{ background: "none", border: "none", fontSize: 12 }} onClick={() => fileInputRef.current?.click()}>
            Upload a photo instead
          </button>
          <input
            ref={fileInputRef}
            id="face-photo-upload"
            name="facePhoto"
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            onChange={handleFile}
          />
        </div>
      )}
    </div>
  );
};
