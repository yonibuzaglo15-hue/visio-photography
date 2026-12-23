import { promoBlocks } from "./promo-markup.js";

function Inline({ text }) {
  const parts = [];
  const pattern = /\*\*(.+?)\*\*/g;
  let last = 0;
  let match;
  while ((match = pattern.exec(text))) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    parts.push(<strong key={match.index}>{match[1]}</strong>);
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

function Summary({ lines }) {
  const nodes = [];
  let items = [];
  const flushItems = () => {
    if (!items.length) return;
    nodes.push(
      <ul key={`list-${nodes.length}`}>
        {items.map((item, itemIndex) => <li key={itemIndex}><Inline text={item} /></li>)}
      </ul>,
    );
    items = [];
  };
  for (const line of lines) {
    if (line.startsWith("- ")) {
      items.push(line.slice(2));
      continue;
    }
    flushItems();
    nodes.push(<p key={`p-${nodes.length}`}><Inline text={line} /></p>);
  }
  flushItems();
  return <aside className="visio-promo-summary">{nodes}</aside>;
}

export default function PromoTerms({ source }) {
  return promoBlocks(source).map((block, index) => {
    if (block.type === "title") return null;
    if (block.type === "heading") return <h2 key={index}>{block.text}</h2>;
    if (block.type === "paragraph") return <p key={index}><Inline text={block.text} /></p>;
    if (block.type === "summary") return <Summary key={index} lines={block.lines} />;
    const exhaustive = block.type;
    throw new Error(`Unhandled promo block: ${exhaustive}`);
  });
}
