import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Las listas generales ahora viven dentro de cada juego (/hok/torneos, /mlbb/scrims…).
  async redirects() {
    return ["torneos", "scrims", "equipos", "jugadores", "ranking"].map((s) => ({
      source: `/${s}`,
      destination: "/",
      permanent: false,
    }));
  },
};

export default nextConfig;
