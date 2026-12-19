import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MONO // Habit & Life OS",
    short_name: "MONO",
    description:
      "Calm, 5mm grid-paper digital bullet journal, habit matrix, and daily reflection OS.",
    start_url: "/",
    display: "standalone",
    background_color: "#F8F7F4",
    theme_color: "#D97706",
  };
}
