import katex from "katex";
import m from "./Math.module.css";

// KaTeX runs at build time. The page ships only HTML and CSS, no math JavaScript.
export function Tex({ tex, block = false, label }: { tex: string; block?: boolean; label?: string }) {
  const html = katex.renderToString(tex, { displayMode: block, throwOnError: false, output: "htmlAndMathml" });
  if (block) {
    // tabIndex lets keyboard users scroll long equations sideways on small screens.
    return (
      <div className={`tex-block ${m.well}`} role="group" aria-label={label ?? "Equation"} tabIndex={0}
        dangerouslySetInnerHTML={{ __html: html }} />
    );
  }
  return <span className="tex-inline" dangerouslySetInnerHTML={{ __html: html }} />;
}
