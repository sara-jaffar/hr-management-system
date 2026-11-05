"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { confirmSlot } from "@/app/actions/interviews";
import { LocalDateTime } from "@/components/local-date-time";
import type { SlotItem } from "@/lib/recruitment-interviews";
import { MODE_LABEL } from "@/lib/recruitment-labels";

export function HrSlotPicker({ slots }: { slots: SlotItem[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function select(slotId: string) {
    setError(null);
    startTransition(async () => {
      const result = await confirmSlot(slotId);
      if (!result.ok) setError(result.message);
      else router.refresh();
    });
  }

  return (
    <>
      <ul className="rv-slots">
        {slots.map((slot) => (
          <li className="rv-slot" key={slot.id}>
            <div className="rv-slot-main">
              <strong><LocalDateTime iso={slot.startsAt} /></strong>
              <span className="ip-meta">
                {MODE_LABEL[slot.mode]} · {slot.durationMin} min{slot.locationOrLink ? ` · ${slot.locationOrLink}` : ""}
              </span>
            </div>
            <button className="primary-button" type="button" disabled={pending} onClick={() => select(slot.id)}>
              {pending ? "Booking..." : "Select this time"}
            </button>
          </li>
        ))}
      </ul>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
    </>
  );
}
