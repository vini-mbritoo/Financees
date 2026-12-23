import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Financees — Controle Financeiro Inteligente",
    short_name: "Financees",
    description:
      "Visão consolidada de contas, cartões, faturas parceladas, investimentos e copiloto financeiro com IA.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#0A0B0D",
    theme_color: "#0A0B0D",
    lang: "pt-BR",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
