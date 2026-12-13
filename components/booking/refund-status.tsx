import { Alert } from "@/components/ui/field";
import { inr } from "@/lib/utils";

/**
 * What happened to the customer's money, read from the booking itself. The message in CancelBooking
 * disappears when the page refreshes after a cancel, so this is what stays on the page. [SEC-69]
 */
export function RefundStatus({ refunded, pending }: { refunded: number; pending: number }) {
  return (
    <>
      {refunded > 0 && (
        <div data-testid="refund-sent">
          <Alert tone="success">{`Refund of ${inr(refunded)} sent to your original payment method. It usually arrives in 5–7 working days.`}</Alert>
        </div>
      )}
      {pending > 0 && (
        <div data-testid="refund-pending">
          <Alert tone="warn">{`Your refund of ${inr(pending)} hasn't gone through yet. We're working on it, and this page will show when it's sent. Questions? Please call the venue.`}</Alert>
        </div>
      )}
    </>
  );
}
