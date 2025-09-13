import React, { useEffect, useState } from "react";
import { completeCallback } from "@/lib/googleCalendar";
import { useNavigate } from "react-router-dom";

export default function OAuthCallback() {
  const [status, setStatus] = useState("Finalizing…");
  const navigate = useNavigate();

  useEffect(() => {
    (async () => {
      try {
        await completeCallback(new URLSearchParams(window.location.search));
        setStatus("Connected! Redirecting…");
        setTimeout(() => navigate("/calendar"), 800);
      } catch (e: any) {
        setStatus(`Failed: ${e.message ?? e}`);
      }
    })();
  }, [navigate]);

  return <div className="p-6">{status}</div>;
}