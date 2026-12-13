import { LiveQuoteProvider } from "@/components/workspace/live-quote-provider";
import { StockDataWarmup } from "@/components/workspace/stock-data-warmup";
import { WorkspaceTopbar } from "@/components/workspace/workspace-topbar";

export default async function StockLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ ticker: string }>;
}) {
  const { ticker } = await params;
  const normalized = ticker.trim().toUpperCase();

  return (
    <LiveQuoteProvider ticker={normalized}>
      <StockDataWarmup ticker={normalized} />
      <div className="workspace">
        <a className="workspace-skip-link" href="#stock-workspace-content">
          Skip to company analysis
        </a>
        <WorkspaceTopbar ticker={normalized} />
        <div className="workspace__main">
          <div id="stock-workspace-content">{children}</div>
        </div>
      </div>
    </LiveQuoteProvider>
  );
}
