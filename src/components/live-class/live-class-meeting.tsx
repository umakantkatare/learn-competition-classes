"use client";

import { useEffect, useRef } from "react";

interface LiveClassMeetingProps {
  sdkKey: string;
  meetingNumber: string;
  password?: string;
  signature: string;
  userName: string;
  role: 0 | 1;
  zakToken?: string;
}

export function LiveClassMeeting({
  meetingNumber,
  password = "",
  signature,
  userName,
  role,
  zakToken,
}: LiveClassMeetingProps) {
  const initializedRef = useRef(false);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

    void (async () => {
      const { ZoomMtg } = await import("@zoom/meetingsdk");
      ZoomMtg.preLoadWasm();
      ZoomMtg.prepareWebSDK();
      ZoomMtg.init({
        leaveUrl: window.location.origin,
        patchJsMedia: true,
        success: () => {
          void ZoomMtg.join({
            signature,
            meetingNumber,
            passWord: password,
            userName,
            ...(role === 1 && zakToken ? { zak: zakToken } : {}),
          }).catch((error: unknown) => {
            console.error("Zoom join failed:", error);
          });
        },
        error: (error: unknown) => {
          console.error("Zoom initialization failed:", error);
        },
      });
    })();
  }, [meetingNumber, password, role, signature, userName, zakToken]);

  return <div id="zmmtg-root" className="min-h-[70vh] w-full overflow-hidden" />;
}
