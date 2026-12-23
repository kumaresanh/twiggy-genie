export default function Loading() {
  return (
    <div aria-label="Loading" role="status" className="wrap grid gap-5 motion-safe:animate-pulse">
      <div className="h-52 rounded-2xl bg-gray-100" />
      <div className="h-6 w-1/3 rounded bg-gray-200" />
      <div className="h-32 rounded-2xl bg-gray-100" />
    </div>
  );
}
