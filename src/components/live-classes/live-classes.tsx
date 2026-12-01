"use client";

import { useEffect, useRef } from "react";

interface LiveClassProps {
  meetingNumber: string;
  password: string;
  userName: string;
  role: 0 | 1; // 1 = Teacher (Host), 0 = Student (Attendee)
}

export default function LiveClass({
  meetingNumber,
  password,
  userName,
  role,
}: LiveClassProps) {
  const initializedRef = useRef(false);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

    const initClass = async () => {
      try {
        const { ZoomMtg } = await import("@zoom/meetingsdk");
        ZoomMtg.preLoadWasm();
        ZoomMtg.prepareWebSDK();

        const res = await fetch("/api/zoom/join-class", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ meetingNumber, role }),
        });

        const data = await res.json();

        if (!res.ok || !data.signature) {
          console.error("Failed to get Zoom join config:", data.error);
          alert(data.error || "Failed to initialize class");
          return;
        }

        const { signature, zakToken } = data;

        ZoomMtg.init({
          leaveUrl: window.location.origin,
          patchJsMedia: true,
          success: async () => {
            try {
              await ZoomMtg.join({
                signature,
                meetingNumber,
                passWord: password,
                userName,
                ...(role === 1 && zakToken ? { zak: zakToken } : {}),
              });
              console.log("Joined class successfully");
            } catch (err) {
              console.error("Zoom join error:", err);
            }
          },
          error: (err: unknown) => console.error("Zoom init error:", err),
        });
      } catch (err) {
        console.error("Unexpected Zoom error:", err);
      }
    };

    initClass();
  }, [meetingNumber, password, userName, role]);

  return <div id="zmmtg-root" className="w-full h-screen" />;
}
