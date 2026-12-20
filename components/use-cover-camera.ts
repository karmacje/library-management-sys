"use client";

import { useEffect, useRef, useState } from "react";

// Own the temporary camera stream independently of Catalog orchestration.
export function useCoverCamera(addFiles: (files: File[]) => Promise<void>, nextNumber: number) {
  const [camera, setCamera] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const cameraAttempt = useRef(0);
  const stream = useRef<MediaStream | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => () => {
    cameraAttempt.current++;
    stream.current?.getTracks().forEach((track) => track.stop());
  }, []);
  async function startCamera() {
    const attempt = ++cameraAttempt.current;
    setCamera(true);
    setCameraError("");
    setCameraReady(false);
    try {
      const next = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      if (cameraAttempt.current !== attempt) {
        next.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = next;
      if (video.current) {
        video.current.srcObject = next;
        await video.current.play();
        setCameraReady(true);
      }
    } catch {
      setCameraError(
        "Camera access is unavailable. Check browser permissions or upload images instead.",
      );
    }
  }
  function closeCamera() {
    cameraAttempt.current++;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setCamera(false);
    setCameraReady(false);
  }
  async function capture() {
    if (!video.current?.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.current.videoWidth;
    canvas.height = video.current.videoHeight;
    canvas.getContext("2d")?.drawImage(video.current, 0, 0);
    const blob = await new Promise<Blob | null>((r) =>
      canvas.toBlob(r, "image/jpeg", 0.9),
    );
    if (blob)
      await addFiles([
        new File([blob], `Camera cover ${nextNumber}.jpg`, {
          type: "image/jpeg",
        }),
      ]);
  }
  return { camera, cameraReady, cameraError, video, startCamera, closeCamera, capture };
}
