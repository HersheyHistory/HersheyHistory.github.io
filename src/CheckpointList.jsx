import { useEffect, useState } from "react";
import { ArrowRight, Images } from "lucide-react";
import {
  formatDate,
  loadCheckpointIndex,
  playUrl,
  readProgress,
} from "./content.js";

/**
 * /checkpoints/ — every published set of sites, newest first, each with a
 * Play button. For players who started on an earlier set, or want to replay one.
 */
export default function CheckpointList() {
  const [checkpoints, setCheckpoints] = useState(null);
  const [progress] = useState(readProgress);

  useEffect(() => {
    loadCheckpointIndex().then(setCheckpoints);
  }, []);

  return (
    <div className="min-h-screen bg-[#fff8e7] text-[#3c2415]">
      <header className="bg-[#3c2415] text-[#fff8e7] border-b-[6px] border-[#d4a574] shadow-lg">
        <div className="mx-auto max-w-[760px] px-4 md:px-8 py-4 flex items-center gap-3">
          <a
            href={playUrl(null, { newest: true })}
            className="w-9 h-9 rounded-full bg-[#d4a574] flex items-center justify-center text-[#3c2415] font-black text-[18px]"
            aria-label="Back to the game"
          >
            H
          </a>
          <div>
            <h1 className="font-black tracking-[0.12em] text-[16px] md:text-[20px] leading-none">
              HERSHEY HISTORY HUNT
            </h1>
            <p className="text-[11px] md:text-[12px] tracking-[0.22em] text-[#d4a574] font-bold">
              EVERY SET OF SITES
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[760px] px-4 md:px-8 py-8">
        <h2 className="text-[28px] md:text-[34px] font-black tracking-tight leading-tight">
          Choose a set of sites
        </h2>
        <p className="mt-3 text-[16px] leading-relaxed text-[#3c2415]/75 max-w-[58ch]">
          The Historical Society adds and updates sites from time to time. If
          you started a hunt on an earlier set, pick it here to play it again.
          The newest set is always at the top.
        </p>

        {checkpoints === null && (
          <p className="mt-8 text-[15px] text-[#3c2415]/60">Loading…</p>
        )}

        {checkpoints && checkpoints.length === 0 && (
          <p className="mt-8 text-[15px]">
            There is only one set of sites so far.{" "}
            <a
              href={playUrl(null, { newest: true })}
              className="font-bold text-[#8b5a2b] underline decoration-[#d4a574] decoration-2 underline-offset-2"
            >
              Play it
            </a>
          </p>
        )}

        {checkpoints && checkpoints.length > 0 && (
          <ul className="mt-8 grid gap-3">
            {checkpoints.map((c, i) => {
              const inProgress = progress && progress.checkpointId === c.id;
              return (
                <li
                  key={c.id}
                  className="bg-white rounded-2xl border border-[#d4a574]/40 shadow-[0_8px_24px_rgba(60,36,21,0.08)] p-5 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[18px] font-black leading-tight">
                        {c.name}
                      </span>
                      {i === 0 && (
                        <span className="rounded-full bg-[#3c2415] px-2.5 py-0.5 text-[10px] font-black tracking-widest text-[#fff8e7]">
                          NEWEST
                        </span>
                      )}
                      {inProgress && (
                        <span className="rounded-full bg-[#d4a574] px-2.5 py-0.5 text-[10px] font-black tracking-widest text-[#3c2415]">
                          YOUR HUNT IN PROGRESS
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[13px] font-bold tracking-wide text-[#8b5a2b]">
                      <Images className="h-4 w-4" />
                      {c.siteCount} sites • {formatDate(c.publishedAt)}
                    </div>
                    {c.note && (
                      <p className="mt-2 text-[14px] leading-relaxed text-[#3c2415]/75">
                        {c.note}
                      </p>
                    )}
                  </div>
                  <a
                    href={playUrl(c.id, { newest: i === 0 })}
                    className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[#3c2415] px-6 py-3 text-[13px] font-black tracking-widest text-[#fff8e7] transition hover:bg-[#2a190e]"
                  >
                    {inProgress ? "CONTINUE" : "PLAY"}{" "}
                    <ArrowRight className="h-4 w-4" />
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
