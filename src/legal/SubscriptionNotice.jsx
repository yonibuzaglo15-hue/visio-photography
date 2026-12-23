import { SUBSCRIPTION_NOTICE_LINES, SUBSCRIPTION_NOTICE_TITLE } from "./subscription-notice.js";

export default function SubscriptionNotice() {
  return (
    <aside className="visio-subscription-notice">
      <p><strong>{SUBSCRIPTION_NOTICE_TITLE}</strong></p>
      {SUBSCRIPTION_NOTICE_LINES.map((line) => (
        <p key={line}><strong>{line}</strong></p>
      ))}
    </aside>
  );
}
