import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "LCC Institute — Learn Competition Classes",
    short_name: "LCC Institute",
    description:
      "Bilingual Hindi-English preparation classes for competitive examinations.",
    start_url: "/",
    display: "standalone",
    background_color: "#fffdf8",
    theme_color: "#f5a800",
    icons: [
      {
        src: "/images/LCC-logo.png",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
