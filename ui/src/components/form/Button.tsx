export default function Button({ disabled, text, className }: { disabled?: boolean, text: string, className?: string }) {
  return (
    <button disabled={disabled} className={`px-8 py-3 mx-auto w-fit border rounded-2xl bg-blue-500 text-white font-bold cursor-pointer transition-colors hover:bg-blue-600 ${className}`}>
      {text}
    </button>
  );
}
