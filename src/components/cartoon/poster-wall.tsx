"use client";

import { useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { Tilt } from "./tilt";
import { Poster, POSTERS, type PosterId } from "./posters";

/** All the posters. Printing one hides the rest of the page, so it fills a sheet of A4. */
export function PosterWall() {
  const [printing, setPrinting] = useState<PosterId | null>(null);
  const print = (id: PosterId) => {
    flushSync(() => setPrinting(id));
    window.print();
    setPrinting(null);
  };
  return (
    <ul className="grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3 print:block">
      {POSTERS.map((p) => (
        <li key={p.id} className={!printing ? "print:break-after-page print:last:break-after-auto" : printing === p.id ? undefined : "print:hidden"}>
          <Tilt>
            <Poster id={p.id} heading="h2" />
          </Tilt>
          <div className="no-print">
            <p className="mt-4 text-[17px] text-ink-2">{p.why}</p>
            <Button variant="secondary" className="mt-3" onClick={() => print(p.id)} aria-label={`Print the poster: ${p.title}`}>
              Print this poster
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}
