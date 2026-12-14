import React from "react";

function renderInline(text: string): React.ReactNode[] {
  // Split by **bold** or *italic* or `code`
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#111111]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code key={idx} className="rounded bg-zinc-100 px-1 py-0.5 text-xs">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function MarkdownRenderer({ content }: { content: string }) {
  if (!content) return null;

  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const elements: React.ReactNode[] = [];
  let listItems: { ordered: boolean; text: string }[] = [];

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    const isOrdered = listItems[0].ordered;
    const Tag = isOrdered ? "ol" : "ul";
    elements.push(
      <Tag
        key={`${keyPrefix}-list`}
        className={`my-2 space-y-1 pl-5 ${isOrdered ? "list-decimal" : "list-disc"}`}
      >
        {listItems.map((item, i) => (
          <li key={i} className="text-sm leading-relaxed text-zinc-700">
            {renderInline(item.text)}
          </li>
        ))}
      </Tag>
    );
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();

    if (!line) {
      flushList(`l-${idx}`);
      return;
    }

    if (/^[-*_]{3,}$/.test(line)) {
      flushList(`l-${idx}`);
      elements.push(<hr key={`hr-${idx}`} className="my-3 border-zinc-200" />);
      return;
    }

    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      flushList(`l-${idx}`);
      const level = headingMatch[1].length;
      const cls =
        level <= 2
          ? "mt-3 mb-1.5 font-serif text-base font-semibold text-[#111111]"
          : "mt-2.5 mb-1 text-sm font-semibold text-[#111111]";
      elements.push(
        <div key={`h-${idx}`} className={cls}>
          {renderInline(headingMatch[2])}
        </div>
      );
      return;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      if (listItems.length > 0 && listItems[0].ordered) flushList(`l-${idx}`);
      listItems.push({ ordered: false, text: bulletMatch[1] });
      return;
    }

    const numMatch = line.match(/^\d+[.)]\s+(.+)$/);
    if (numMatch) {
      if (listItems.length > 0 && !listItems[0].ordered) flushList(`l-${idx}`);
      listItems.push({ ordered: true, text: numMatch[1] });
      return;
    }

    flushList(`l-${idx}`);
    elements.push(
      <p key={`p-${idx}`} className="my-1.5 text-sm leading-relaxed text-zinc-700">
        {renderInline(line)}
      </p>
    );
  });

  flushList("end");

  return <div className="space-y-0.5">{elements}</div>;
}
