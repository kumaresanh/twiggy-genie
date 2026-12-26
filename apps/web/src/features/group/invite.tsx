"use client";
import { MessageCircle, Share2 } from "lucide-react";
import { useState } from "react";

/** Sends the link with whatever the phone or the browser has. */
export function Invite({ id }: { id: string }) {
  const [done, setDone] = useState("");
  const link = () => new URL(`/group/${id}`, location.origin).href;
  const text = "Order with me on Twiggy. Add your own dish here:";
  async function share() {
    try {
      if (navigator.share) return await navigator.share({ text, url: link() });
      await navigator.clipboard.writeText(link());
      setDone("Link copied. Send it to your friends.");
    } catch (error) {
      // Closing the share sheet is no problem to report.
      if (!(error instanceof DOMException && error.name === "AbortError")) setDone(link());
    }
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn" onClick={share}>
          <Share2 /> Share the link
        </button>
        <button
          type="button"
          className="btn secondary"
          onClick={() => {
            const message = encodeURIComponent(`${text} ${link()}`);
            open(`https://wa.me/?text=${message}`, "_blank", "noopener");
          }}
        >
          <MessageCircle /> WhatsApp
        </button>
      </div>
      <p className="fine" role="status">
        {done}
      </p>
    </div>
  );
}
