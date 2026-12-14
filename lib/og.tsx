import { ImageResponse } from "next/og";
import { siteConfig } from "@/config/site";

const size = { width: 1200, height: 630 };

/** Shared Open Graph card. Pages inherit it; /book and /gallery re-export it with their own title. */
export function ogCard(title: string, subtitle: string) {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "flex-end", padding: 72, background: "linear-gradient(120deg, #0b3fb5 0%, #1660f0 100%)", color: "#ffffff", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", fontSize: 28, fontWeight: 600, color: "#ffcf75" }}>{siteConfig.name}</div>
        <div style={{ display: "flex", fontSize: 96, fontWeight: 700, letterSpacing: -3, lineHeight: 1.05, marginTop: 16 }}>{title}</div>
        <div style={{ display: "flex", fontSize: 34, marginTop: 24, color: "#dbe6ff" }}>{subtitle}</div>
        <div style={{ display: "flex", position: "absolute", top: 60, right: 72, width: 140, height: 140, borderRadius: 999, background: "#ffb020" }} />
      </div>
    ),
    size,
  );
}

