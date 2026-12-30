"use client";

import Link from "next/link";
import Image from "next/image";
import { localeDirection } from "@/lib/i18n/config";
import { isSafeInformationHref, type InformationBlock } from "@/lib/information/content";

export function RichText({ blocks, locale }: { blocks: InformationBlock[]; locale?: string }) {
  const direction = locale ? localeDirection(locale) : undefined;
  return (
    <div dir={direction} lang={locale} className="space-y-4 text-[15px] leading-7 text-neutral-700">
      {blocks.map((block, index) => {
        const inline = (items: { text: string; href?: string }[]) =>
          items.map((item, itemIndex) =>
            item.href && isSafeInformationHref(item.href) ? (
              <Link
                className="underline decoration-neutral-400 underline-offset-2 hover:text-neutral-950"
                href={item.href}
                key={`${index}-${itemIndex}`}
              >
                {item.text}
              </Link>
            ) : (
              <span key={`${index}-${itemIndex}`}>{item.text}</span>
            ),
          );
        if (block.type === "heading") {
          const Tag = `h${block.level}` as "h2" | "h3" | "h4";
          return (
            <Tag dir={direction} id={block.id} key={index} className="scroll-mt-28 pt-3 text-xl font-semibold tracking-tight text-neutral-950">
              {inline(block.content)}
            </Tag>
          );
        }
        if (block.type === "paragraph") return <p key={index}>{inline(block.content)}</p>;
        if (block.type === "list") {
          const Tag = block.ordered ? "ol" : "ul";
          return (
            <Tag key={index} className={`space-y-2 ps-6 ${block.ordered ? "list-decimal" : "list-disc"}`}>
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>
                  {inline(item.content)}
                  {item.children?.length ? <RichText blocks={item.children} locale={locale} /> : null}
                </li>
              ))}
            </Tag>
          );
        }
        if (block.type === "table") {
          return (
            <div key={index} className="overflow-x-auto rounded-xl border border-neutral-200">
              <table className="w-full min-w-[520px] text-start text-sm">
                <thead className="bg-neutral-50 text-neutral-950">
                  <tr>
                    {block.headers.map((header) => (
                      <th className="px-4 py-3 font-medium" key={header}>
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rowIndex) => (
                    <tr className="border-t border-neutral-200" key={rowIndex}>
                      {row.map((cell, cellIndex) => (
                        <td className="px-4 py-3" key={cellIndex}>
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        if (block.type === "image") {
          return block.url ? (
            <figure key={index}>
              <Image src={block.url} alt={block.alt ?? ""} width={1200} height={700} unoptimized loading="lazy" className="h-auto w-full rounded-2xl object-cover" />
              {block.caption ? <figcaption className="mt-2 text-sm text-neutral-500">{block.caption}</figcaption> : null}
            </figure>
          ) : null;
        }
        if (block.type === "accordion") {
          return (
            <div key={index} className="divide-y divide-neutral-200 rounded-xl border border-neutral-200">
              {block.items.map((item) => (
                <details className="group px-5 py-4" key={item.label}>
                  <summary className="cursor-pointer list-none font-medium text-neutral-950">
                    {item.label}
                    <span className="float-end text-xl transition-transform group-open:rotate-45">+</span>
                  </summary>
                  <div className="pt-4">
                    <RichText blocks={item.content} locale={locale} />
                  </div>
                </details>
              ))}
            </div>
          );
        }
        return null;
      })}
    </div>
  );
}

