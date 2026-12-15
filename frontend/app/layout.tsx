import { AssistantDock } from "@/components/NexoraChat";
import type { Metadata } from "next";

import Providers from "@/components/Providers";
import "./globals.css";

import "./nexora.css";
import "./access.css";
export const metadata: Metadata = {
  title: "NEXORA AI",
  description: "Prepare datasets, explore patterns and evaluate predictive models.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      style={{fontFamily:"system-ui, sans-serif"}}
    >
      <body>
        <Providers>
          {children}
          <AssistantDock />
        </Providers>
      </body>
    </html>
  );
}