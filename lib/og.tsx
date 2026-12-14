import { ImageResponse } from "next/og";
import { siteConfig } from "@/config/site";

const size = { width: 1200, height: 630 };

/** Shared Open Graph card. Pages inherit it; /book and /gallery re-export it with their own title. */
export function ogCard(title: string, subtitle: string) {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "flex-end", padding: 72, background: "linear-gradient(160deg, #17503c 0%, #0f3d2e 70%)", color: "#fcfcf9", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", fontSize: 28, letterSpacing: 6, color: "#c6f432", textTransform: "uppercase" }}>{siteConfig.name}</div>
        <div style={{ display: "flex", fontSize: 96, fontWeight: 800, lineHeight: 1, marginTop: 16, textTransform: "uppercase" }}>{title}</div>
        <div style={{ display: "flex", fontSize: 34, marginTop: 24, color: "#bcd2c7" }}>{subtitle}</div>
        <div style={{ display: "flex", position: "absolute", top: 60, right: 72, width: 140, height: 140, borderRadius: 999, background: "#c6f432", opacity: 0.9 }} />
      </div>
    ),
    size,
  );
}

