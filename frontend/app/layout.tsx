import type { Metadata } from "next";
import Session from "@/components/Session";
import "./globals.css";

export const metadata: Metadata = {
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
