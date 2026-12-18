import type { Metadata, Viewport } from "next";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/figtree";
import "@fontsource/silkscreen/400.css";
import "@fontsource/silkscreen/700.css";
import "katex/dist/katex.min.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Teaching a computer to play Tetris | CMP4501 group 3",
  description:
    "Two reinforcement learning agents (approximate Q-learning and tabular Q-learning) learn Tetris. Watch them learn, see the results and the failures.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#EEF1F7",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#top">Skip to content</a>
        {children}
      </body>
    </html>
  );
}
