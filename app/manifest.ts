import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MONO // Habit & Life OS",
    short_name: "MONO",
    description:
      "Calm, 5mm grid-paper digital bullet journal, habit matrix, and daily reflection OS.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#1f2b3b",
    theme_color: "#1f2b3b",
    icons: [
      {
        src: "/icon-192.png?v=2",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png?v=2",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-maskable-192.png?v=2",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icon-maskable-512.png?v=2",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
