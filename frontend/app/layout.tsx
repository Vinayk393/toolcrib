import type { Metadata } from "next";
import Session from "@/components/Session";
import "./globals.css";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL
  ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : undefined);

export const metadata: Metadata = {
  ...(siteUrl ? { metadataBase: new URL(siteUrl) } : {}),
  openGraph: {
    title: "Toolcrib — Equipment Schedule",
    description: "Reserve. Pick up. Return. Equipment scheduling and checkout tracking for labs and makerspaces.",
    type: "website",
    images: [{ url: "/toolcrib-cover.png", alt: "Toolcrib equipment scheduling product illustration" }],
  },
  twitter: { card: "summary_large_image", title: "Toolcrib — Equipment Schedule", images: ["/toolcrib-cover.png"] },
  title: "Toolcrib — Equipment Schedule",
  description: "Check lab equipment availability, reserve time slots, and track checkouts and returns.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Session>{children}</Session>
      </body>
    </html>
  );
}
