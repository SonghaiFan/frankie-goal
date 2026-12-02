import Image from "next/image";

export function GoalCoach() {
  return (
    <div
      aria-hidden="true"
      className="goal-coach pointer-events-none"
    >
      <Image
        src="/coach-female-final.svg"
        alt=""
        width={978}
        height={4054}
        unoptimized
        draggable={false}
      />
    </div>
  );
}
