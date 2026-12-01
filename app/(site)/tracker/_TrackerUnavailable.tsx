export default function TrackerUnavailable({
  kind,
}: {
  kind: "MDA" | "State" | "Tracker";
}) {
  return (
    <div className="max-w-3xl mx-auto px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold text-gray-900">
        {kind === "Tracker" ? "Tracker" : `${kind} Tracker`}
      </h1>
      <p className="mt-3 text-gray-600">
        The public {kind === "Tracker" ? "performance tracker" : `${kind} tracker`} is
        temporarily unavailable.
      </p>
    </div>
  );
}
