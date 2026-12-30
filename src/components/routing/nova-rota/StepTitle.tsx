export function StepTitle({ step, children }: { step: number; children: string }) {
  return (
    <h2 className="flex items-center gap-2.5 text-lg font-extrabold text-navy-800">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-terracotta-100 text-[15px] text-terracotta-700">{step}</span>
      {children}
    </h2>
  );
}
