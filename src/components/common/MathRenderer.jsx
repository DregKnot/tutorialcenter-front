import React, { useMemo, useState } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import ExamImageLightbox from "./ExamImageLightbox";

const API_BASE_URL =
  process.env.REACT_APP_API_URL ||
  "http://tutorialcenter-back.test" ||
  "http://localhost:8000";

const MATH_DELIM_REGEX =
  /(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\$(?!\$)[\s\S]*?\$|\\\([\s\S]*?\\\))/g;
const HAS_MATH_DELIMS_REGEX = /(\$\$|\\\[|\$|\\\()/;
const HAS_LATEX_CMD_REGEX =
  /(\\(times|frac|sqrt|text|mathrm|pm|alpha|beta|gamma|delta|theta|pi|int|sum|vec|cdot|degree|circ|leq?|geq?|neq|approx|rightarrow|infty|left|right))\b/;

function resolveStorageUrl(rawSrc) {
  if (!rawSrc || typeof rawSrc !== "string") return "";
  if (
    rawSrc.startsWith("http://") ||
    rawSrc.startsWith("https://") ||
    rawSrc.startsWith("//")
  ) {
    return rawSrc;
  }
  return rawSrc.startsWith("/")
    ? `${API_BASE_URL}${rawSrc}`
    : `${API_BASE_URL}/${rawSrc}`;
}

function escapeHtml(text, { preserveLineBreaks = false } = {}) {
  let escaped = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  if (preserveLineBreaks) {
    escaped = escaped.replace(/\n/g, "<br/>");
  }
  return escaped;
}

function renderMathToken(part) {
  if (
    (part.startsWith("$$") && part.endsWith("$$")) ||
    (part.startsWith("\\[") && part.endsWith("\\]"))
  ) {
    return katex.renderToString(part.slice(2, -2).trim(), {
      displayMode: true,
      throwOnError: false,
      output: "htmlAndMathml",
    });
  }

  if (
    (part.startsWith("$") && part.endsWith("$")) ||
    (part.startsWith("\\(") && part.endsWith("\\)"))
  ) {
    const math = part.startsWith("$") ? part.slice(1, -1) : part.slice(2, -2);
    return katex.renderToString(math.trim(), {
      displayMode: false,
      throwOnError: false,
      output: "htmlAndMathml",
    });
  }

  return null;
}

function renderPlainMathText(
  rawText,
  { allowDirectLatexFallback = true, preserveLineBreaks = false } = {}
) {
  if (!rawText) return "";

  let processedText = rawText;
  const hasDelimiters = HAS_MATH_DELIMS_REGEX.test(processedText);
  const hasLatexCommands = HAS_LATEX_CMD_REGEX.test(processedText);

  if (!hasDelimiters && allowDirectLatexFallback && hasLatexCommands) {
    processedText = `\\(${processedText}\\)`;
  }

  return processedText
    .split(MATH_DELIM_REGEX)
    .map((part) => {
      if (!part) return "";
      const katexHtml = renderMathToken(part);
      if (katexHtml !== null) return katexHtml;
      return escapeHtml(part, { preserveLineBreaks });
    })
    .join("");
}

function renderRichHtmlWithMath(html, className = "") {
  if (!html || typeof html !== "string") return "";
  if (typeof DOMParser === "undefined") {
    return renderPlainMathText(html, { preserveLineBreaks: true });
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");

  // Strip dangerous or active tags
  doc
    .querySelectorAll("script, style, iframe, object, embed, form, meta, link, base")
    .forEach((node) => node.remove());

  // Sanitize attributes and resolve relative <img> URLs
  doc.body.querySelectorAll("*").forEach((el) => {
    Array.from(el.attributes).forEach((attr) => {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim();
      if (name.startsWith("on")) {
        el.removeAttribute(attr.name);
        return;
      }
      if (
        (name === "href" || name === "src" || name === "xlink:href") &&
        /^(javascript:|data:text\/)/i.test(val)
      ) {
        el.removeAttribute(attr.name);
      }
    });

    if (el.tagName === "IMG") {
      const src = el.getAttribute("src") || "";
      const resolved = resolveStorageUrl(src);
      if (!resolved) {
        el.remove();
        return;
      }
      el.setAttribute("src", resolved);
      if (!el.getAttribute("alt")) {
        el.setAttribute("alt", "Exam Diagram");
      }
      const existingClass = el.getAttribute("class") || "";
      const isOptionImg =
        existingClass.includes("exam-option-img") ||
        className.includes("exam-option");
      const baseClass = isOptionImg ? "exam-option-img" : "exam-diagram-img";
      if (!existingClass.includes(baseClass)) {
        el.setAttribute("class", `${existingClass} ${baseClass}`.trim());
      }
      if (!el.className.includes("cursor-zoom-in")) {
        el.setAttribute("class", `${el.getAttribute("class")} cursor-zoom-in`.trim());
      }
      el.setAttribute("loading", "lazy");
    }
  });

  // Collect text nodes first so DOM mutation during replacement is safe
  const textNodes = [];
  const walk = (node) => {
    if (node.nodeType === 3) {
      textNodes.push(node);
      return;
    }
    if (node.nodeType !== 1) return;
    const tag = node.tagName;
    if (
      tag === "CODE" ||
      tag === "PRE" ||
      (node.classList && node.classList.contains("katex"))
    ) {
      return;
    }
    for (let child = node.firstChild; child; child = child.nextSibling) {
      walk(child);
    }
  };
  walk(doc.body);

  textNodes.forEach((node) => {
    const normalized = (node.nodeValue || "").replace(/\u00a0/g, " ");
    const hasDelimiters = HAS_MATH_DELIMS_REGEX.test(normalized);
    const hasLatex = HAS_LATEX_CMD_REGEX.test(normalized);

    if (!hasDelimiters && !hasLatex) {
      if (normalized !== node.nodeValue) {
        node.nodeValue = normalized;
      }
      return;
    }

    const rendered = renderPlainMathText(normalized, {
      // Avoid wrapping prose paragraphs without delimiters unless the node itself is purely math-like
      allowDirectLatexFallback:
        !hasDelimiters && hasLatex && !/\s{2,}/.test(normalized.trim()),
      preserveLineBreaks: false,
    });

    const container = doc.createElement("span");
    container.innerHTML = rendered;
    const fragment = doc.createDocumentFragment();
    while (container.firstChild) {
      fragment.appendChild(container.firstChild);
    }
    node.parentNode?.replaceChild(fragment, node);
  });

  return doc.body.innerHTML;
}

function hasMeaningfulText(raw, allowRichHtml) {
  if (!raw || typeof raw !== "string") return false;
  if (!allowRichHtml) return Boolean(raw.trim());
  const stripped = raw
    .replace(/<br\s*\/?>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .trim();
  return Boolean(stripped || /<img\s+/i.test(raw));
}

export function LiveMathPreview({
  text,
  label = "Live Math Preview",
  allowRichHtml = false,
  onlyWhenMath = false,
  className = "",
}) {
  if (!hasMeaningfulText(text, allowRichHtml)) return null;
  if (onlyWhenMath && !/(\$|\\)/.test(text)) return null;

  return (
    <div
      className={`mt-2 p-2.5 rounded-xl bg-blue-50/70 dark:bg-white/5 border border-blue-100 dark:border-white/10 text-xs text-gray-900 dark:text-white flex items-start gap-2 ${className}`}
    >
      <span className="font-black text-blue-700 dark:text-[#BB9E7F] text-[10px] uppercase tracking-wider mt-0.5 shrink-0">
        {label}:
      </span>
      <div className="flex-1 min-w-0 font-medium">
        <MathRenderer
          text={text}
          allowRichHtml={allowRichHtml}
          className={
            allowRichHtml ? "block w-full quill-content" : "exam-option-renderer"
          }
        />
      </div>
    </div>
  );
}

/**
 * MathRenderer parses and renders LaTeX math within plain text strings or rich
 * Quill HTML (`allowRichHtml`), while safely preserving exam diagram <img> tags.
 */
export default function MathRenderer({
  text,
  className = "",
  allowRichHtml = false,
}) {
  const [lightboxImage, setLightboxImage] = useState(null);

  const renderedHtml = useMemo(() => {
    if (!text || typeof text !== "string") return "";

    try {
      if (allowRichHtml) {
        return renderRichHtmlWithMath(text, className);
      }

      // If text doesn't contain standard delimiters but contains explicit LaTeX commands, wrap it
      let processedText = text;
      const hasDelimiters = HAS_MATH_DELIMS_REGEX.test(processedText);
      const hasLatexCommands = HAS_LATEX_CMD_REGEX.test(processedText);

      if (!hasDelimiters && hasLatexCommands) {
        processedText = `\\(${processedText}\\)`;
      }

      const parts = processedText.split(MATH_DELIM_REGEX);

      return parts
        .map((part) => {
          if (!part) return "";

          const katexHtml = renderMathToken(part);
          if (katexHtml !== null) return katexHtml;

          // Regular text: extract and preserve safe <img> tags while escaping other HTML
          const imgRegex = /(<img\s+[^>]*src=["'][^"']+["'][^>]*>)/gi;
          const textSubparts = part.split(imgRegex);

          return textSubparts
            .map((subpart) => {
              if (/^<img\s+/i.test(subpart)) {
                const srcMatch = subpart.match(/src=["']([^"']+)["']/i);
                const altMatch = subpart.match(/alt=["']([^"']*)["']/i);
                const isOptionImg =
                  /class=["'][^"']*exam-option-img/i.test(subpart) ||
                  className.includes("exam-option");

                const rawSrc = srcMatch ? srcMatch[1] : "";
                const alt = altMatch ? altMatch[1] : "Exam Diagram";

                if (!rawSrc) return "";

                const resolvedSrc = resolveStorageUrl(rawSrc);
                const imgClass = isOptionImg
                  ? "exam-option-img cursor-zoom-in"
                  : "exam-diagram-img cursor-zoom-in";

                return `<img src="${resolvedSrc}" alt="${alt}" class="${imgClass}" loading="lazy" />`;
              }

              return escapeHtml(subpart, { preserveLineBreaks: true });
            })
            .join("");
        })
        .join("");
    } catch (err) {
      console.warn("MathRenderer error:", err);
      return text;
    }
  }, [text, className, allowRichHtml]);

  const handleContainerClick = (e) => {
    if (e.target && e.target.tagName === "IMG") {
      e.stopPropagation();
      setLightboxImage({
        src: e.target.src,
        alt: e.target.alt || "Exam diagram",
      });
    }
  };

  return (
    <>
      <span
        className={`${allowRichHtml ? "block" : "inline-block"} math-rendered-content ${className}`}
        dangerouslySetInnerHTML={{ __html: renderedHtml }}
        onClick={handleContainerClick}
      />
      {lightboxImage && (
        <ExamImageLightbox
          src={lightboxImage.src}
          alt={lightboxImage.alt}
          onClose={() => setLightboxImage(null)}
        />
      )}
    </>
  );
}
