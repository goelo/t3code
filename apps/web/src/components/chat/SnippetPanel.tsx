import { Suspense } from "react";
import { useRenderedAppearance } from "../../hooks/useTheme";
import { resolveDiffThemeName } from "../../lib/diffRendering";
import type { SnippetSurface } from "../../rightPanelStore";
import { RenderErrorBoundary } from "../RenderErrorBoundary";
import { SuspenseShikiCodeBlock } from "./MarkdownCodeBlock";

/** A code block from the conversation at panel size. */
export default function SnippetPanel({ surface }: { surface: SnippetSurface }) {
  const themeName = resolveDiffThemeName(useRenderedAppearance());
  const plain = (
    <pre>
      <code>{surface.code}</code>
    </pre>
  );
  return (
    <div
      dir="ltr"
      tabIndex={0}
      role="region"
      aria-label={surface.title}
      className="chat-markdown h-full min-h-0 overflow-auto bg-code focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      <div className="chat-markdown-codeblock w-max min-w-full" data-wrap="false">
        <RenderErrorBoundary
          resetKeys={[surface.code, surface.language, themeName]}
          fallback={plain}
        >
          <Suspense fallback={plain}>
            <SuspenseShikiCodeBlock
              className={`language-${surface.language}`}
              code={surface.code}
              themeName={themeName}
              isStreaming={false}
            />
          </Suspense>
        </RenderErrorBoundary>
      </div>
    </div>
  );
}
