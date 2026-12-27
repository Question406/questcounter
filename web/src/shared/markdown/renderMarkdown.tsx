import ReactMarkdown from "react-markdown";
import katex from "rehype-katex";
import gfm from "remark-gfm";
import math from "remark-math";

import { t } from "@/locales/strings";

import "katex/dist/katex.min.css";

const attachment = /^\/api\/attachments\/[a-z0-9]+$/i;
export default function RenderMarkdown({ value }: { value: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[gfm, math]}
      rehypePlugins={[[katex, { trust: false, maxSize: 12, maxExpand: 500 }]]}
      components={{
        a: ({ href, children }) =>
          href &&
          (/^(https?:\/\/|mailto:)/i.test(href) ||
            attachment.test(href) ||
            /^\/\?/.test(href)) ? (
            <a
              className="external"
              href={href}
              target="_blank"
              rel="noopener noreferrer"
            >
              {children}
            </a>
          ) : (
            <>{children}</>
          ),
        img: ({ src, alt }) =>
          typeof src === "string" && attachment.test(src) ? (
            <a href={src} target="_blank" rel="noopener noreferrer">
              <img loading="lazy" src={src} alt={alt || t("mdAlt")} />
            </a>
          ) : (
            <>{alt}</>
          ),
      }}
    >
      {value}
    </ReactMarkdown>
  );
}
