import "@fontsource-variable/inter";
import "@xyflow/react/dist/style.css";
import "./globals.css";
import Shell from "@/components/shell";
import { TooltipProvider } from "@/components/ui/tooltip";
export const metadata = {
  title: "ForgeMind · Equipment diagnostics and maintenance planning",
  description:
    "Replay equipment readings, investigate faults and compare maintenance costs in a local workspace.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <TooltipProvider delayDuration={200}>
          <Shell>{children}</Shell>
        </TooltipProvider>
      </body>
    </html>
  );
}
