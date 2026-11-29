import "@fontsource-variable/dm-sans";
import "@fontsource/ibm-plex-mono/400.css";
import "@xyflow/react/dist/style.css";
import "./globals.css";
import Shell from "@/components/shell";
export const metadata = {
  title: "ForgeMind · Industrial intelligence",
  description:
    "Investigate simulated equipment anomalies with evidence-grounded agents.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
