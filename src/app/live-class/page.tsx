"use client";

import { useState } from "react";
import LiveClass from "@/components/live-classes/live-classes";

export default function LiveClassPage() {
  const [topic, setTopic] = useState("Maths Live Class");
  const [meetingInfo, setMeetingInfo] = useState<{
    meetingNumber: string;
    password: string;
  } | null>(null);
  const [role, setRole] = useState<0 | 1 | null>(null);
  const [loading, setLoading] = useState(false);

  // 1. Class Schedule / Create karne ka function
  const handleCreateClass = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/zoom/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          duration: 45,
        }),
      });

      const data = await res.json();
      if (data.meetingNumber) {
        setMeetingInfo({
          meetingNumber: data.meetingNumber,
          password: data.password,
        });
      } else {
        alert("Error creating class: " + JSON.stringify(data.error));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // Agar Teacher ya Student ne join click kiya hai toh LiveClass component dikhayein
  if (meetingInfo && role !== null) {
    return (
      <LiveClass
        meetingNumber={meetingInfo.meetingNumber}
        password={meetingInfo.password}
        userName={role === 1 ? "Teacher (Host)" : "Student"}
        role={role}
      />
    );
  }

  return (
    <div className="p-8 max-w-md mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Zoom Live Class Test</h1>

      {/* Step A: Create Class */}
      <div className="space-y-3 border p-4 rounded">
        <label className="block font-medium">Class Topic</label>
        <input
          type="text"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          className="border p-2 w-full rounded"
        />
        <button
          onClick={handleCreateClass}
          disabled={loading}
          className="bg-blue-600 text-white px-4 py-2 rounded w-full"
        >
          {loading ? "Creating Class..." : "1. Schedule / Create Class"}
        </button>
      </div>

      {/* Step B: Join as Teacher or Student */}
      {meetingInfo && (
        <div className="space-y-3 border p-4 rounded bg-gray-50">
          <p className="text-sm">
            <strong>Meeting ID:</strong> {meetingInfo.meetingNumber}
          </p>
          <p className="text-sm">
            <strong>Password:</strong> {meetingInfo.password}
          </p>

          <div className="flex gap-3 pt-2">
            <button
              onClick={() => setRole(1)}
              className="bg-green-600 text-white px-4 py-2 rounded flex-1"
            >
              Start as Teacher (Host)
            </button>
            <button
              onClick={() => setRole(0)}
              className="bg-purple-600 text-white px-4 py-2 rounded flex-1"
            >
              Join as Student
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
