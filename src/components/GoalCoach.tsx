import Image from "next/image";

export function GoalCoach() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-[max(0.75rem,env(safe-area-inset-left))] z-20 h-12 w-12 overflow-hidden rounded-full bg-paddle/10 lg:bottom-5 lg:left-5 lg:h-[min(16rem,30svh)] lg:w-16 lg:overflow-visible lg:rounded-none lg:bg-transparent"
    >
      <Image
        src="/coach-female-final.svg"
        alt=""
        fill
        unoptimized
        draggable={false}
        className="object-cover object-top lg:object-contain lg:object-bottom"
      />
    </div>
  );
}
