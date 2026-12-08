import type { Metadata } from "next";
import PublicTicketTrack from "@/components/Tracking/PublicTicketTrack";

export const metadata: Metadata = {
  title: "Track your report | PEBEC",
  description: "Secure status and follow-up for your PEBEC ReportGov submission.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
  other: {
    referrer: "no-referrer",
  },
};

export default async function TrackTicketPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <PublicTicketTrack token={token} />;
}
