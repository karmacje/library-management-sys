"use client";

import { useEffect, useRef, useState } from "react";

// Camera frames and streams live only in memory. Closing invalidates permission,
// playback, and capture responses that arrive after the dialog was dismissed.
export function useCoverCamera(addFiles: (files: File[], replaceId?: string, isCurrent?: () => boolean) => Promise<void>, nextNumber: number) {
  const [camera, setCamera] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [cameraReplacement, setCameraReplacement] = useState<string | undefined>();
  const [capturing, setCapturing] = useState(false);
  const cameraAttempt = useRef(0);
  const captureAttempt = useRef<number | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => () => {
    cameraAttempt.current++;
    stream.current?.getTracks().forEach((track) => track.stop());
  }, []);

  async function startCamera(replaceId?: string) {
    const attempt = ++cameraAttempt.current;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    setCameraReplacement(replaceId);
    setCamera(true);
    setCameraError("");
    setCameraReady(false);
    try {
      const next = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } }, audio: false,
      });
      if (cameraAttempt.current !== attempt) {
        next.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = next;
      if (!video.current) throw new Error("Camera dialog is unavailable");
      video.current.srcObject = next;
      await video.current.play();
      if (cameraAttempt.current === attempt) setCameraReady(true);
    } catch {
      if (cameraAttempt.current !== attempt) return;
      stream.current?.getTracks().forEach((track) => track.stop());
      stream.current = null;
      setCameraError("Camera access is unavailable. Check browser permissions or upload images instead.");
    }
  }
  function closeCamera() {
    cameraAttempt.current++;
    captureAttempt.current = null;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    setCamera(false);
    setCameraReplacement(undefined);
    setCameraReady(false);
    setCapturing(false);
  }
  async function capture() {
    if (!video.current?.videoWidth || !cameraReady || captureAttempt.current !== null) return;
    const attempt = cameraAttempt.current;
    captureAttempt.current = attempt;
    setCapturing(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = video.current.videoWidth;
      canvas.height = video.current.videoHeight;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Cannot prepare a frame");
      context.drawImage(video.current, 0, 0);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
      if (cameraAttempt.current !== attempt) return;
      if (!blob) throw new Error("Cannot prepare a frame");
      await addFiles([new File([blob], `Camera cover ${nextNumber}.jpg`, { type: "image/jpeg" })], cameraReplacement, () => cameraAttempt.current === attempt);
    } catch {
      if (cameraAttempt.current === attempt) setCameraError("Could not capture this frame. Try again or upload a cover.");
    } finally {
      if (captureAttempt.current === attempt) {
        captureAttempt.current = null;
        setCapturing(false);
      }
    }
  }
  return { camera, cameraReady, cameraError, cameraReplacement, capturing, video, startCamera, closeCamera, capture };
}
