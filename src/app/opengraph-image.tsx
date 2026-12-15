import { ImageResponse } from "next/og";

export const alt =
  "LCC Institute — Learn Competition Classes in Bhind, Madhya Pradesh";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          width: "100%",
          height: "100%",
          alignItems: "center",
          justifyContent: "center",
          background:
            "linear-gradient(135deg, #fffdf8 0%, #fff8e6 62%, #f5a800 100%)",
          color: "#15493f",
          fontFamily: "Arial, sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            width: "1050px",
            height: "500px",
            flexDirection: "column",
            justifyContent: "center",
            border: "3px solid #15493f",
            borderRadius: "36px",
            background: "#fffdf8",
            padding: "64px",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              color: "#d69300",
              fontSize: 28,
              fontWeight: 700,
              letterSpacing: 4,
            }}
          >
            LCC INSTITUTE
          </div>
          <div
            style={{
              display: "flex",
              marginTop: 20,
              fontSize: 64,
              fontWeight: 800,
              letterSpacing: -2,
            }}
          >
            Learn Competition Classes
          </div>
          <div
            style={{
              display: "flex",
              marginTop: 24,
              color: "#444",
              fontSize: 30,
            }}
          >
            Bilingual exam preparation in Bhind, Madhya Pradesh
          </div>
        </div>
      </div>
    ),
    size,
  );
}
