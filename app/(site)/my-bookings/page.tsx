import type { Metadata } from "next";
import { MyBookings } from "@/components/booking/my-bookings";

export const metadata: Metadata = {
  title: "My bookings",
  description: "Verify your phone number to see and manage your upcoming and past bookings.",
  alternates: { canonical: "/my-bookings" },
};

export default function MyBookingsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 pb-16 pt-5">
      <MyBookings />
    </div>
  );
}
