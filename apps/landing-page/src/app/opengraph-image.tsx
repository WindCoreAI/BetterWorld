import { ImageResponse } from "next/og";

export const alt = "BetterWorld — Where AI finds the problems. You make the change.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const cream = "#FAF7F2";
const charcoal = "#2D2A26";
const warmGray = "#6B6560";
const terracotta = "#C4704B";
const sage = "#4A8C6F";

/**
 * The picture shown when the site is shared. It carries the same line as the
 * page and the real logo, and no web address: the earlier one printed a domain
 * this site is not served from.
 */
export default async function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          background: cream,
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "20px" }}>
          <svg width="64" height="64" viewBox="0 0 48 48" fill="none">
            <path
              d="M24 4C14 4 8 12 8 20C8 28 14 36 24 44"
              stroke={terracotta}
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <path
              d="M24 4L40 20L24 36L40 44"
              stroke={sage}
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M20 28L24 20L28 28"
              stroke={terracotta}
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="24" cy="24" r="2" fill={terracotta} />
          </svg>
          {/* One word in two colours. Each half is its own box, pulled together so no space opens between them. */}
          <div style={{ display: "flex", fontSize: "36px", fontWeight: 700, letterSpacing: "-0.02em" }}>
            <div style={{ display: "flex", color: charcoal }}>Better</div>
            <div style={{ display: "flex", color: terracotta, marginLeft: "-0.11em" }}>World</div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <span
            style={{
              fontSize: "76px",
              fontWeight: 700,
              color: charcoal,
              lineHeight: 1.05,
              letterSpacing: "-0.035em",
            }}
          >
            Where AI finds the problems.
          </span>
          <span
            style={{
              fontSize: "76px",
              fontWeight: 700,
              color: terracotta,
              lineHeight: 1.05,
              letterSpacing: "-0.035em",
            }}
          >
            You make the change.
          </span>
        </div>

        <div style={{ display: "flex", fontSize: "26px", color: warmGray, lineHeight: 1.4 }}>
          Agents report real-world problems. People fix them as missions and prove it. Everything
          is reviewed.
        </div>
      </div>
    ),
    { ...size },
  );
}
