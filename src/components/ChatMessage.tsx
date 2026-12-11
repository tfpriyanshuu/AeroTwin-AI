import React, { useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  FileText,
  RotateCcw,
  User,
} from 'lucide-react';
import { ChatMessage as ChatMessageType } from '../types/chat';

interface ChatMessageProps {
  message: ChatMessageType;
  onRetry?: (question: string) => void;
  isRetrying?: boolean;
}

function renderInlineMarkdown(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Match links [label](url), inline code `code`, bold **text**, italic *text*
  const tokenRegex = /(\[[^\]]+\]\((https?:\/\/[^\s)]+)\)|`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const tokenKey = `${keyPrefix}-t-${idx++}`;

    if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(token);
      if (linkMatch) {
        nodes.push(
          <a
            key={tokenKey}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-forest-700 underline underline-offset-2 hover:text-forest-900 font-medium"
          >
            {linkMatch[1]}
          </a>
        );
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith('`')) {
      nodes.push(
        <code
          key={tokenKey}
          className="px-1.5 py-0.5 rounded bg-[#edf2ee] text-forest-900 border border-[#d6e0d0] font-mono text-[11px]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**')) {
      nodes.push(
        <strong key={tokenKey} className="font-semibold text-graphite-950">
          {renderInlineMarkdown(token.slice(2, -2), `${tokenKey}-b`)}
        </strong>
      );
    } else if (token.startsWith('*')) {
      nodes.push(
        <em key={tokenKey} className="italic">
          {renderInlineMarkdown(token.slice(1, -1), `${tokenKey}-i`)}
        </em>
      );
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  return /^\|?(\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?$/.test(trimmed) || /^\|(\s*:?-+:?\s*\|)+$/.test(trimmed);
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

const MarkdownContent: React.FC<{ content: string }> = ({ content }) => {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing ```
      blocks.push(
        <pre
          key={`code-${blocks.length}`}
          className="my-2 p-2.5 rounded-lg bg-[#141d18] text-ivory-100 border border-[#273a2e] font-mono text-[11px] overflow-x-auto leading-relaxed"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    // Markdown table
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      const headers = splitTableRow(trimmed);
      i += 2; // skip header & separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|') && !isTableSeparatorLine(lines[i])) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }

      blocks.push(
        <div key={`table-${blocks.length}`} className="my-2.5 overflow-x-auto rounded-lg border border-[#d6e0d0]">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-[#eff4eb] text-graphite-900 font-semibold">
              <tr>
                {headers.map((h, hIdx) => (
                  <th key={hIdx} scope="col" className="px-2.5 py-1.5 border-b border-[#d6e0d0] whitespace-nowrap">
                    {renderInlineMarkdown(h, `th-${blocks.length}-${hIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e8ede3] bg-white">
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-[#f8faf7]">
                  {headers.map((_, cIdx) => (
                    <td key={cIdx} className="px-2.5 py-1.5 text-graphite-800 align-top">
                      {renderInlineMarkdown(row[cIdx] ?? '', `td-${blocks.length}-${rIdx}-${cIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Headings
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const headingClasses =
        level === 1
          ? 'text-sm font-bold text-graphite-950 mt-2.5 mb-1'
          : level === 2
            ? 'text-[13px] font-bold text-graphite-950 mt-2 mb-1'
            : 'text-xs font-bold text-forest-900 mt-2 mb-0.5';

      blocks.push(
        <div key={`h-${blocks.length}`} role="heading" aria-level={level + 2} className={headingClasses}>
          {renderInlineMarkdown(text, `hd-${blocks.length}`)}
        </div>
      );
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${blocks.length}`} className="my-2 border-[#e2e8dc]" />);
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push(
        <blockquote
          key={`bq-${blocks.length}`}
          className="my-2 pl-2.5 border-l-2 border-forest-600 text-graphite-700 italic text-xs"
        >
          {renderInlineMarkdown(quoteLines.join(' '), `bqt-${blocks.length}`)}
        </blockquote>
      );
      continue;
    }

    // Unordered list
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={`ul-${blocks.length}`} className="my-1.5 pl-4 list-disc space-y-1 text-xs leading-relaxed">
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item, `uli-${blocks.length}-${idx}`)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ''));
        i++;
      }
      blocks.push(
        <ol key={`ol-${blocks.length}`} className="my-1.5 pl-4 list-decimal space-y-1 text-xs leading-relaxed">
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item, `oli-${blocks.length}-${idx}`)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph (collect contiguous non-special lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('```') &&
      !/^(#{1,4})\s+/.test(lines[i].trim()) &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+[.)]\s+/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith('>') &&
      !(lines[i].trim().includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }

    if (paraLines.length > 0) {
      blocks.push(
        <p key={`p-${blocks.length}`} className="my-1.5 first:mt-0 last:mb-0 text-xs leading-relaxed text-graphite-800">
          {renderInlineMarkdown(paraLines.join(' '), `par-${blocks.length}`)}
        </p>
      );
    }
  }

  return <div className="space-y-1">{blocks}</div>;
};

export const ChatMessage: React.FC<ChatMessageProps> = ({
  message,
  onRetry,
  isRetrying = false,
}) => {
  const [copied, setCopied] = useState(false);
  const [citationsOpen, setCitationsOpen] = useState(false);

  const isUser = message.role === 'user';
  const sources = message.sources ?? [];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API fallback ignored cleanly
    }
  };

  if (isUser) {
    return (
      <div className="flex justify-end items-start gap-2">
        <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[#1b2b21] text-ivory-50 border border-forest-700/60 px-3.5 py-2.5 shadow-subtle">
          <p className="text-xs leading-relaxed whitespace-pre-wrap">{message.content}</p>
          <div className="mt-1 text-[9px] font-mono text-graphite-400 text-right">
            {message.timestamp}
          </div>
        </div>
        <div
          className="w-7 h-7 rounded-lg bg-[#273a2e] border border-[#3b5243] flex items-center justify-center text-emerald-300 shrink-0 mt-0.5"
          aria-hidden="true"
        >
          <User className="w-3.5 h-3.5" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-start items-start gap-2">
      <div
        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 border ${
          message.isError
            ? 'bg-rose-100 border-rose-300 text-rose-800'
            : 'bg-emerald-100 border-emerald-300 text-emerald-800'
        }`}
        aria-hidden="true"
      >
        {message.isError ? <AlertCircle className="w-3.5 h-3.5" /> : <Bot className="w-3.5 h-3.5" />}
      </div>

      <div
        className={`max-w-[88%] rounded-2xl rounded-tl-sm px-3.5 py-2.5 shadow-subtle border ${
          message.isError
            ? 'bg-rose-50 border-rose-200 text-rose-950'
            : 'bg-white border-[#dce3d8] text-graphite-900'
        }`}
      >
        {/* Message Content */}
        {message.isError ? (
          <div className="space-y-2">
            <p className="text-xs font-medium text-rose-900 leading-relaxed">{message.content}</p>
            {message.failedQuestion && onRetry && (
              <button
                type="button"
                onClick={() => onRetry(message.failedQuestion!)}
                disabled={isRetrying}
                className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-50 text-white text-[11px] font-mono font-semibold transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{isRetrying ? 'Retrying...' : 'Retry Request'}</span>
              </button>
            )}
          </div>
        ) : (
          <MarkdownContent content={message.content} />
        )}

        {/* Expandable Scientific Citations */}
        {!message.isError && sources.length > 0 && (
          <div className="mt-2.5 pt-2 border-t border-[#edf1e8]">
            <button
              type="button"
              onClick={() => setCitationsOpen((prev) => !prev)}
              aria-expanded={citationsOpen}
              className="inline-flex items-center space-x-1.5 text-[11px] font-mono font-semibold text-forest-800 hover:text-forest-950 transition-colors py-0.5"
            >
              <BookOpen className="w-3.5 h-3.5 text-emerald-700" />
              <span>
                Scientific Citations ({sources.length})
              </span>
              {citationsOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            {citationsOpen && (
              <ul className="mt-2 space-y-1.5">
                {sources.map((src, idx) => (
                  <li
                    key={`${src.source}-${idx}`}
                    className="p-2 rounded-lg bg-[#f6f8f4] border border-[#dce4d6] text-[11px]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1 font-mono">
                      <span className="inline-flex items-center space-x-1 font-semibold text-graphite-900">
                        <FileText className="w-3 h-3 text-forest-700 shrink-0" />
                        <span className="break-all">{src.source}</span>
                      </span>
                      <div className="flex items-center space-x-1.5">
                        {src.page !== null && (
                          <span className="px-1.5 py-0.5 rounded bg-white border border-[#d4decb] text-[10px] text-graphite-700">
                            p. {src.page}
                          </span>
                        )}
                        {src.score !== null && src.score !== undefined && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-100 border border-emerald-300 text-[10px] text-emerald-900 font-semibold">
                            {src.score <= 1 ? `${Math.round(src.score * 100)}%` : src.score.toFixed(2)}
                          </span>
                        )}
                      </div>
                    </div>
                    {src.text && (
                      <p className="mt-1 text-[11px] text-graphite-600 leading-relaxed">
                        “{src.text}”
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Footer Metadata: Timestamp, Response Time, Copy Button */}
        <div className="mt-2 pt-1.5 border-t border-black/5 flex items-center justify-between gap-2 text-[10px] font-mono text-graphite-500">
          <div className="flex items-center space-x-2">
            <span>{message.timestamp}</span>
            {message.responseTime !== null && message.responseTime !== undefined && (
              <span className="inline-flex items-center space-x-0.5 text-forest-700 bg-[#f0f4ed] px-1.5 py-0.5 rounded border border-[#d6e0d0]">
                <Clock className="w-2.5 h-2.5" />
                <span>{message.responseTime.toFixed(2)}s</span>
              </span>
            )}
          </div>

          {!message.isError && (
            <button
              type="button"
              onClick={handleCopy}
              aria-label={copied ? 'Response copied to clipboard' : 'Copy response'}
              className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded hover:bg-[#f0f4ed] text-graphite-600 hover:text-graphite-900 transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-3 h-3 text-emerald-700" />
                  <span className="text-emerald-700 font-semibold">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copy</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
