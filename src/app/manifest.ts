import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Lifespan",
    short_name: "Lifespan",
    description: "One life. Every choice. A text-based life simulator with everything unlocked.",
    start_url: "/",
    display: "standalone",
    background_color: "#0b0d17",
    theme_color: "#0b0d17",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
